package com.antreaskouloumis.habithell

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Handler
import android.os.Looper
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime
import java.time.ZoneId

/** What the user switched on, and the last brief from the page. */
object Store {
    private fun prefs(c: Context) = c.getSharedPreferences("shell", Context.MODE_PRIVATE)
    fun brief(c: Context): String? = prefs(c).getString("brief", null)
    fun day(c: Context): Day? = brief(c)?.let { runCatching { Day.read(it, LocalDate.now()) }.getOrNull() }
    fun setBrief(c: Context, brief: String) = prefs(c).edit().putString("brief", brief).apply()
    fun has(c: Context, key: String, default: Boolean = false) = prefs(c).getBoolean(key, default)
    fun set(c: Context, key: String, on: Boolean) = prefs(c).edit().putBoolean(key, on).apply()

    fun time(c: Context, key: String) = prefs(c).getLong(key, 0)
    fun setTime(c: Context, key: String, at: Long) = prefs(c).edit().putLong(key, at).apply()

    /** How many of the app's own screens are in view. The bubble and the reminders stay away meanwhile. */
    var screens = 0
}

/** The reminders: one an hour with a quote, and one when the multiplier runs out. They stop once the day is clean. */
object Nags {
    const val BUBBLE_ID = 1
    private const val NAG_ID = 2
    private const val COMBO_ID = 3
    const val COMBO = "combo"
    private const val LATE = 2 * 3600_000L
    private const val NAGS = "nags"
    private const val BUBBLE = "bubble"
    private val times = (8..23).map { LocalTime.of(it, 0) } + LocalTime.of(23, 30)

    fun next(now: LocalDateTime): LocalDateTime =
        times.map { now.toLocalDate().atTime(it) }.firstOrNull { it > now } ?: now.toLocalDate().plusDays(1).atTime(times[0])

    /** Sets the alarm for the next reminder, replacing the one before. */
    fun schedule(c: Context) {
        watchCombo(c)
        val alarms = c.getSystemService(AlarmManager::class.java)
        val intent = PendingIntent.getBroadcast(c, 0, Intent(c, NagReceiver::class.java), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        if (!Store.has(c, "nags", true)) return alarms.cancel(intent)
        val at = next(LocalDateTime.now()).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli()
        Store.setTime(c, "nagAt", at)
        alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, intent)
    }

    /** Sets the alarm for the end of the multiplier's hour. Called after every change, because each habit starts a new hour. */
    fun watchCombo(c: Context) {
        val alarms = c.getSystemService(AlarmManager::class.java)
        val intent = PendingIntent.getBroadcast(c, 1, Intent(c, NagReceiver::class.java).setAction(COMBO), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val until = combo(c)?.second
        if (until == null || until == Store.time(c, "comboTold") || !Store.has(c, "nags", true)) return alarms.cancel(intent)
        alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, until, intent)
    }

    private fun combo(c: Context) = Store.brief(c)?.let { runCatching { Day.combo(it) }.getOrNull() }

    /** Android may deliver an alarm late. While the bubble is on, it looks every minute the screen is on. */
    fun catchUp(c: Context) {
        if (!Store.has(c, "nags", true)) return
        comboGone(c)
        val at = Store.time(c, "nagAt")
        if (at == 0L || System.currentTimeMillis() < at) return
        schedule(c)
        nag(c)
    }

    /** Says once that the multiplier ran out. */
    fun comboGone(c: Context) {
        val (pays, until) = combo(c) ?: return
        val now = System.currentTimeMillis()
        if (now < until || until == Store.time(c, "comboTold")) return
        Store.setTime(c, "comboTold", until)
        val day = Store.day(c) ?: return
        // On screen, the page shows it. Hours later it is no news.
        if (day.clean || Store.screens > 0 || now - until > LATE) return
        show(c, COMBO_ID, "Your ${pays}x is gone.", "You had a whole hour. A snail would have made it. The next habit pays 1x again. Still open: ${day.open.size}.")
    }

    fun clear(c: Context) = c.getSystemService(NotificationManager::class.java).run { cancel(NAG_ID); cancel(COMBO_ID) }

    /** Another quote every time, and all of them before one comes back. */
    fun quote(quotes: List<String>, now: LocalDateTime): String? {
        if (quotes.isEmpty()) return null
        val turn = now.toLocalDate().toEpochDay() * times.size + times.count { it <= now.toLocalTime() }
        return quotes[(turn % quotes.size).toInt()]
    }

    /** Title and text for this moment, or null when there is nothing to say. */
    fun words(day: Day, now: LocalDateTime): Pair<String, String>? {
        if (day.clean || now.hour < 7) return null
        val n = day.open.size
        val first = day.open[(now.dayOfYear + now.hour) % n]
        val left = Day.left(now).toMinutes()
        val hours = (left + 30) / 60
        val open = if (n == 1) first else "$first and ${n - 1} more"
        val streak = if (day.streak > 0) " Your ${day.streak} golden ${if (day.streak == 1) "day dies" else "days die"} at midnight." else ""
        return when {
            now.hour < 9 && day.lost -> "Yesterday is gone forever now." to "Your streak is 0. Your couch is so proud. $n open today."
            now.hour < 11 -> "$n open. Zero shame." to "Start with ${first.replaceFirstChar { it.lowercase() }}. It will not do itself. It has met you."
            left < 60 -> "$left minutes left." to "$open. Even your excuses have gone to bed.$streak"
            now.hour == 12 -> "Half the day is gone. So is your dignity." to "Still open: $open. No, the elves are not coming."
            now.hour < 20 -> "$hours hours left. $n open." to "$open. You said later. This is later, genius."
            else -> "$hours ${if (hours == 1L) "hour" else "hours"} left. $n open." to "$open. The couch is winning, and it is not even trying.$streak"
        }
    }

    fun nag(c: Context) {
        val day = Store.day(c) ?: return
        if (Store.screens > 0) return
        val now = LocalDateTime.now()
        val (title, facts) = words(day, now) ?: return
        val quotes = Store.brief(c)?.let { runCatching { Day.quotes(it, day.open) }.getOrNull() }.orEmpty()
        show(c, NAG_ID, title, listOfNotNull(quote(quotes, now), facts).joinToString("\n"))
    }

    private fun show(c: Context, id: Int, title: String, text: String) {
        val open = PendingIntent.getActivity(c, 0, Intent(c, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        val notice = base(c, NAGS).setContentTitle(title).setContentText(text)
            .setStyle(Notification.BigTextStyle().bigText(text)).setContentIntent(open).setAutoCancel(true).build()
        // Without the permission Android drops it
        c.getSystemService(NotificationManager::class.java).notify(id, notice)
    }

    /** The quiet notification Android requires while the bubble is on. */
    fun bubble(c: Context): Notification {
        val off = PendingIntent.getService(c, 0, Intent(c, BubbleService::class.java).setAction(BubbleService.OFF), PendingIntent.FLAG_IMMUTABLE)
        val open = PendingIntent.getActivity(c, 1, PanelActivity.intent(c), PendingIntent.FLAG_IMMUTABLE)
        return base(c, BUBBLE).setContentTitle(c.getString(R.string.bubble_on)).setContentIntent(open)
            .addAction(Notification.Action.Builder(null, c.getString(R.string.turn_off), off).build()).setOngoing(true).build()
    }

    private fun base(c: Context, channel: String): Notification.Builder {
        c.getSystemService(NotificationManager::class.java).createNotificationChannels(
            listOf(
                NotificationChannel(NAGS, c.getString(R.string.channel_nags), NotificationManager.IMPORTANCE_HIGH),
                NotificationChannel(BUBBLE, c.getString(R.string.channel_bubble), NotificationManager.IMPORTANCE_MIN),
            )
        )
        return Notification.Builder(c, channel).setSmallIcon(R.drawable.ic_notice).setColor(c.getColor(R.color.fire))
    }
}

class NagReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val combo = intent.action == Nags.COMBO
        if (!combo) Nags.schedule(context)
        val tell = { if (combo) Nags.comboGone(context) else Nags.nag(context) }
        if (Link.get(context) == "") return tell()
        // The PC may know better: a moment to fetch what was done there
        val pending = goAsync()
        val main = Handler(Looper.getMainLooper())
        val until = System.currentTimeMillis() + 7000
        Link.hold(context, this)
        main.post(object : Runnable {
            override fun run() {
                if (!Link.on && System.currentTimeMillis() < until) { main.postDelayed(this, 200); return }
                tell()
                Link.release(this@NagReceiver)
                pending.finish()
            }
        })
    }
}

/** Alarms are lost in a restart or an update, and wrong after a change of the clock. */
class RestartReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        Nags.schedule(context)
        if (intent.action == Intent.ACTION_BOOT_COMPLETED || intent.action == Intent.ACTION_MY_PACKAGE_REPLACED) BubbleService.start(context)
    }
}

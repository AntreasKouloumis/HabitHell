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

    /** How many of the app's own screens are in view. The bubble and the reminders stay away meanwhile. */
    var screens = 0
}

/** The reminders. They get more frequent toward midnight and stop once the day is clean. */
object Nags {
    const val BUBBLE_ID = 1
    private const val NAG_ID = 2
    private const val NAGS = "nags"
    private const val BUBBLE = "bubble"
    private val times = listOf(LocalTime.of(8, 0), LocalTime.of(13, 0), LocalTime.of(18, 0), LocalTime.of(21, 0), LocalTime.of(22, 30), LocalTime.of(23, 30))

    fun next(now: LocalDateTime): LocalDateTime =
        times.map { now.toLocalDate().atTime(it) }.firstOrNull { it > now } ?: now.toLocalDate().plusDays(1).atTime(times[0])

    /** Sets the alarm for the next reminder, replacing the one before. */
    fun schedule(c: Context) {
        val alarms = c.getSystemService(AlarmManager::class.java)
        val intent = PendingIntent.getBroadcast(c, 0, Intent(c, NagReceiver::class.java), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        if (!Store.has(c, "nags", true)) return alarms.cancel(intent)
        val at = next(LocalDateTime.now()).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli()
        alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, intent)
    }

    fun clear(c: Context) = c.getSystemService(NotificationManager::class.java).cancel(NAG_ID)

    /** Title and text for this moment, or null when there is nothing to say. */
    fun words(day: Day, now: LocalDateTime): Pair<String, String>? {
        if (day.clean || now.hour < 7) return null
        val n = day.open.size
        val first = day.open[(now.dayOfYear + now.hour) % n]
        val left = Day.left(now).toMinutes()
        val hours = (left + 30) / 60
        val open = if (n == 1) first else "$first and ${n - 1} more"
        val streak = if (day.streak > 0) " ${day.streak} ${if (day.streak == 1) "day" else "days"} die with them." else ""
        return when {
            now.hour < 11 && day.lost -> "Yesterday is gone forever now." to "Your streak is 0. $n open today. Try not to do it again."
            now.hour < 11 -> "$n open. The clock is running." to "Start with ${first.replaceFirstChar { it.lowercase() }}. It will not get easier later."
            left < 60 -> "$left minutes left." to "$open. This is the last warning.$streak"
            now.hour < 17 -> "Half the day is gone." to "Still open: $open. Who do you think will do it?"
            now.hour < 20 -> "$hours hours left. $n open." to "$open. Later is now."
            else -> "$hours ${if (hours == 1L) "hour" else "hours"} left. $n open." to "$open. You are watching yourself not do it.$streak"
        }
    }

    fun nag(c: Context) {
        val day = Store.day(c) ?: return
        if (Store.screens > 0) return
        val (title, text) = words(day, LocalDateTime.now()) ?: return
        val open = PendingIntent.getActivity(c, 0, Intent(c, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        val notice = base(c, NAGS).setContentTitle(title).setContentText(text)
            .setStyle(Notification.BigTextStyle().bigText(text)).setContentIntent(open).setAutoCancel(true).build()
        // Without the permission Android drops it
        c.getSystemService(NotificationManager::class.java).notify(NAG_ID, notice)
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
        Nags.schedule(context)
        if (Link.get(context) == "") return Nags.nag(context)
        // The PC may know better: a moment to fetch what was done there
        val pending = goAsync()
        val main = Handler(Looper.getMainLooper())
        val until = System.currentTimeMillis() + 7000
        Link.hold(context, this)
        main.post(object : Runnable {
            override fun run() {
                if (!Link.on && System.currentTimeMillis() < until) { main.postDelayed(this, 200); return }
                Nags.nag(context)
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

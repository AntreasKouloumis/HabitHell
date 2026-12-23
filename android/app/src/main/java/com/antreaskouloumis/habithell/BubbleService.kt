package com.antreaskouloumis.habithell

import android.animation.ObjectAnimator
import android.annotation.SuppressLint
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.content.res.Configuration
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.PixelFormat
import android.graphics.Rect
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.IBinder
import android.provider.Settings
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import android.view.WindowManager
import android.widget.TextView
import java.time.LocalDateTime
import kotlin.math.abs
import kotlin.math.hypot

/**
 * The bubble over other apps: a ring that fills with the day, the time left and the number of open habits.
 * A tap opens the panel, a drag moves it, and dropping it on the cross turns it off.
 */
class BubbleService : Service() {
    private val windows by lazy { getSystemService(WindowManager::class.java) }
    private val prefs by lazy { getSharedPreferences("place", Context.MODE_PRIVATE) }
    private var bubble: Face? = null
    private var cross: View? = null
    private val place = overlay(SIZE).apply { gravity = Gravity.TOP or Gravity.START }

    // Android sends this every minute while the screen is on, and right after it turns on
    private val minute = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) = draw(true)
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        running = this
        registerReceiver(minute, IntentFilter(Intent.ACTION_TIME_TICK).apply { addAction(Intent.ACTION_SCREEN_ON) })
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (Build.VERSION.SDK_INT >= 34) startForeground(Nags.BUBBLE_ID, Nags.bubble(this), ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        else startForeground(Nags.BUBBLE_ID, Nags.bubble(this))
        if (intent?.action == OFF) Store.set(this, "bubble", false)
        if (!Store.has(this, "bubble") || !Settings.canDrawOverlays(this)) {
            stopSelf()
            return START_NOT_STICKY
        }
        Link.hold(this, this)
        show()
        return START_STICKY
    }

    override fun onDestroy() {
        running = null
        Link.release(this)
        unregisterReceiver(minute)
        bubble?.let { windows.removeView(it) }
        cross?.let { windows.removeView(it) }
        super.onDestroy()
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        settle()
    }

    // ---------- what the bubble shows ----------

    private fun draw(beat: Boolean) {
        val view = bubble ?: return
        // The app and the panel do not need the bubble on top of them
        view.visibility = if (Store.screens > 0) View.GONE else View.VISIBLE
        val now = LocalDateTime.now()
        view.day = Store.day(this)
        view.dread = view.day?.dread(now) ?: 0f
        view.left = Day.shortLeft(now)
        view.contentDescription = view.day?.let { "${getString(R.string.app_name)}: ${it.open.size} open, ${view.left} left" } ?: getString(R.string.app_name)
        view.invalidate()
        if (beat && view.dread > 0.3f) throb(view)
    }

    /** One heartbeat a minute, harder toward midnight. In the last hours it shakes too. */
    private fun throb(view: Face) {
        view.pivotX = view.width / 2f
        view.pivotY = view.height / 2f
        val big = 1f - 0.16f * view.dread
        for (axis in listOf(View.SCALE_X, View.SCALE_Y))
            ObjectAnimator.ofFloat(view, axis, 1f, big, 1f, big, 1f).setDuration(620).start()
        if (view.dread > 0.75f) ObjectAnimator.ofFloat(view, View.ROTATION, 0f, -9f, 9f, -7f, 7f, -4f, 4f, 0f).setDuration(700).start()
    }

    private class Face(context: Context) : View(context) {
        var day: Day? = null
        var dread = 0f
        var left = ""
        private val icon = context.getDrawable(R.drawable.icon)!!
        private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
        private val unit = resources.displayMetrics.density

        override fun onDraw(canvas: Canvas) {
            val mid = width / 2f
            val ring = mid - 7 * unit
            val clean = day?.clean == true
            fill(R.color.ember)
            canvas.drawCircle(mid, mid, ring + 2 * unit, paint)
            paint.style = Paint.Style.STROKE
            paint.strokeWidth = 4 * unit
            paint.strokeCap = Paint.Cap.ROUND
            paint.color = context.getColor(R.color.track)
            canvas.drawCircle(mid, mid, ring, paint)
            paint.color = context.getColor(if (clean) R.color.gold else R.color.fire)
            val done = day?.done ?: 0f
            if (done > 0f) canvas.drawArc(mid - ring, mid - ring, mid + ring, mid + ring, -90f, 360f * done, false, paint)
            val half = (13 * unit).toInt()
            val y = (mid - 5 * unit).toInt()
            icon.setBounds(mid.toInt() - half, y - half, mid.toInt() + half, y + half)
            icon.draw(canvas)
            if (day == null || clean) return
            pill(canvas, left, mid, height - 9 * unit, R.color.ember, R.color.bone)
            pill(canvas, day!!.open.size.toString(), width - 11 * unit, 11 * unit, R.color.fire, R.color.room)
        }

        private fun pill(canvas: Canvas, text: String, x: Float, y: Float, back: Int, ink: Int) {
            paint.textSize = 12.5f * unit
            paint.typeface = Typeface.DEFAULT_BOLD
            paint.textAlign = Paint.Align.CENTER
            val high = 9 * unit
            val wide = maxOf(high, paint.measureText(text) / 2 + 5 * unit)
            fill(back)
            canvas.drawRoundRect(x - wide, y - high, x + wide, y + high, high, high, paint)
            fill(ink)
            canvas.drawText(text, x, y - (paint.ascent() + paint.descent()) / 2, paint)
        }

        private fun fill(color: Int) {
            paint.style = Paint.Style.FILL
            paint.color = context.getColor(color)
        }
    }

    // ---------- moving it ----------

    @SuppressLint("ClickableViewAccessibility") // the listener calls performClick
    private fun show() {
        if (bubble != null) return draw(false)
        val view = Face(this)
        view.setOnClickListener { startActivity(PanelActivity.intent(this)) }
        view.setOnTouchListener(Drag())
        bubble = view
        windows.addView(view, place)
        settle()
        draw(false)
    }

    /** Against the side it was dropped on, at the same relative height on any screen. */
    private fun settle() {
        val view = bubble ?: return
        val screen = screen()
        place.x = if (prefs.getBoolean("left", false)) dp(EDGE) else screen.width() - dp(SIZE + EDGE)
        place.y = (prefs.getFloat("height", 0.5f) * screen.height()).toInt().coerceIn(dp(48), maxOf(dp(48), screen.height() - dp(SIZE + 64)))
        windows.updateViewLayout(view, place)
    }

    private inner class Drag : View.OnTouchListener {
        private val slop = ViewConfiguration.get(this@BubbleService).scaledTouchSlop
        private var downX = 0f
        private var downY = 0f
        private var fromX = 0
        private var fromY = 0
        private var moving = false

        override fun onTouch(view: View, e: MotionEvent): Boolean {
            when (e.actionMasked) {
                MotionEvent.ACTION_DOWN -> {
                    downX = e.rawX; downY = e.rawY; fromX = place.x; fromY = place.y; moving = false
                }
                MotionEvent.ACTION_MOVE -> {
                    val dx = e.rawX - downX
                    val dy = e.rawY - downY
                    if (!moving && hypot(dx, dy) < slop) return true
                    if (!moving) { moving = true; showCross() }
                    place.x = fromX + dx.toInt()
                    place.y = fromY + dy.toInt()
                    windows.updateViewLayout(view, place)
                    cross?.let { it.scaleX = if (onCross()) 1f else 0.8f; it.scaleY = it.scaleX }
                }
                MotionEvent.ACTION_UP -> if (!moving) view.performClick() else drop()
                MotionEvent.ACTION_CANCEL -> { hideCross(); settle() }
            }
            return true
        }
    }

    private fun drop() {
        val off = onCross()
        hideCross()
        if (off) {
            Store.set(this, "bubble", false)
            stopSelf()
            return
        }
        val screen = screen()
        prefs.edit()
            .putBoolean("left", place.x + dp(SIZE) / 2 < screen.width() / 2)
            .putFloat("height", place.y.toFloat() / screen.height()).apply()
        settle()
    }

    private fun showCross() {
        if (cross != null) return
        cross = TextView(this).apply {
            text = "✕"
            textSize = 22f
            gravity = Gravity.CENTER
            setTextColor(getColor(R.color.bone))
            background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(getColor(R.color.ember))
                setStroke(dp(1), getColor(R.color.fire))
            }
            scaleX = 0.8f
            scaleY = 0.8f
        }
        windows.addView(cross, overlay(CROSS).apply {
            flags = flags or WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
            gravity = Gravity.TOP or Gravity.START
            x = screen().width() / 2 - dp(CROSS) / 2
            y = screen().height() - dp(CROSS + 72)
        })
    }

    private fun hideCross() {
        cross?.let { windows.removeView(it) }
        cross = null
    }

    private fun onCross(): Boolean {
        val dx = place.x + dp(SIZE) / 2 - screen().width() / 2
        val dy = place.y + dp(SIZE) / 2 - (screen().height() - dp(72) - dp(CROSS) / 2)
        return abs(dx) < dp(60) && abs(dy) < dp(60)
    }

    // ---------- small helpers ----------

    private fun overlay(size: Int) = WindowManager.LayoutParams(
        dp(size), dp(size), WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
        WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
        PixelFormat.TRANSLUCENT
    )

    private fun screen(): Rect =
        if (Build.VERSION.SDK_INT >= 30) windows.maximumWindowMetrics.bounds
        else resources.displayMetrics.let { Rect(0, 0, it.widthPixels, it.heightPixels) }

    private fun dp(value: Int) = (value * android.content.res.Resources.getSystem().displayMetrics.density).toInt()

    companion object {
        const val OFF = "off"
        private const val SIZE = 68
        private const val CROSS = 72
        private const val EDGE = 4
        private var running: BubbleService? = null

        /** Draws the bubble again after a change in the app. */
        fun refresh() { running?.draw(false) }

        /** Shows the bubble when it is turned on and allowed. */
        fun start(context: Context) {
            if (Store.has(context, "bubble") && Settings.canDrawOverlays(context))
                context.startForegroundService(Intent(context, BubbleService::class.java))
        }
    }
}

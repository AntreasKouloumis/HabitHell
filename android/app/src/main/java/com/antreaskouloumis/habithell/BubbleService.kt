package com.antreaskouloumis.habithell

import android.animation.ObjectAnimator
import android.animation.ValueAnimator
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
import android.view.Choreographer
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.MotionEvent
import android.view.VelocityTracker
import android.view.View
import android.view.ViewConfiguration
import android.view.WindowManager
import android.view.animation.DecelerateInterpolator
import android.view.animation.OvershootInterpolator
import android.widget.FrameLayout
import android.widget.TextView
import java.time.LocalDateTime
import kotlin.math.abs
import kotlin.math.hypot

/**
 * The bubble over other apps: the icon in a glass ball, with a ring that fills with the day, the time left and the number
 * of open habits. A tap opens the panel, a drag or a throw moves it, and dropping it on the cross turns it off.
 */
class BubbleService : Service() {
    private val windows by lazy { getSystemService(WindowManager::class.java) }
    private val prefs by lazy { getSharedPreferences("place", Context.MODE_PRIVATE) }
    private var bubble: View? = null
    private var ball: View? = null
    private var face: View? = null
    private var marks: Marks? = null
    private var shown = false
    private var cross: View? = null
    private var crossFrame: View? = null
    private val place = overlay(SIZE + 2 * ROOM).apply { gravity = Gravity.TOP or Gravity.START }

    // Android sends this every minute while the screen is on, and right after it turns on
    private val minute = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            draw(intent.action == Intent.ACTION_TIME_TICK)
            // What the PC did while the phone slept arrives now
            Link.hurry()
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        running = this
        registerReceiver(minute, IntentFilter(Intent.ACTION_TIME_TICK).apply { addAction(Intent.ACTION_SCREEN_ON); addAction(Intent.ACTION_USER_PRESENT) })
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
        glide.stop()
        unregisterReceiver(minute)
        bubble?.let { windows.removeView(it) }
        bubble = null
        crossFrame?.let { windows.removeView(it) }
        super.onDestroy()
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        settle()
    }

    // ---------- what the bubble shows ----------

    private fun draw(beat: Boolean) {
        val view = bubble ?: return
        val marks = marks ?: return
        // The app and the panel do not need the bubble on top of them
        val wanted = Store.screens == 0
        if (wanted != shown) {
            shown = wanted
            if (wanted) popIn() else popOut { view.visibility = View.GONE }
        }
        val now = LocalDateTime.now()
        val day = Store.day(this)
        val dread = day?.dread(now) ?: 0f
        marks.day = day
        marks.left = Day.shortLeft(now)
        marks.invalidate()
        view.contentDescription = day?.let { "${getString(R.string.app_name)}: ${it.open.size} open, ${marks.left} left" } ?: getString(R.string.app_name)
        if (beat && shown && dread > 0.3f) throb(dread)
    }

    /** One heartbeat a minute, harder toward midnight. In the last hours it shakes too. */
    private fun throb(dread: Float) {
        // Inside the ball, so it never fights with the bounce of a touch
        val view = face ?: return
        val big = 1f - 0.16f * dread
        for (axis in listOf(View.SCALE_X, View.SCALE_Y))
            ObjectAnimator.ofFloat(view, axis, 1f, big, 1f, big, 1f).setDuration(620).start()
        if (dread > 0.75f) ObjectAnimator.ofFloat(view, View.ROTATION, 0f, -9f, 9f, -7f, 7f, -4f, 4f, 0f).setDuration(700).start()
    }

    /** What HabitHell adds to the glass: a ring that fills with the day, the time left and the number of open habits. */
    private class Marks(context: Context) : View(context) {
        var day: Day? = null
        var left = ""
        private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
        private val unit = resources.displayMetrics.density

        override fun onDraw(canvas: Canvas) {
            val today = day ?: return
            val mid = width / 2f
            val ring = SIZE / 2 * unit + 1.5f * unit
            paint.style = Paint.Style.STROKE
            paint.strokeWidth = 3 * unit
            paint.strokeCap = Paint.Cap.ROUND
            paint.color = context.getColor(R.color.track)
            canvas.drawCircle(mid, mid, ring, paint)
            paint.color = context.getColor(if (today.clean) R.color.gold else R.color.fire)
            if (today.done > 0f) canvas.drawArc(mid - ring, mid - ring, mid + ring, mid + ring, -90f, 360f * today.done, false, paint)
            if (today.clean) return
            pill(canvas, left, mid, mid + 31 * unit, R.color.ember, R.color.bone)
            pill(canvas, today.open.size.toString(), mid + 22 * unit, mid - 22 * unit, R.color.fire, R.color.room)
        }

        private fun pill(canvas: Canvas, text: String, x: Float, y: Float, back: Int, ink: Int) {
            paint.textSize = 11.5f * unit
            paint.typeface = Typeface.DEFAULT_BOLD
            paint.textAlign = Paint.Align.CENTER
            val high = 8 * unit
            val wide = maxOf(high, paint.measureText(text) / 2 + 4.5f * unit)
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

    // ---------- moving it, the same way as LaunchWick's bubble ----------

    @SuppressLint("ClickableViewAccessibility") // the listener calls performClick
    private fun show() {
        if (bubble != null) return draw(false)
        // The window is larger than the ball, so its shadow, its marks and its bounce are not cut off
        val view = FrameLayout(this)
        val all = FrameLayout(this)
        val inner = FrameLayout(this)
        inner.addView(LensView(this, dp(SIZE) / 2f))
        marks = Marks(this).also { inner.addView(it) }
        all.addView(inner)
        view.addView(all)
        view.visibility = View.GONE
        view.setOnClickListener { startActivity(PanelActivity.intent(this), PanelActivity.motion(this)) }
        view.setOnTouchListener(Drag())
        bubble = view
        ball = all
        face = inner
        windows.addView(view, place)
        settle()
        draw(false)
    }

    private fun popIn() {
        val view = bubble ?: return
        if (view.visibility != View.VISIBLE) {
            view.visibility = View.VISIBLE
            ball?.scaleX = 0.4f
            ball?.scaleY = 0.4f
        }
        // An empty end action also drops the one of a pop out that is still running
        scale(1f, 260, OvershootInterpolator(2.5f)) {}
    }

    private fun popOut(then: () -> Unit) = scale(0f, 110, DecelerateInterpolator(), then)

    private fun scale(to: Float, time: Long, curve: android.animation.TimeInterpolator, then: () -> Unit) {
        ball?.animate()?.scaleX(to)?.scaleY(to)?.setDuration(time)?.setInterpolator(curve)?.withEndAction(then)
    }

    /** Against the side it was dropped on, at the same relative height on any screen. */
    private fun settle() {
        glide.stop()
        val (x, y) = home()
        move(x, y)
    }

    private fun home(): Pair<Int, Int> {
        val screen = screen()
        val x = if (prefs.getBoolean("left", false)) dp(EDGE) else screen.width() - dp(SIZE + EDGE)
        return x to (prefs.getFloat("height", 0.5f) * screen.height()).toInt().coerceIn(dp(48), maxOf(dp(48), screen.height() - dp(SIZE + 64)))
    }

    // Where the ball is; its window starts a little before it
    private val ballX get() = place.x + dp(ROOM)
    private val ballY get() = place.y + dp(ROOM)

    private fun move(x: Int, y: Int) {
        place.x = x - dp(ROOM)
        place.y = y - dp(ROOM)
        bubble?.let { windows.updateViewLayout(it, place) }
    }

    /** Springs the bubble to a place, one step per frame. */
    private inner class Glide : Choreographer.FrameCallback {
        private val x = Spring()
        private val y = Spring()
        private var last = 0L
        var running = false
            private set

        fun to(toX: Int, toY: Int, speedX: Float? = null, speedY: Float? = null) {
            if (!ValueAnimator.areAnimatorsEnabled()) return move(toX, toY)
            if (!running) { x.at = ballX.toFloat(); y.at = ballY.toFloat(); x.speed = 0f; y.speed = 0f }
            speedX?.let { x.speed = it }
            speedY?.let { y.speed = it }
            x.target = toX.toFloat()
            y.target = toY.toFloat()
            if (running) return
            running = true
            last = System.nanoTime()
            Choreographer.getInstance().postFrameCallback(this)
        }

        fun stop() {
            running = false
            Choreographer.getInstance().removeFrameCallback(this)
        }

        override fun doFrame(now: Long) {
            if (!running) return
            val seconds = ((now - last) / 1e9f).coerceAtLeast(0f)
            last = maxOf(last, now)
            x.advance(seconds)
            y.advance(seconds)
            // A bounce may go a little over the edge, never out of sight
            val screen = screen()
            val over = dp(16).toFloat()
            x.keepIn(-over, screen.width() - dp(SIZE) + over)
            y.keepIn(0f, (screen.height() - dp(SIZE)).toFloat())
            move(Math.round(x.at), Math.round(y.at))
            if (x.resting && y.resting) running = false else Choreographer.getInstance().postFrameCallback(this)
        }
    }

    private val glide = Glide()

    private inner class Drag : View.OnTouchListener {
        private val slop = ViewConfiguration.get(this@BubbleService).scaledTouchSlop
        private var downX = 0f
        private var downY = 0f
        private var fromX = 0
        private var fromY = 0
        private var moving = false
        private var held = false
        private var speed: VelocityTracker? = null

        override fun onTouch(view: View, e: MotionEvent): Boolean {
            // Measured on the screen, because the view moves along with the finger
            if (e.actionMasked == MotionEvent.ACTION_DOWN) { speed?.recycle(); speed = VelocityTracker.obtain() }
            val onScreen = MotionEvent.obtain(e)
            onScreen.offsetLocation(e.rawX - e.x, e.rawY - e.y)
            speed?.addMovement(onScreen)
            onScreen.recycle()
            when (e.actionMasked) {
                MotionEvent.ACTION_DOWN -> {
                    glide.stop()
                    downX = e.rawX; downY = e.rawY; fromX = ballX; fromY = ballY; moving = false; held = false
                    scale(0.88f, 70, DecelerateInterpolator()) {}
                }
                MotionEvent.ACTION_MOVE -> {
                    val dx = e.rawX - downX
                    val dy = e.rawY - downY
                    if (!moving && hypot(dx, dy) < slop) return true
                    if (!moving) { moving = true; showCross(); scale(1.06f, 160, OvershootInterpolator(2f)) {} }
                    follow(view, fromX + dx.toInt(), fromY + dy.toInt())
                }
                MotionEvent.ACTION_UP -> {
                    speed?.computeCurrentVelocity(1000, 8000f)
                    if (moving) drop(held, speed?.xVelocity ?: 0f, speed?.yVelocity ?: 0f)
                    else { popIn(); view.performClick() }
                    end()
                }
                MotionEvent.ACTION_CANCEL -> { hideCross(); popIn(); home().let { (x, y) -> glide.to(x, y) }; end() }
            }
            return true
        }

        private fun end() { speed?.recycle(); speed = null }

        /** Under the finger, or in the cross as long as the finger is near it. */
        private fun follow(view: View, x: Int, y: Int) {
            val near = onCross(x, y)
            if (near != held) {
                held = near
                if (near) view.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS)
                cross?.animate()?.scaleX(if (near) 1.15f else 0.9f)?.scaleY(if (near) 1.15f else 0.9f)?.setDuration(160)?.setInterpolator(OvershootInterpolator(2f))
                scale(if (near) 0.8f else 1.06f, 160, OvershootInterpolator(2f)) {}
            }
            when {
                near -> crossAt().let { (cx, cy) -> glide.to(cx - dp(SIZE) / 2, cy - dp(SIZE) / 2) }
                // On its way back from the cross to the finger
                glide.running -> glide.to(x, y)
                else -> move(x, y)
            }
        }
    }

    private fun drop(off: Boolean, speedX: Float, speedY: Float) {
        hideCross()
        if (off) {
            Store.set(this, "bubble", false)
            popOut { stopSelf() }
            return
        }
        // A throw lands where it was heading
        val screen = screen()
        prefs.edit()
            .putBoolean("left", ballX + dp(SIZE) / 2 + speedX * 0.15f < screen.width() / 2)
            .putFloat("height", ((ballY + speedY * 0.12f) / screen.height()).coerceIn(0f, 1f)).apply()
        popIn()
        val (x, y) = home()
        glide.to(x, y, speedX, speedY)
    }

    private fun showCross() {
        if (cross != null) return
        val mark = TextView(this).apply {
            text = "✕"
            textSize = 22f
            gravity = Gravity.CENTER
            setTextColor(getColor(R.color.bone))
            background = circle(getColor(R.color.ember), getColor(R.color.fire))
            scaleX = 0.4f
            scaleY = 0.4f
            alpha = 0f
        }
        val frame = FrameLayout(this)
        frame.addView(mark, FrameLayout.LayoutParams(dp(CROSS), dp(CROSS), Gravity.CENTER))
        cross = mark
        crossFrame = frame
        windows.addView(frame, overlay(CROSS_WINDOW).apply {
            flags = flags or WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
            gravity = Gravity.TOP or Gravity.START
            val (cx, cy) = crossAt()
            x = cx - dp(CROSS_WINDOW) / 2
            y = cy - dp(CROSS_WINDOW) / 2
        })
        mark.animate().alpha(1f).scaleX(0.9f).scaleY(0.9f).setDuration(180).setInterpolator(OvershootInterpolator(2f))
    }

    private fun hideCross() {
        val mark = cross ?: return
        val frame = crossFrame
        cross = null
        crossFrame = null
        mark.animate().alpha(0f).scaleX(0.4f).scaleY(0.4f).setDuration(110).withEndAction { windows.removeView(frame) }
    }

    /** The middle of the cross. */
    private fun crossAt() = screen().let { it.width() / 2 to it.height() - dp(72) - dp(CROSS) / 2 }

    private fun onCross(x: Int, y: Int): Boolean {
        val (cx, cy) = crossAt()
        return abs(x + dp(SIZE) / 2 - cx) < dp(60) && abs(y + dp(SIZE) / 2 - cy) < dp(60)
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

    private fun circle(fill: Int, line: Int) = GradientDrawable().apply {
        shape = GradientDrawable.OVAL
        setColor(fill)
        setStroke(dp(1), line)
    }

    private fun dp(value: Int) = (value * android.content.res.Resources.getSystem().displayMetrics.density).toInt()

    companion object {
        const val OFF = "off"
        private const val SIZE = 56
        private const val ROOM = 14
        private const val CROSS = 72
        private const val CROSS_WINDOW = 96
        private const val EDGE = 8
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

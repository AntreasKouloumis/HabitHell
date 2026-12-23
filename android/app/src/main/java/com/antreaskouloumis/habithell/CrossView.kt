package com.antreaskouloumis.habithell

import android.animation.ValueAnimator
import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.RadialGradient
import android.graphics.Shader
import android.view.View
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.sin

/**
 * The cross that turns the bubble off. It rises small when a drag starts, grows and leans toward the bubble as it comes
 * closer, heats up while it holds the bubble, and bursts once it has swallowed it.
 */
@SuppressLint("ViewConstructor") // only made in code
class CrossView(context: Context, cold: Int, private val warm: Int, ink: Int) : View(context) {
    private val unit = resources.displayMetrics.density
    private val radius = 32 * unit

    // Sizes and heat in percent, because a spring rests within half a unit of its target
    private val size = Spring(420f, 0.58f)
    private val heat = Spring(420f, 1f)
    private val turn = Spring(320f, 0.55f)
    private val mark = Spring(420f, 1f)
    private val leanX = Spring(300f, 0.75f)
    private val leanY = Spring(300f, 0.75f)
    private val springs = listOf(size, heat, turn, mark, leanX, leanY)
    private var last = 0L
    private var burst = -1f
    private var gone: (() -> Unit)? = null

    private val shadow = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        shader = RadialGradient(0f, radius * 0.12f, radius * 1.35f, intArrayOf(alpha(Color.BLACK, 0.5f), alpha(Color.BLACK, 0.4f), Color.TRANSPARENT), floatArrayOf(0f, 0.7f, 1f), Shader.TileMode.CLAMP)
    }
    private val glow = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        shader = RadialGradient(0f, 0f, radius * 1.6f, intArrayOf(alpha(warm, 0.6f), alpha(warm, 0.5f), alpha(warm, 0f)), floatArrayOf(0f, 0.6f, 1f), Shader.TileMode.CLAMP)
    }
    private val coldDisc = Paint(Paint.ANTI_ALIAS_FLAG).apply { shader = ball(cold) }
    private val warmDisc = Paint(Paint.ANTI_ALIAS_FLAG).apply { shader = ball(warm) }
    private val shine = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        shader = LinearGradient(0f, -radius, 0f, radius * 0.1f, alpha(Color.WHITE, 0.16f), alpha(Color.WHITE, 0f), Shader.TileMode.CLAMP)
    }
    private val stroke = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND
        strokeWidth = 4 * unit
        color = ink
    }
    private val spark = Paint(Paint.ANTI_ALIAS_FLAG)

    fun rise() {
        gone = null
        burst = -1f
        last = 0L
        for (spring in springs) { spring.at = 0f; spring.speed = 0f; spring.target = 0f }
        // Comes up from below
        leanY.at = 44 * unit
        size.target = FAR
        mark.at = 100f
        mark.target = 100f
        invalidate()
    }

    /** Where the bubble is, measured from the middle of the cross. */
    fun follow(dx: Float, dy: Float, holds: Boolean) {
        val far = hypot(dx, dy)
        val near = (1 - (far / unit - 60) / 280).coerceIn(0f, 1f)
        val lean = if (holds || far == 0f) 0f else 10 * unit * near / far
        size.target = if (holds) HOLDS else FAR + (100 - FAR) * near
        heat.target = if (holds) 100f else 0f
        turn.target = if (holds) 90f else 0f
        // The bubble can be half transparent, so the X makes room for it
        mark.target = if (holds) 0f else 100f
        leanX.target = dx * lean
        leanY.target = dy * lean
        invalidate()
    }

    /** Closes in on the bubble while it shrinks. */
    fun swallow() {
        size.target = 92f
        mark.target = 100f
        invalidate()
    }

    /** Swells, throws sparks and vanishes. */
    fun burst(then: () -> Unit) {
        gone = then
        burst = 0f
        size.target = 118f
        size.speed = 700f
        turn.target = 180f
        invalidate()
    }

    fun sink(then: () -> Unit) {
        gone = then
        size.target = 0f
        heat.target = 0f
        leanX.target = 0f
        leanY.target = 30 * unit
        invalidate()
    }

    private fun step() {
        val now = System.nanoTime()
        val seconds = if (last == 0L) 0f else (now - last) / 1e9f
        last = now
        if (burst in 0f..1f) {
            burst += seconds / BURST
            if (burst > 0.3f) size.target = 0f
        }
        if (ValueAnimator.areAnimatorsEnabled()) for (spring in springs) spring.advance(seconds)
        else {
            if (burst >= 0f) { burst = 2f; size.target = 0f }
            for (spring in springs) { spring.at = spring.target; spring.speed = 0f }
        }
        size.keepIn(0f, 160f)
        val then = gone
        if (then != null && size.target == 0f && size.at < 1f && burst !in 0f..1f) {
            gone = null
            post(then)
        }
        if (gone != null || springs.any { !it.resting }) postInvalidateOnAnimation() else last = 0L
    }

    override fun onDraw(canvas: Canvas) {
        step()
        val share = size.at / 100
        canvas.save()
        canvas.translate(width / 2f + leanX.at, height / 2f + leanY.at)
        if (burst in 0f..1f) sparks(canvas)
        if (share > 0.01f) {
            canvas.scale(share, share)
            val hot = (heat.at.coerceIn(0f, 100f) * 2.55f).toInt()
            canvas.drawCircle(0f, radius * 0.12f, radius * 1.35f, shadow)
            glow.alpha = hot
            canvas.drawCircle(0f, 0f, radius * 1.6f, glow)
            canvas.drawCircle(0f, 0f, radius, coldDisc)
            warmDisc.alpha = hot
            canvas.drawCircle(0f, 0f, radius, warmDisc)
            canvas.drawCircle(0f, 0f, radius, shine)
            canvas.rotate(turn.at)
            stroke.alpha = (mark.at.coerceIn(0f, 100f) * 2.55f).toInt()
            val arm = radius * 0.29f
            canvas.drawLine(-arm, -arm, arm, arm, stroke)
            canvas.drawLine(-arm, arm, arm, -arm, stroke)
        }
        canvas.restore()
    }

    private fun sparks(canvas: Canvas) {
        // Fast at first, then slowing down
        val out = 1 - (1 - burst) * (1 - burst) * (1 - burst)
        spark.color = warm
        spark.alpha = ((1 - burst) * 255).toInt()
        for (i in 0 until SPARKS) {
            val odd = i % 2
            val angle = (i + 0.25f) * 2 * PI.toFloat() / SPARKS
            val way = radius * (0.8f + (if (odd == 0) 1.7f else 1.2f) * out)
            canvas.drawCircle(cos(angle) * way, sin(angle) * way, (if (odd == 0) 4.5f else 3f) * unit * (1 - burst * 0.8f), spark)
        }
    }

    /** Lit from above, so the disc looks round without a line around it. */
    private fun ball(color: Int) = RadialGradient(0f, -radius * 0.5f, radius * 1.6f, mix(color, Color.WHITE, 0.14f), mix(color, Color.BLACK, 0.18f), Shader.TileMode.CLAMP)

    private fun mix(from: Int, to: Int, share: Float): Int {
        fun part(a: Int, b: Int) = (a + (b - a) * share).toInt()
        return Color.rgb(part(Color.red(from), Color.red(to)), part(Color.green(from), Color.green(to)), part(Color.blue(from), Color.blue(to)))
    }

    private fun alpha(color: Int, share: Float) = Color.argb((share * 255).toInt(), Color.red(color), Color.green(color), Color.blue(color))

    private companion object {
        /** The size in percent while the bubble is far away, and while the cross holds it. */
        const val FAR = 68f
        const val HOLDS = 132f

        /** Seconds the sparks fly. */
        const val BURST = 0.42f
        const val SPARKS = 12
    }
}

package com.antreaskouloumis.habithell

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.RadialGradient
import android.graphics.Shader
import android.view.View
import kotlin.math.PI
import kotlin.math.hypot
import kotlin.math.sin

/** The app icon in a glass ball: larger in the middle and squeezed at the rim, as through a fisheye lens. */
@SuppressLint("ViewConstructor") // only made in code
class LensView(context: Context, private val radius: Float) : View(context) {
    private val icon: Bitmap = BitmapFactory.decodeResource(resources, R.drawable.icon)
    private val mesh = FloatArray((CELLS + 1) * (CELLS + 1) * 2)
    private val iconPaint = Paint(Paint.FILTER_BITMAP_FLAG or Paint.ANTI_ALIAS_FLAG)
    private val shadow = Paint(Paint.ANTI_ALIAS_FLAG)
    private val body = Paint(Paint.ANTI_ALIAS_FLAG)
    private val rim = Paint(Paint.ANTI_ALIAS_FLAG)
    private val glow = Paint(Paint.ANTI_ALIAS_FLAG)
    private val shine = Paint(Paint.ANTI_ALIAS_FLAG)
    private val edge = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE }

    init {
        // Drawn once; moving and scaling only reuse the picture
        setLayerType(LAYER_TYPE_HARDWARE, null)
    }

    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        val x = w / 2f
        val y = h / 2f
        val r = radius
        val clear = Color.TRANSPARENT
        shadow.shader = RadialGradient(x, y + r * 0.10f, r * 1.18f, intArrayOf(alpha(Color.BLACK, 0.55f), alpha(Color.BLACK, 0.45f), clear), floatArrayOf(0f, 0.78f, 1f), Shader.TileMode.CLAMP)
        body.shader = RadialGradient(x, y - r * 0.15f, r * 1.15f, intArrayOf(0xFF5C2E22.toInt(), 0xFF2B1613.toInt(), 0xFF0E0708.toInt()), floatArrayOf(0f, 0.6f, 1f), Shader.TileMode.CLAMP)
        rim.shader = RadialGradient(x, y, r, intArrayOf(clear, clear, alpha(Color.BLACK, 0.55f)), floatArrayOf(0f, 0.72f, 1f), Shader.TileMode.CLAMP)
        glow.shader = RadialGradient(x + r * 0.35f, y + r * 0.75f, r * 0.75f, alpha(context.getColor(R.color.fire), 0.40f), clear, Shader.TileMode.CLAMP)
        shine.shader = LinearGradient(0f, y - r * 0.88f, 0f, y - r * 0.30f, alpha(Color.WHITE, 0.60f), alpha(Color.WHITE, 0.02f), Shader.TileMode.CLAMP)
        edge.strokeWidth = r * 0.045f
        edge.shader = LinearGradient(x - r, y - r, x + r, y + r, intArrayOf(alpha(Color.WHITE, 0.65f), alpha(Color.WHITE, 0.10f), alpha(context.getColor(R.color.fire), 0.60f)), null, Shader.TileMode.CLAMP)

        var i = 0
        for (row in 0..CELLS) for (column in 0..CELLS) {
            val dx = (column * 2f / CELLS - 1) * ICON
            val dy = (row * 2f / CELLS - 1) * ICON - LIFT
            val far = hypot(dx, dy)
            // The surface of a ball seen from the front
            val pull = if (far == 0f) 1f else sin(far.coerceAtMost(1f) * PI.toFloat() / 2) / far
            mesh[i++] = x + dx * pull * r
            mesh[i++] = y + dy * pull * r
        }
    }

    override fun onDraw(canvas: Canvas) {
        val x = width / 2f
        val y = height / 2f
        val r = radius
        canvas.drawCircle(x, y + r * 0.10f, r * 1.18f, shadow)
        canvas.drawCircle(x, y, r, body)
        canvas.drawCircle(x, y, r, glow)
        canvas.drawBitmapMesh(icon, CELLS, CELLS, mesh, 0, null, 0, iconPaint)
        canvas.drawCircle(x, y, r, rim)
        canvas.save()
        canvas.rotate(-28f, x, y)
        canvas.drawOval(x - r * 0.52f, y - r * 0.90f, x + r * 0.52f, y - r * 0.34f, shine)
        canvas.restore()
        canvas.drawCircle(x, y, r - edge.strokeWidth / 2, edge)
    }

    private fun alpha(color: Int, share: Float) = Color.argb((share * 255).toInt(), Color.red(color), Color.green(color), Color.blue(color))

    private companion object {
        const val CELLS = 20

        /** Half the icon's width as a share of the ball's radius, before the lens enlarges it. */
        const val ICON = 0.67f

        /** The icon sits a little higher, clear of the time below it. */
        const val LIFT = 0.03f
    }
}

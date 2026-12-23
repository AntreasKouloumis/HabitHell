package com.antreaskouloumis.habithell

import kotlin.math.abs
import kotlin.math.sqrt

/** One coordinate pulled to its target. It passes the target a little and comes back, and keeps the speed of a throw. */
class Spring(private val stiffness: Float = 520f, damping: Float = 0.72f) {
    private val drag = 2 * damping * sqrt(stiffness)
    var at = 0f
    var speed = 0f
    var target = 0f

    val resting get() = abs(target - at) < 0.5f && abs(speed) < 20f

    /** Moves on by [seconds], in steps small enough to stay stable after a slow frame. */
    fun advance(seconds: Float) {
        var left = seconds.coerceAtMost(0.064f)
        while (left > 0f) {
            val step = minOf(left, 0.004f)
            speed += ((target - at) * stiffness - speed * drag) * step
            at += speed * step
            left -= step
        }
        if (resting) { at = target; speed = 0f }
    }

    /** Stops a hard throw at a limit, from where the spring pulls it back. */
    fun keepIn(from: Float, to: Float) {
        if (at in from..to) return
        at = at.coerceIn(from, to)
        speed = 0f
    }
}

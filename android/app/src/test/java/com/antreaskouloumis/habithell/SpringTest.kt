package com.antreaskouloumis.habithell

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class SpringTest {
    private fun run(spring: Spring, frame: Float): Pair<Float, Float> {
        var time = 0f
        var most = spring.at
        while (!spring.resting && time < 20f) {
            spring.advance(frame)
            time += frame
            most = maxOf(most, spring.at)
        }
        return time to most
    }

    @Test fun settlesQuicklyWithASmallBounce() {
        val spring = Spring().apply { target = 900f }
        val (time, most) = run(spring, 1 / 60f)
        assertEquals(900f, spring.at, 0.01f)
        assertTrue("took $time s", time < 0.6f)
        assertTrue("went to $most", most > 905f && most < 960f)
    }

    @Test fun staysStableAfterASlowFrame() {
        val spring = Spring().apply { target = 900f; speed = 8000f }
        val (time, most) = run(spring, 0.5f)
        assertEquals(900f, spring.at, 0.01f)
        assertTrue("went to $most in $time s", most < 960f)
    }
}

package com.antreaskouloumis.habithell

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate
import java.time.LocalDateTime

class DayTest {
    // Sunday first, like the page. Monday has nothing due.
    private val week = """[["A"],[],["A","B"],["A"],["A"],["A"],["A"]]"""
    private fun brief(open: String) = """{"day":"2026-12-20","open":$open,"total":3,"streak":4,"week":$week}"""
    private val sunday = LocalDate.of(2026, 12, 20)
    private fun at(h: Int, m: Int = 0) = LocalDateTime.of(2026, 12, 20, h, m)

    @Test fun sameDayIsTakenAsItIs() {
        val day = Day.read(brief("""["Shower"]"""), sunday)
        assertEquals(listOf("Shower"), day.open)
        assertEquals(4, day.streak)
        assertFalse(day.lost)
    }

    @Test fun aFreeDayInBetweenKeepsTheStreak() {
        val day = Day.read(brief("[]"), sunday.plusDays(2))
        assertEquals(listOf("A", "B"), day.open)
        assertEquals(4, day.streak)
        assertFalse(day.lost)
    }

    @Test fun anOpenHabitOrAMissedDayLosesIt() {
        assertTrue(Day.read(brief("""["Shower"]"""), sunday.plusDays(1)).lost)
        assertEquals(0, Day.read(brief("[]"), sunday.plusDays(3)).streak)
    }

    @Test fun remindersFollowTheDay() {
        val open = Day(listOf("Shower"), 3, 4, false)
        assertEquals(at(9), Nags.next(at(8)))
        assertEquals(at(23, 30), Nags.next(at(23)))
        assertEquals(at(8).plusDays(1), Nags.next(at(23, 30)))
        assertEquals("30 minutes left.", Nags.words(open, at(23, 30))?.first)
        assertEquals("Yesterday is gone forever now.", Nags.words(Day(listOf("A"), 1, 0, true), at(8))?.first)
        assertNull(Nags.words(Day(emptyList(), 3, 5, false), at(23, 30)))
        assertNull(Nags.words(open, at(0, 5)))
    }

    @Test fun quotesFitWhatIsOpenAndTakeTurns() {
        val lines = """{"quotes":[{"text":"Go."},{"text":"Lift.","when":["gym"]}]}"""
        assertEquals(listOf("Go."), Day.quotes(lines, listOf("Read")))
        assertEquals(listOf("Go.", "Lift."), Day.quotes(lines, listOf("Hit the GYM")))
        assertEquals(emptyList<String>(), Day.quotes("{}", listOf("Read")))
        assertNull(Nags.quote(emptyList(), at(9)))
        assertEquals(17, ((8..23).map { at(it) } + at(23, 30)).map { Nags.quote(List(40) { n -> "$n" }, it) }.toSet().size)
    }

    @Test fun aMultiplierGrowsToFiveAndStaysThere() {
        fun combo(n: Int) = Day.combo("""{"combo":{"n":$n,"until":99}}""")
        assertNull(combo(0))
        assertEquals(2 to 99L, combo(1))
        assertEquals(5 to 99L, combo(4))
        assertEquals(5 to 99L, combo(5))
        assertNull(Day.combo("{}"))
    }

    @Test fun theBubbleCountsDown() {
        assertEquals("7h", Day.shortLeft(at(16, 30)))
        assertEquals("42m", Day.shortLeft(at(23, 18)))
        assertEquals(0f, Day(emptyList(), 3, 5, false).dread(at(23)))
        assertTrue(Day(listOf("A"), 1, 0, false).dread(at(23, 30)) > 0.95f)
    }
}

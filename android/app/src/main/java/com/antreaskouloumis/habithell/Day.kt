package com.antreaskouloumis.habithell

import org.json.JSONArray
import org.json.JSONObject
import java.time.Duration
import java.time.LocalDate
import java.time.LocalDateTime
import kotlin.math.pow

/** Today as the bubble and the reminders see it. [lost] is true when a day since the last visit was missed. */
class Day(val open: List<String>, val total: Int, val streak: Int, val lost: Boolean) {
    val clean get() = open.isEmpty()
    val done get() = if (total == 0) 1f else 1f - open.size.toFloat() / total

    /** 0 is calm, 1 is the last minutes of a day with everything open. The same curve as in logic.js. */
    fun dread(now: LocalDateTime): Float {
        if (clean) return 0f
        val hour = now.toLocalTime().toSecondOfDay() / 3600.0
        val t = ((hour - 5) / 18.5).coerceIn(0.0, 1.0)
        return (0.08 + 0.92 * t.pow(1.7) * (0.55 + 0.45 * open.size / total)).coerceAtMost(1.0).toFloat()
    }

    companion object {
        /** Reads the brief the page left behind, and works out what it means on [date]. */
        fun read(brief: String, date: LocalDate): Day {
            val json = JSONObject(brief)
            val from = LocalDate.parse(json.getString("day"))
            val open = names(json.getJSONArray("open"))
            val streak = json.getInt("streak")
            if (date <= from) return Day(open, json.getInt("total"), streak, false)
            // The page has not run since: everything due today is open, and any due day in between was missed
            val week = json.getJSONArray("week")
            fun due(day: LocalDate) = names(week.getJSONArray(day.dayOfWeek.value % 7))
            val between = generateSequence(from.plusDays(1)) { it.plusDays(1) }.takeWhile { it < date }
            val lost = open.isNotEmpty() || between.take(7).any { due(it).isNotEmpty() }
            val today = due(date)
            return Day(today, today.size, if (lost) 0 else streak, lost)
        }

        fun left(now: LocalDateTime): Duration = Duration.between(now, now.toLocalDate().plusDays(1).atStartOfDay())

        /** "7h" until the last hour, then "42m". */
        fun shortLeft(now: LocalDateTime): String {
            val minutes = (left(now).seconds + 59) / 60
            return if (minutes >= 60) "${minutes / 60}h" else "${minutes}m"
        }

        private fun names(list: JSONArray) = List(list.length()) { list.getString(it) }
    }
}

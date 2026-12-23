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
        /** The quotes that fit what is [open], the way words.js picks them. A brief from an older page has none. */
        fun quotes(brief: String, open: List<String>): List<String> {
            val list = JSONObject(brief).optJSONArray("quotes") ?: return emptyList()
            return List(list.length()) { list.getJSONObject(it) }.filter { line ->
                val about = line.optJSONArray("when")?.let { names(it) }
                about == null || open.any { habit -> about.any { habit.contains(it, ignoreCase = true) } }
            }.map { it.getString("text") }
        }

        /** What the next habit pays until the hour is over, and the end of that hour. Null when there is nothing to lose. */
        fun combo(brief: String): Pair<Int, Long>? {
            val combo = JSONObject(brief).optJSONObject("combo") ?: return null
            val n = combo.getInt("n")
            // It stays at 5x while the habits keep coming
            return if (n >= 1) minOf(n + 1, 5) to combo.getLong("until") else null
        }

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

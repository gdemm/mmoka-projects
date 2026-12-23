package com.skypulse.weather.util

import com.skypulse.weather.model.DailyWind

object WindText {

    fun level(speedKmh: Double?): Int? {
        val speed = speedKmh ?: return null
        return when {
            speed < 1 -> 0
            speed < 6 -> 1
            speed < 12 -> 2
            speed < 20 -> 3
            speed < 29 -> 4
            speed < 39 -> 5
            speed < 50 -> 6
            speed < 62 -> 7
            speed < 75 -> 8
            speed < 89 -> 9
            speed < 103 -> 10
            speed < 118 -> 11
            else -> 12
        }
    }

    fun direction(directionDeg: Double?): String {
        val text = WeatherUtils.formatWindDirection(directionDeg)
        return text.ifBlank { "—" }
    }

    fun dailyWind(wind: DailyWind?): String {
        val speed = wind?.avg?.speed ?: wind?.max?.speed  // 与彩云官方一致：风力取日均风速，阵风另行显示
        val directionDeg = wind?.avg?.direction ?: wind?.max?.direction
        val directionText = direction(directionDeg)
        val level = level(speed)
        return when {
            directionText == "—" && level == null -> "—"
            level == null -> directionText
            directionText == "—" -> "${level}级"
            else -> "$directionText${level}级"
        }
    }

    fun gust(speedKmh: Double?): String {
        // 阵风源都拿不到时留空占位，不显示 —（后几天由 Open-Meteo 逐日阵风补）
        val level = level(speedKmh) ?: return " "
        return "阵风${level}级"
    }
}

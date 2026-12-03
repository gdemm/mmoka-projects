package com.example.weatherapp

import java.time.LocalDate

data class WindTip(
    val title: String,
    val description: String,
    val level: Int,
    val isGust: Boolean,
    val speedKmh: Double,
    val hour: Int
)

// 根据彩云逐小时阵风/风速生成首页「明天注意防风」提醒。
object WindTipPolicy {

    // 6 级风的下限（与 WindText / WeatherSettings 的蒲福风级边界一致）。
    const val THRESHOLD_KMH = 39.0

    private data class Sample(val speedKmh: Double, val isGust: Boolean, val hour: Int)

    /**
     * 取明天逐小时阵风与持续风中的最大值；达到 6 级才返回提醒。
     * 阵风与持续风相同时按阵风描述，持续风严格更大时才写“风力”。
     */
    fun evaluate(hourly: Hourly, today: LocalDate = LocalDate.now()): WindTip? {
        val tomorrow = today.plusDays(1).toString()
        val sample = strongest(hourly, tomorrow) ?: return null
        if (sample.speedKmh < THRESHOLD_KMH) return null
        val level = WindText.level(sample.speedKmh) ?: return null
        val period = when (sample.hour) {
            in 6..17 -> "白天"
            in 18..23 -> "夜间"
            else -> "凌晨"
        }
        val noun = if (sample.isGust) "阵风" else "风力"
        return WindTip(
            title = "明天注意防风",
            description = "明天${period}${noun}可达${level}级，外出着装注意防风",
            level = level,
            isGust = sample.isGust,
            speedKmh = sample.speedKmh,
            hour = sample.hour
        )
    }

    private fun strongest(hourly: Hourly, date: String): Sample? {
        var best: Sample? = null
        fun consider(datetime: String?, speed: Double?, isGust: Boolean) {
            if (datetime == null || speed == null || !speed.isFinite() || speed < 0) return
            if (!datetime.startsWith(date)) return
            val hour = datetime.substringAfter('T', "").take(2).toIntOrNull() ?: return
            val candidate = Sample(speed, isGust, hour)
            val current = best
            if (current == null || speed > current.speedKmh ||
                (speed == current.speedKmh && isGust && !current.isGust)
            ) {
                best = candidate
            }
        }
        hourly.gust.orEmpty().forEach { consider(it.datetime, it.value, true) }
        hourly.wind.orEmpty().forEach { consider(it.datetime, it.speed, false) }
        return best
    }
}

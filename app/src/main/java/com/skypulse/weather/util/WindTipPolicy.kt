package com.skypulse.weather.util

import com.skypulse.weather.model.HourlyForecast

enum class WindTipPeriod(val label: String) {
    EARLY_MORNING("凌晨"),
    MORNING("上午"),
    NOON("中午"),
    AFTERNOON("下午"),
    NIGHT("夜间");

    companion object {
        fun of(hour: Int): WindTipPeriod = when (hour) {
            in 0..5 -> EARLY_MORNING
            in 6..10 -> MORNING
            in 11..13 -> NOON
            in 14..17 -> AFTERNOON
            in 18..23 -> NIGHT
            else -> MORNING
        }
    }
}

data class WindTipInfo(
    val isGust: Boolean,
    val level: Int,
    val period: WindTipPeriod,
    val peakSpeedKmh: Double,
    val peakDateTime: String?,
    val maxGustSpeedKmh: Double?,
    val maxGustDateTime: String?,
    val dayLabel: String = "明天",
    val rainText: String? = null
) {
    /** 例：今天凌晨阵风可达6级，上午可能会有小雨，外出穿搭注意防雨 */
    val summary: String
        get() {
            val type = if (isGust) "阵风" else "风力"
            val sb = StringBuilder("$dayLabel${period.label}${type}可达${level}级")
            if (rainText != null) sb.append("，").append(rainText).append("，外出穿搭注意防雨")
            else sb.append("，外出穿搭注意防风")
            return sb.toString()
        }

    /** 胶囊短文案 */
    val short: String get() = "$dayLabel${period.label}${if (isGust) "阵风" else ""}${level}级"
}

object WindTipPolicy {

    private fun dayOf(dt: String?): String? = when {
        WeatherUtils.isToday(dt) -> "今天"
        WeatherUtils.isTomorrow(dt) -> "明天"
        else -> null
    }

    private fun rainName(sky: String): String? = when (sky) {
        "LIGHT_RAIN" -> "小雨"; "MODERATE_RAIN" -> "中雨"; "HEAVY_RAIN" -> "大雨"; "STORM_RAIN" -> "暴雨"
        "LIGHT_SNOW" -> "小雪"; "MODERATE_SNOW" -> "中雪"; "HEAVY_SNOW" -> "大雪"; "STORM_SNOW" -> "暴雪"
        "SLEET" -> "雨夹雪"
        else -> null
    }

    /** 看今天剩余 + 明天：取最大阵风/风速，达到 [minLevel] 才提醒；顺带说同时段内最先出现的降水 */
    fun evaluate(hourly: HourlyForecast?, minLevel: Int = 6): WindTipInfo? {
        val gusts = hourly?.gust.orEmpty().filter { dayOf(it.datetime) != null && it.value != null }
        val winds = hourly?.wind.orEmpty().filter { dayOf(it.datetime) != null && it.speed != null }

        val maxGust = gusts.maxByOrNull { it.value ?: Double.NEGATIVE_INFINITY }
        val maxWind = winds.maxByOrNull { it.speed ?: Double.NEGATIVE_INFINITY }
        val gustSpeed = maxGust?.value
        val windSpeed = maxWind?.speed

        val useGust: Boolean
        val peakSpeed: Double
        val peakDateTime: String?
        if (gustSpeed != null && gustSpeed >= (windSpeed ?: Double.NEGATIVE_INFINITY)) {
            useGust = true; peakSpeed = gustSpeed; peakDateTime = maxGust?.datetime
        } else {
            useGust = false; peakSpeed = windSpeed ?: return null; peakDateTime = maxWind?.datetime
        }
        val level = WindText.level(peakSpeed) ?: return null
        if (level < minLevel) return null
        val day = dayOf(peakDateTime) ?: "明天"
        val period = WindTipPeriod.of(WeatherUtils.extractHour(peakDateTime))

        // 降水：今天剩余 + 明天里最先出现的雨/雪
        val rain = hourly?.skycon.orEmpty().firstOrNull { dayOf(it.datetime) != null && it.value?.let(::rainName) != null }
        val rainText = rain?.let {
            val rd = dayOf(it.datetime)!!
            val rp = WindTipPeriod.of(WeatherUtils.extractHour(it.datetime)).label
            val prefix = if (rd == day) rp else "$rd$rp"
            "${prefix}可能会有${rainName(it.value!!)}"
        }

        return WindTipInfo(
            isGust = useGust, level = level, period = period,
            peakSpeedKmh = peakSpeed, peakDateTime = peakDateTime,
            maxGustSpeedKmh = gustSpeed, maxGustDateTime = maxGust?.datetime,
            dayLabel = day, rainText = rainText
        )
    }
}

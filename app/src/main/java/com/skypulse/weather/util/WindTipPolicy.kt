package com.skypulse.weather.util

import com.skypulse.weather.model.HourlyForecast

enum class WindTipPeriod(val label: String) {
    DAY("白天"),
    NIGHT("夜间"),
    EARLY_MORNING("凌晨")
}

data class WindTipInfo(
    val isGust: Boolean,
    val level: Int,
    val period: WindTipPeriod,
    val peakSpeedKmh: Double,
    val peakDateTime: String?,
    val maxGustSpeedKmh: Double?,
    val maxGustDateTime: String?
) {
    val summary: String
        get() {
            val type = if (isGust) "阵风" else "风力"
            return "明天${period.label}${type}可达${level}级，外出着装注意防风"
        }
}

object WindTipPolicy {

    private const val THRESHOLD_KMH = 39.0

    fun evaluate(hourly: HourlyForecast?, minLevel: Int = 6): WindTipInfo? {
        val gusts = hourly?.gust.orEmpty()
            .filter { WeatherUtils.isTomorrow(it.datetime) && it.value != null }
        val winds = hourly?.wind.orEmpty()
            .filter { WeatherUtils.isTomorrow(it.datetime) && it.speed != null }

        val maxGust = gusts.maxByOrNull { it.value ?: Double.NEGATIVE_INFINITY }
        val maxWind = winds.maxByOrNull { it.speed ?: Double.NEGATIVE_INFINITY }
        val gustSpeed = maxGust?.value
        val windSpeed = maxWind?.speed

        val useGust: Boolean
        val peakSpeed: Double
        val peakDateTime: String?
        if (gustSpeed != null && gustSpeed >= (windSpeed ?: Double.NEGATIVE_INFINITY)) {
            useGust = true
            peakSpeed = gustSpeed
            peakDateTime = maxGust?.datetime
        } else {
            useGust = false
            peakSpeed = windSpeed ?: return null
            peakDateTime = maxWind?.datetime
        }
        val level = WindText.level(peakSpeed) ?: return null
        if (level < minLevel) return null
        val hour = WeatherUtils.extractHour(peakDateTime)
        val period = when (hour) {
            in 6..17 -> WindTipPeriod.DAY
            in 18..23 -> WindTipPeriod.NIGHT
            in 0..5 -> WindTipPeriod.EARLY_MORNING
            else -> WindTipPeriod.DAY
        }

        return WindTipInfo(
            isGust = useGust,
            level = level,
            period = period,
            peakSpeedKmh = peakSpeed,
            peakDateTime = peakDateTime,
            maxGustSpeedKmh = gustSpeed,
            maxGustDateTime = maxGust?.datetime
        )
    }
}

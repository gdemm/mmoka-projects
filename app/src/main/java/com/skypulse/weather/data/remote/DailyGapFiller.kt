package com.skypulse.weather.data.remote

import com.skypulse.weather.model.*
import com.skypulse.weather.util.FileLogger
import kotlinx.coroutines.withTimeoutOrNull
import java.util.Locale

/**
 * 彩云逐日数据不足（免费 Token 只有 3 天）时，用 Open-Meteo 把缺的天补到 [want] 天。
 * 只追加彩云没有的日期，彩云已有的天保持原样；补数据失败就原样返回。
 */
object DailyGapFiller {
    private const val TAG = "DailyGapFiller"

    suspend fun fill(resp: WeatherResponse, api: OpenMeteoApi, lon: Double, lat: Double, want: Int): WeatherResponse {
        val result = resp.result ?: return resp
        val d = result.daily ?: return resp
        val have = d.temperature.orEmpty()
        if (have.size >= want.coerceAtMost(15)) return resp
        val om = withTimeoutOrNull(8000) {
            try { api.daily(lat, lon) } catch (e: kotlinx.coroutines.CancellationException) { throw e }
            catch (e: Exception) { FileLogger.w(TAG, "Open-Meteo 失败: ${e.message}"); null }
        }?.daily ?: return resp
        val days = om.time ?: return resp
        val haveDates = have.mapNotNull { it.date?.take(10) }.toSet()
        val lastHave = haveDates.maxOrNull() ?: ""
        val tz = offsetStr(resp.tzshift ?: 28800)
        val idx = days.indices.filter { days[it] > lastHave && days[it] !in haveDates }.take((want - have.size).coerceAtLeast(0))
        if (idx.isEmpty()) return resp
        FileLogger.i(TAG, "彩云 ${have.size} 天，Open-Meteo 补 ${idx.size} 天")

        fun date(i: Int) = days[i] + "T00:00" + tz
        fun <T> at(l: List<T?>?, i: Int): T? = l?.getOrNull(i)
        val temps = idx.map { DailyTemperature(date(it), at(om.temperature_2m_max, it), at(om.temperature_2m_min, it),
            avgOf(at(om.temperature_2m_max, it), at(om.temperature_2m_min, it))) }
        val winds = idx.map { i ->
            val dir = at(om.wind_direction_10m_dominant, i)
            DailyWind(date(i), Wind(at(om.wind_speed_10m_max, i), dir), null, Wind(at(om.wind_speed_10m_mean, i) ?: at(om.wind_speed_10m_max, i), dir))
        }
        val skycons = idx.map { DailySkycon(date(it), wmoToSkycon(at(om.weather_code, it))) }
        val precs = idx.map { i ->
            val sum = at(om.precipitation_sum, i)
            DailyPrecipitation(date(i), sum, 0.0, sum?.div(24.0), at(om.precipitation_probability_max, i))
        }
        val astro = idx.map { i -> DailyAstro(date(i), AstroTime(at(om.sunrise, i)?.substringAfter('T')), AstroTime(at(om.sunset, i)?.substringAfter('T'))) }
        val hum = idx.map { i -> at(om.relative_humidity_2m_mean, i)?.div(100.0).let { DailyValue(date(i), it, it, it) } }

        fun <T> plus(a: List<T>?, b: List<T>) = if (a == null) null else a + b
        val newDaily = d.copy(
            temperature = have + temps,
            temperature_08h_20h = plus(d.temperature_08h_20h, temps),
            temperature_20h_32h = plus(d.temperature_20h_32h, temps),
            wind = plus(d.wind, winds),
            wind_08h_20h = plus(d.wind_08h_20h, winds),
            wind_20h_32h = plus(d.wind_20h_32h, winds),
            skycon = plus(d.skycon, skycons),
            skycon_08h_20h = plus(d.skycon_08h_20h, skycons),
            skycon_20h_32h = plus(d.skycon_20h_32h, skycons),
            precipitation = plus(d.precipitation, precs),
            astro = plus(d.astro, astro),
            humidity = plus(d.humidity, hum)
        )
        // 多日预报的阵风按日期从逐小时阵风取最大值；补的日子没有逐小时，追加每天一条中午阵风。
        val hourly = result.hourly
        val newHourly = hourly?.gust?.let { g ->
            val gDates = g.mapNotNull { it.datetime?.take(10) }.toSet()
            val extra = idx.filter { days[it] !in gDates }.mapNotNull { i ->
                at(om.wind_gusts_10m_max, i)?.let { HourlyValue(days[i] + "T12:00" + tz, it) }
            }
            hourly.copy(gust = g + extra)
        } ?: hourly
        return resp.copy(result = result.copy(daily = newDaily, hourly = newHourly))
    }

    private fun avgOf(a: Double?, b: Double?) = if (a != null && b != null) (a + b) / 2 else a ?: b

    private fun offsetStr(sec: Int): String {
        val s = if (sec < 0) "-" else "+"; val m = kotlin.math.abs(sec) / 60
        return String.format(Locale.US, "%s%02d:%02d", s, m / 60, m % 60)
    }

    /** WMO 天气代码 → 彩云 skycon */
    fun wmoToSkycon(c: Int?): String = when (c) {
        0 -> "CLEAR_DAY"
        1, 2 -> "PARTLY_CLOUDY_DAY"
        3 -> "CLOUDY"
        45, 48 -> "FOG"
        51, 53, 56, 61, 66, 80 -> "LIGHT_RAIN"
        55, 57, 63, 81 -> "MODERATE_RAIN"
        65, 67 -> "HEAVY_RAIN"
        82 -> "STORM_RAIN"
        95, 96, 99 -> "STORM_RAIN"
        71, 77, 85 -> "LIGHT_SNOW"
        73 -> "MODERATE_SNOW"
        75, 86 -> "HEAVY_SNOW"
        else -> "CLOUDY"
    }
}

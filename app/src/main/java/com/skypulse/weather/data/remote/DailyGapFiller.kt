package com.skypulse.weather.data.remote

import com.skypulse.weather.model.*
import com.skypulse.weather.util.FileLogger
import java.util.Locale

/**
 * 彩云逐日数据不足（免费 Token 只有 3 天）时，用 Open-Meteo 把缺的天补到 [want] 天。
 * 只追加彩云没有的日期，彩云已有的天保持原样；补数据失败就原样返回。
 */
object DailyGapFiller {
    private const val TAG = "DailyGapFiller"

    /** 最近一次补数据的结果，显示在多日预报卡片上便于排查（null = 成功或无需补） */
    @Volatile var lastError: String? = null

    private class Om(j: org.json.JSONObject) {
        private val d = j.getJSONObject("daily")
        private fun dl(k: String): List<Double?>? = d.optJSONArray(k)?.let { a -> (0 until a.length()).map { if (a.isNull(it)) null else a.optDouble(it) } }
        private fun sl(k: String): List<String?>? = d.optJSONArray(k)?.let { a -> (0 until a.length()).map { if (a.isNull(it)) null else a.optString(it) } }
        val time = sl("time")?.filterNotNull()
        val weather_code = dl("weather_code")?.map { it?.toInt() }
        val temperature_2m_max = dl("temperature_2m_max"); val temperature_2m_min = dl("temperature_2m_min")
        val precipitation_sum = dl("precipitation_sum"); val precipitation_probability_max = dl("precipitation_probability_max")
        val wind_speed_10m_max = dl("wind_speed_10m_max"); val wind_speed_10m_mean = dl("wind_speed_10m_mean")
        val wind_gusts_10m_max = dl("wind_gusts_10m_max"); val wind_direction_10m_dominant = dl("wind_direction_10m_dominant")
        val sunrise = sl("sunrise"); val sunset = sl("sunset"); val relative_humidity_2m_mean = dl("relative_humidity_2m_mean")
    }

    private const val FIELDS = "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,wind_speed_10m_mean,wind_gusts_10m_max,wind_direction_10m_dominant,sunrise,sunset,relative_humidity_2m_mean"

    private fun fetch(client: okhttp3.OkHttpClient, lat: Double, lon: Double): Om {
        // 先走自有域名代理（国内可达、边缘缓存），失败再直连 Open-Meteo
        val urls = listOf(
            String.format(Locale.US, "https://om.win10.ccwu.cc/?lat=%.4f&lon=%.4f", lat, lon),
            String.format(Locale.US, "https://api.open-meteo.com/v1/forecast?latitude=%.4f&longitude=%.4f&timezone=auto&forecast_days=16&wind_speed_unit=kmh&daily=%s", lat, lon, FIELDS)
        )
        var lastErr: Throwable? = null
        for (url in urls) {
            try {
                val c = client.newBuilder().connectTimeout(6, java.util.concurrent.TimeUnit.SECONDS).readTimeout(10, java.util.concurrent.TimeUnit.SECONDS).build()
                return c.newCall(okhttp3.Request.Builder().url(url).build()).execute().use { r ->
                    val body = r.body?.string().orEmpty()
                    if (!r.isSuccessful) throw RuntimeException("HTTP ${r.code} ${body.take(80)}")
                    Om(org.json.JSONObject(body))
                }
            } catch (e: Throwable) { lastErr = e; FileLogger.w(TAG, "Open-Meteo 拉取失败 $url: ${e.message}") }
        }
        throw lastErr ?: RuntimeException("Open-Meteo 无数据")
    }

    suspend fun fill(resp: WeatherResponse, client: okhttp3.OkHttpClient, lon: Double, lat: Double, want: Int): WeatherResponse {
        val result = resp.result ?: return resp
        val d = result.daily ?: return resp
        val have = d.temperature.orEmpty()
        if (have.size >= want.coerceAtMost(15)) { lastError = null; return resp }
        var err: String? = null
        var om: Om? = null
        for (attempt in 1..2) {
            om = try {
                kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) { fetch(client, lat, lon) }
            } catch (e: kotlinx.coroutines.CancellationException) { throw e }
            catch (e: Throwable) { err = "${e.javaClass.simpleName}: ${e.message}"; FileLogger.w(TAG, "Open-Meteo 失败($attempt): $err"); null }
            if (om != null) break
        }
        if (om == null) { lastError = "后续天数获取失败（$err）"; return resp }
        lastError = null
        val o: Om = om
        val days = o.time ?: return resp
        val haveDates = have.mapNotNull { it.date?.take(10) }.toSet()
        val lastHave = haveDates.maxOrNull() ?: ""
        val tz = offsetStr(resp.tzshift ?: 28800)
        val idx = days.indices.filter { days[it] > lastHave && days[it] !in haveDates }.take((want - have.size).coerceAtLeast(0))
        if (idx.isEmpty()) return resp
        FileLogger.i(TAG, "彩云 ${have.size} 天，Open-Meteo 补 ${idx.size} 天")

        fun date(i: Int) = days[i] + "T00:00" + tz
        fun <T> at(l: List<T?>?, i: Int): T? = l?.getOrNull(i)
        val temps = idx.map { DailyTemperature(date(it), at(o.temperature_2m_max, it), at(o.temperature_2m_min, it),
            avgOf(at(o.temperature_2m_max, it), at(o.temperature_2m_min, it))) }
        val winds = idx.map { i ->
            val dir = at(o.wind_direction_10m_dominant, i)
            DailyWind(date(i), Wind(at(o.wind_speed_10m_max, i), dir), null, Wind(at(o.wind_speed_10m_mean, i) ?: at(o.wind_speed_10m_max, i), dir))
        }
        val skycons = idx.map { DailySkycon(date(it), wmoToSkycon(at(o.weather_code, it))) }
        val precs = idx.map { i ->
            val sum = at(o.precipitation_sum, i)
            DailyPrecipitation(date(i), sum, 0.0, sum?.div(24.0), at(o.precipitation_probability_max, i))
        }
        val astro = idx.map { i -> DailyAstro(date(i), AstroTime(at(o.sunrise, i)?.substringAfter('T')), AstroTime(at(o.sunset, i)?.substringAfter('T'))) }
        val hum = idx.map { i -> at(o.relative_humidity_2m_mean, i)?.div(100.0).let { DailyValue(date(i), it, it, it) } }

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
        // 多日预报的阵风按日期从逐小时阵风取最大值；没有有效阵风的日期追加每天一条中午阵风。
        // 注意彩云逐小时阵风列表可能延伸到后几天但 value 为空，只看日期存在会误判已补。
        val hourly = result.hourly
        val g = hourly?.gust.orEmpty()
        val gDates = g.filter { it.value != null }.mapNotNull { it.datetime?.take(10) }.toSet()
        val extra = days.indices
            .filter { days[it] !in gDates && days[it] <= days[idx.last()] }
            .mapNotNull { i ->
                at(o.wind_gusts_10m_max, i)?.let { HourlyValue(days[i] + "T12:00" + tz, it) }
            }
        val newHourly = hourly?.copy(gust = g + extra)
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

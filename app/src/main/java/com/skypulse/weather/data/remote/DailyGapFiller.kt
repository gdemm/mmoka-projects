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
        val uv_index_max = dl("uv_index_max")
        private val cur = j.optJSONObject("current")
        fun cd(k: String): Double? = cur?.let { if (it.isNull(k)) null else it.optDouble(k) }
        val curTime = cur?.optString("time")
        private val hr = j.optJSONObject("hourly")
        private fun hl(k: String): List<Double?>? = hr?.optJSONArray(k)?.let { a -> (0 until a.length()).map { if (a.isNull(it)) null else a.optDouble(it) } }
        val hTime = hr?.optJSONArray("time")?.let { a -> (0 until a.length()).map { a.optString(it) } }
        val hVisibility = hl("visibility"); val hUv = hl("uv_index"); val hPressure = hl("pressure_msl")
        fun atHour(l: List<Double?>?): Double? {
            val t = curTime?.take(13) ?: return null
            val i = hTime?.indexOfFirst { it.take(13) >= t } ?: -1
            return if (i >= 0) l?.getOrNull(i) else null
        }
    }

    private const val FIELDS = "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,wind_speed_10m_mean,wind_gusts_10m_max,wind_direction_10m_dominant,sunrise,sunset,relative_humidity_2m_mean,uv_index_max"

    private fun fetch(client: okhttp3.OkHttpClient, lat: Double, lon: Double): Om {
        // 先走自有域名代理（国内可达、边缘缓存），失败再直连 Open-Meteo
        val urls = listOf(
            String.format(Locale.US, "https://om.win10.ccwu.cc/?lat=%.4f&lon=%.4f", lat, lon),
            String.format(Locale.US, "https://api.open-meteo.com/v1/forecast?latitude=%.4f&longitude=%.4f&timezone=auto&forecast_days=16&wind_speed_unit=kmh&current=temperature_2m,relative_humidity_2m,apparent_temperature,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m&hourly=visibility,uv_index,pressure_msl,wind_gusts_10m&daily=%s", lat, lon, FIELDS)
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
        val wantDays = want.coerceAtMost(15)
        val idx = days.indices.filter { days[it] > lastHave && days[it] !in haveDates }
            .take((wantDays - have.size).coerceAtLeast(0))
        FileLogger.i(TAG, "已有 ${have.size} 天，Open-Meteo 补 ${idx.size} 天并补齐缺失字段")

        fun date(i: Int) = days[i] + "T00:00" + tz
        fun <T> at(l: List<T?>?, i: Int): T? = l?.getOrNull(i)
        val omByDate = days.indices.associateBy { days[it] }
        fun omTemp(i: Int) = DailyTemperature(date(i), at(o.temperature_2m_max, i), at(o.temperature_2m_min, i),
            avgOf(at(o.temperature_2m_max, i), at(o.temperature_2m_min, i)))
        fun omWind(i: Int): DailyWind {
            val dir = at(o.wind_direction_10m_dominant, i)
            return DailyWind(date(i), Wind(at(o.wind_speed_10m_max, i), dir), null,
                Wind(at(o.wind_speed_10m_mean, i) ?: at(o.wind_speed_10m_max, i), dir))
        }
        // 已有日期：高低温缺失或高==低（晚间昼段 9999 兜底成 0/0）时用 Open-Meteo 修正
        val fixedTemps = have.map { t ->
            val i = omByDate[t.date?.take(10)]
            if (i != null && (t.max == null || t.min == null || t.max == t.min)) omTemp(i) else t
        }
        val temps = fixedTemps + idx.map { omTemp(it) }
        fun mergeWind(existing: List<DailyWind>?): List<DailyWind> {
            val byDate = existing.orEmpty().associateBy { it.date?.take(10) }
            return temps.mapNotNull { t ->
                val dstr = t.date?.take(10) ?: return@mapNotNull null
                val i = omByDate[dstr]
                val w = byDate[dstr]
                when {
                    w == null -> i?.let { omWind(it) }
                    (w.max?.speed == null || w.avg?.speed == null || (w.max?.speed ?: 0.0) > 200.0 || (w.avg?.speed ?: 0.0) > 200.0) && i != null -> omWind(i)
                    else -> w
                }
            }
        }
        fun mergeSkycon(existing: List<DailySkycon>?): List<DailySkycon> {
            val byDate = existing.orEmpty().associateBy { it.date?.take(10) }
            return temps.mapNotNull { t ->
                val dstr = t.date?.take(10) ?: return@mapNotNull null
                byDate[dstr]?.takeIf { !it.value.isNullOrBlank() }
                    ?: omByDate[dstr]?.let { DailySkycon(date(it), wmoToSkycon(at(o.weather_code, it))) }
            }
        }
        val winds = mergeWind(d.wind)
        val skycons = mergeSkycon(d.skycon)
        val precs = temps.mapNotNull { t ->
            val dstr = t.date?.take(10) ?: return@mapNotNull null
            val i = omByDate[dstr] ?: return@mapNotNull null
            val sum = at(o.precipitation_sum, i)
            DailyPrecipitation(date(i), sum, 0.0, sum?.div(24.0), at(o.precipitation_probability_max, i))
        }
        val astro = temps.mapNotNull { t ->
            val dstr = t.date?.take(10) ?: return@mapNotNull null
            val i = omByDate[dstr] ?: return@mapNotNull null
            val old = d.astro.orEmpty().firstOrNull { it.date?.take(10) == dstr }
            if (old?.sunrise?.time != null && old.sunset?.time != null) old
            else DailyAstro(date(i), AstroTime(at(o.sunrise, i)?.substringAfter('T')), AstroTime(at(o.sunset, i)?.substringAfter('T')))
        }
        val hum = temps.mapNotNull { t ->
            val dstr = t.date?.take(10) ?: return@mapNotNull null
            val i = omByDate[dstr] ?: return@mapNotNull null
            at(o.relative_humidity_2m_mean, i)?.div(100.0).let { DailyValue(date(i), it, it, it) }
        }
        val uvDaily = temps.mapNotNull { t ->
            val dstr = t.date?.take(10) ?: return@mapNotNull null
            val i = omByDate[dstr] ?: return@mapNotNull null
            LifeIndexDay(date(i), at(o.uv_index_max, i)?.let { String.format(Locale.US, "%.0f", it) }, uvDesc(at(o.uv_index_max, i)))
        }
        val newDaily = d.copy(
            temperature = temps,
            temperature_08h_20h = temps,
            temperature_20h_32h = temps,
            wind = winds,
            wind_08h_20h = winds,
            wind_20h_32h = mergeWind(d.wind_20h_32h),
            skycon = skycons,
            skycon_08h_20h = skycons,
            skycon_20h_32h = mergeSkycon(d.skycon_20h_32h),
            precipitation = if (d.precipitation.isNullOrEmpty()) precs else d.precipitation,
            astro = astro,
            humidity = if (d.humidity.isNullOrEmpty()) hum else d.humidity,
            life_index = if (d.life_index?.ultraviolet.isNullOrEmpty()) DailyLifeIndex(ultraviolet = uvDaily) else d.life_index
        )
        // 阵风：每个展示日期都要有有效值，缺的用 Open-Meteo 当日最大阵风补一条中午值
        val hourly = result.hourly
        val g = hourly?.gust.orEmpty()
        val gDates = g.filter { it.value != null }.mapNotNull { it.datetime?.take(10) }.toSet()
        val showDates = temps.mapNotNull { it.date?.take(10) }.toSet()
        val extra = days.indices
            .filter { days[it] in showDates && days[it] !in gDates }
            .mapNotNull { i -> at(o.wind_gusts_10m_max, i)?.let { HourlyValue(days[i] + "T12:00" + tz, it) } }
        val newHourly = (hourly ?: HourlyForecast(status = "ok")).copy(gust = g + extra)
        // 实况缺失字段：UV/气压/能见度/体感/湿度用 Open-Meteo 实况补
        val rt = result.realtime
        val uvNow = o.atHour(o.hUv) ?: omByDate[days.firstOrNull()]?.let { at(o.uv_index_max, it) }
        val newRealtime = rt?.copy(
            apparent_temperature = rt.apparent_temperature ?: o.cd("apparent_temperature"),
            humidity = rt.humidity ?: o.cd("relative_humidity_2m")?.div(100.0),
            visibility = rt.visibility ?: o.atHour(o.hVisibility)?.div(1000.0),
            pressure = rt.pressure ?: (o.cd("pressure_msl") ?: o.atHour(o.hPressure))?.times(100.0),
            wind = if (rt.wind?.speed != null) rt.wind else Wind(o.cd("wind_speed_10m"), o.cd("wind_direction_10m")),
            life_index = if (rt.life_index?.ultraviolet?.index != null) rt.life_index else LifeIndex(
                ultraviolet = LifeIndexItem(uvNow?.let { String.format(Locale.US, "%.0f", it) }, uvDesc(uvNow)),
                comfort = rt.life_index?.comfort
            )
        )
        return resp.copy(result = result.copy(realtime = newRealtime, daily = newDaily, hourly = newHourly))
    }

    private fun avgOf(a: Double?, b: Double?) = if (a != null && b != null) (a + b) / 2 else a ?: b

    private fun offsetStr(sec: Int): String {
        val s = if (sec < 0) "-" else "+"; val m = kotlin.math.abs(sec) / 60
        return String.format(Locale.US, "%s%02d:%02d", s, m / 60, m % 60)
    }

    private fun uvDesc(uv: Double?): String = when {
        uv == null -> ""
        uv < 3 -> "低"; uv < 6 -> "中等"; uv < 8 -> "高"; uv < 11 -> "很高"; else -> "极高"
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

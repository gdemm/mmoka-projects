package com.skypulse.weather.data.remote

import com.skypulse.weather.model.*
import com.skypulse.weather.util.FileLogger
import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale

/**
 * 彩云不可用（内置兜底 Token 失效等）时，用 Open-Meteo（免密钥）全量取天气，
 * 映射成彩云 WeatherResponse 结构，UI 无需改动。
 */
object OpenMeteoWeather {
    private const val TAG = "OpenMeteoWeather"

    suspend fun fetch(client: okhttp3.OkHttpClient, lon: Double, lat: Double): WeatherResponse =
        kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
            val url = String.format(
                Locale.US,
                "https://api.open-meteo.com/v1/forecast?latitude=%.4f&longitude=%.4f&timezone=auto&forecast_days=16&wind_speed_unit=kmh" +
                    "&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m" +
                    "&hourly=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation_probability,precipitation,weather_code,cloud_cover,pressure_msl,visibility,wind_speed_10m,wind_direction_10m,wind_gusts_10m,is_day" +
                    "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,wind_speed_10m_mean,wind_gusts_10m_max,wind_direction_10m_dominant,sunrise,sunset,relative_humidity_2m_mean,uv_index_max" +
                    "&minutely_15=precipitation",
                lat, lon
            )
            val c = client.newBuilder()
                .connectTimeout(10, java.util.concurrent.TimeUnit.SECONDS)
                .readTimeout(20, java.util.concurrent.TimeUnit.SECONDS).build()
            val body = c.newCall(okhttp3.Request.Builder().url(url).build()).execute().use { r ->
                val b = r.body?.string().orEmpty()
                if (!r.isSuccessful) throw RuntimeException("Open-Meteo HTTP ${r.code}")
                b
            }
            parse(JSONObject(body), lon, lat)
        }

    private fun JSONArray?.doubles(): List<Double?> =
        if (this == null) emptyList() else (0 until length()).map { if (isNull(it)) null else optDouble(it) }

    private fun JSONArray?.strings(): List<String?> =
        if (this == null) emptyList() else (0 until length()).map { if (isNull(it)) null else optString(it) }

    private fun skycon(code: Int?, isDay: Boolean): String {
        val s = DailyGapFiller.wmoToSkycon(code)
        return if (!isDay) s.replace("_DAY", "_NIGHT") else s
    }

    private fun parse(j: JSONObject, lon: Double, lat: Double): WeatherResponse {
        val tzSec = j.optInt("utc_offset_seconds", 28800)
        val tz = offsetStr(tzSec)
        val cur = j.optJSONObject("current") ?: JSONObject()
        val isDay = cur.optInt("is_day", 1) == 1
        val code = if (cur.isNull("weather_code")) null else cur.optInt("weather_code")

        val h = j.optJSONObject("hourly") ?: JSONObject()
        val hTime = h.optJSONArray("time").strings()
        fun hd(k: String) = h.optJSONArray(k).doubles()
        val hTemp = hd("temperature_2m"); val hApp = hd("apparent_temperature")
        val hPrecip = hd("precipitation"); val hProb = hd("precipitation_probability")
        val hCode = hd("weather_code"); val hCloud = hd("cloud_cover")
        val hHum = hd("relative_humidity_2m"); val hPres = hd("pressure_msl")
        val hVis = hd("visibility"); val hWind = hd("wind_speed_10m")
        val hDir = hd("wind_direction_10m"); val hGust = hd("wind_gusts_10m"); val hDay = hd("is_day")
        // 从当前小时起取 72 小时（彩云 hourlysteps 同量级）
        val curHour = cur.optString("time").take(13)
        var start = hTime.indexOfFirst { (it ?: "") >= curHour }
        if (start < 0) start = 0
        val idx = (start until minOf(hTime.size, start + 72)).toList()
        fun dt(i: Int) = (hTime[i] ?: "") + tz
        val hourly = HourlyForecast(
            status = "ok",
            temperature = idx.map { HourlyValue(dt(it), hTemp.getOrNull(it)) },
            apparent_temperature = idx.map { HourlyValue(dt(it), hApp.getOrNull(it)) },
            precipitation = idx.map { HourlyValue(dt(it), hPrecip.getOrNull(it), hProb.getOrNull(it)) },
            skycon = idx.map { HourlySkycon(dt(it), skycon(hCode.getOrNull(it)?.toInt(), (hDay.getOrNull(it) ?: 1.0) > 0.5)) },
            cloudrate = idx.map { HourlyValue(dt(it), hCloud.getOrNull(it)?.div(100.0)) },
            humidity = idx.map { HourlyValue(dt(it), hHum.getOrNull(it)?.div(100.0)) },
            pressure = idx.map { HourlyValue(dt(it), hPres.getOrNull(it)?.times(100.0)) },
            visibility = idx.map { HourlyValue(dt(it), hVis.getOrNull(it)?.div(1000.0)) },
            wind = idx.map { HourlyWind(dt(it), hWind.getOrNull(it), hDir.getOrNull(it)) },
            gust = idx.map { HourlyValue(dt(it), hGust.getOrNull(it)) }
        )

        val d = j.optJSONObject("daily") ?: JSONObject()
        val dTime = d.optJSONArray("time").strings()
        fun dd(k: String) = d.optJSONArray(k).doubles()
        val dMax = dd("temperature_2m_max"); val dMin = dd("temperature_2m_min")
        val dCode = dd("weather_code"); val dPrecip = dd("precipitation_sum")
        val dProb = dd("precipitation_probability_max"); val dWindMax = dd("wind_speed_10m_max")
        val dGustMax = dd("wind_gusts_10m_max")
        val dWindMean = dd("wind_speed_10m_mean"); val dDir = dd("wind_direction_10m_dominant")
        val dHum = dd("relative_humidity_2m_mean"); val dUv = dd("uv_index_max")
        val sunrise = d.optJSONArray("sunrise").strings(); val sunset = d.optJSONArray("sunset").strings()
        val days = dTime.indices.toList()
        fun date(i: Int) = (dTime[i] ?: "") + "T00:00" + tz
        val temps = days.map { i ->
            val mx = dMax.getOrNull(i); val mn = dMin.getOrNull(i)
            DailyTemperature(date(i), mx, mn, if (mx != null && mn != null) (mx + mn) / 2 else mx ?: mn)
        }
        val winds = days.map { i ->
            DailyWind(date(i), Wind(dWindMax.getOrNull(i), dDir.getOrNull(i)), null,
                Wind(dWindMean.getOrNull(i) ?: dWindMax.getOrNull(i), dDir.getOrNull(i)),
                gust = dGustMax.getOrNull(i))
        }
        val skycons = days.map { DailySkycon(date(it), skycon(dCode.getOrNull(it)?.toInt(), true)) }
        val daily = DailyForecast(
            status = "ok",
            temperature = temps, temperature_08h_20h = temps, temperature_20h_32h = temps,
            wind = winds, wind_08h_20h = winds, wind_20h_32h = winds,
            skycon = skycons, skycon_08h_20h = skycons, skycon_20h_32h = skycons,
            precipitation = days.map { i ->
                val s = dPrecip.getOrNull(i)
                DailyPrecipitation(date(i), s, 0.0, s?.div(24.0), dProb.getOrNull(i))
            },
            astro = days.map { i ->
                DailyAstro(date(i), AstroTime(sunrise.getOrNull(i)?.substringAfter('T')),
                    AstroTime(sunset.getOrNull(i)?.substringAfter('T')))
            },
            humidity = days.map { i ->
                val v = dHum.getOrNull(i)?.div(100.0); DailyValue(date(i), v, v, v)
            },
            life_index = DailyLifeIndex(ultraviolet = days.map { i ->
                LifeIndexDay(date(i), dUv.getOrNull(i)?.let { String.format(Locale.US, "%.0f", it) }, uvDesc(dUv.getOrNull(i)))
            })
        )

        // 短临：15 分钟降水展开成逐分钟 120 点（每点 mm/h 量级近似）
        val m = j.optJSONObject("minutely_15") ?: JSONObject()
        val mTime = m.optJSONArray("time").strings()
        val mPrecip = m.optJSONArray("precipitation").doubles()
        val curTime = cur.optString("time")
        var mStart = mTime.indexOfFirst { (it ?: "") >= curTime.take(16) }
        if (mStart < 0) mStart = 0
        val per15 = (mStart until minOf(mTime.size, mStart + 8)).map { (mPrecip.getOrNull(it) ?: 0.0) * 4.0 }
        val minutely = MinutelyForecast(
            status = "ok", datasource = "open-meteo",
            precipitation_2h = per15.flatMap { v -> List(15) { v } },
            description = if (per15.any { it > 0 }) "未来两小时有降水" else "未来两小时无降水"
        )

        val realtime = RealtimeWeather(
            status = "ok",
            temperature = cur.optDoubleOrNull("temperature_2m"),
            apparent_temperature = cur.optDoubleOrNull("apparent_temperature"),
            humidity = cur.optDoubleOrNull("relative_humidity_2m")?.div(100.0),
            cloudrate = cur.optDoubleOrNull("cloud_cover")?.div(100.0),
            skycon = skycon(code, isDay),
            visibility = hVis.getOrNull(start)?.div(1000.0),
            wind = Wind(cur.optDoubleOrNull("wind_speed_10m"), cur.optDoubleOrNull("wind_direction_10m")),
            pressure = cur.optDoubleOrNull("pressure_msl")?.times(100.0),
            precipitation = Precipitation(local = PrecipitationLocal(
                status = "ok", datasource = "open-meteo",
                intensity = cur.optDoubleOrNull("precipitation")?.times(4.0) ?: 0.0))
        )
        FileLogger.i(TAG, "Open-Meteo 兜底成功 temp=${realtime.temperature} skycon=${realtime.skycon}")
        return WeatherResponse(
            status = "ok", api_status = "open-meteo-fallback",
            tzshift = tzSec, timezone = j.optString("timezone", "Asia/Shanghai"),
            server_time = System.currentTimeMillis() / 1000,
            location = listOf(lon, lat),
            result = WeatherResult(realtime = realtime, minutely = minutely, hourly = hourly, daily = daily)
        )
    }

    private fun JSONObject.optDoubleOrNull(k: String): Double? =
        if (isNull(k) || !has(k)) null else optDouble(k)

    private fun uvDesc(uv: Double?): String = when {
        uv == null -> ""
        uv < 3 -> "低"; uv < 6 -> "中等"; uv < 8 -> "高"; uv < 11 -> "很高"; else -> "极高"
    }

    private fun offsetStr(sec: Int): String {
        val s = if (sec < 0) "-" else "+"; val m = kotlin.math.abs(sec) / 60
        return String.format(Locale.US, "%s%02d:%02d", s, m / 60, m % 60)
    }
}

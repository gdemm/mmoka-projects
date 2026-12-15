package com.skypulse.weather.data.remote

import com.skypulse.weather.model.*
import com.skypulse.weather.util.FileLogger
import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale

/**
 * 和风天气数据源（需用户自备 API Host + Key，免费订阅：实时/24 小时/7 天/分钟降水/预警）。
 * 映射成彩云 WeatherResponse 结构，UI 无需改动。
 */
object QWeatherWeather {
    private const val TAG = "QWeatherWeather"

    suspend fun fetch(
        client: okhttp3.OkHttpClient, lon: Double, lat: Double, apiKey: String, apiHost: String
    ): WeatherResponse = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
        val host = apiHost.trim().removePrefix("https://").removePrefix("http://").trimEnd('/')
        if (apiKey.isBlank() || host.isBlank()) {
            throw IllegalStateException("请先在设置→数据源填写和风 API Host 和 Key")
        }
        val c = client.newBuilder()
            .connectTimeout(10, java.util.concurrent.TimeUnit.SECONDS)
            .readTimeout(20, java.util.concurrent.TimeUnit.SECONDS).build()
        val loc = String.format(Locale.US, "%.2f,%.2f", lon, lat)
        fun get(path: String): JSONObject {
            val url = "https://$host$path?location=$loc&key=$apiKey&lang=zh&unit=m"
            val body = c.newCall(okhttp3.Request.Builder().url(url).build()).execute().use { r ->
                val b = r.body?.string().orEmpty()
                if (!r.isSuccessful) throw RuntimeException("和风 HTTP ${r.code}")
                b
            }
            val j = JSONObject(body)
            val code = j.optString("code")
            if (code != "200") throw RuntimeException("和风接口错误 code=$code")
            return j
        }
        val now = get("/v7/weather/now")
        val hourly = get("/v7/weather/24h")
        val daily = get("/v7/weather/7d")
        val minutely = runCatching { get("/v7/minutely/5m") }.getOrNull()
        val warning = runCatching { get("/v7/warning/now") }.getOrNull()
        parse(now, hourly, daily, minutely, warning, lon, lat)
    }

    private fun JSONObject.s(k: String): String? = optString(k).takeIf { it.isNotBlank() }
    private fun JSONObject.d(k: String): Double? = s(k)?.toDoubleOrNull()
    private fun JSONArray?.objects(): List<JSONObject> =
        if (this == null) emptyList() else (0 until length()).mapNotNull { optJSONObject(it) }

    /** 和风 icon 代码 → 彩云 skycon */
    private fun skycon(icon: String?): String = when (icon) {
        "100", "900" -> "CLEAR_DAY"
        "150" -> "CLEAR_NIGHT"
        "101", "104" -> "CLOUDY"
        "151" -> "CLOUDY"
        "102", "103" -> "PARTLY_CLOUDY_DAY"
        "152", "153" -> "PARTLY_CLOUDY_NIGHT"
        "300", "350", "309", "399" -> "LIGHT_RAIN"
        "301", "351", "305", "314" -> "LIGHT_RAIN"
        "306", "315" -> "MODERATE_RAIN"
        "307", "308", "310", "316", "317" -> "HEAVY_RAIN"
        "311", "312", "318" -> "STORM_RAIN"
        "302", "303", "304" -> "THUNDER_SHOWER"
        "313", "404", "405", "406", "456" -> "SLEET"
        "400", "407", "457", "499" -> "LIGHT_SNOW"
        "401", "408" -> "MODERATE_SNOW"
        "402", "409" -> "HEAVY_SNOW"
        "403", "410" -> "STORM_SNOW"
        "500", "501", "509", "510", "514", "515" -> "FOG"
        "502", "511" -> "LIGHT_HAZE"
        "512" -> "MODERATE_HAZE"
        "513" -> "HEAVY_HAZE"
        "503", "504" -> "DUST"
        "507", "508" -> "SAND"
        else -> "CLOUDY"
    }

    private fun parse(
        nowJ: JSONObject, hourlyJ: JSONObject, dailyJ: JSONObject,
        minutelyJ: JSONObject?, warningJ: JSONObject?, lon: Double, lat: Double
    ): WeatherResponse {
        val now = nowJ.optJSONObject("now") ?: JSONObject()
        val realtime = RealtimeWeather(
            status = "ok",
            temperature = now.d("temp"),
            apparent_temperature = now.d("feelsLike"),
            humidity = now.d("humidity")?.div(100.0),
            cloudrate = now.d("cloud")?.div(100.0),
            skycon = skycon(now.s("icon")),
            visibility = now.d("vis"),
            wind = Wind(now.d("windSpeed"), now.d("wind360")),
            pressure = now.d("pressure")?.times(100.0),
            precipitation = Precipitation(local = PrecipitationLocal(
                status = "ok", datasource = "qweather",
                intensity = now.d("precip") ?: 0.0))
        )

        val hours = hourlyJ.optJSONArray("hourly").objects()
        val hourly = HourlyForecast(
            status = "ok",
            temperature = hours.map { HourlyValue(it.s("fxTime"), it.d("temp")) },
            apparent_temperature = hours.map { HourlyValue(it.s("fxTime"), it.d("temp")) },
            precipitation = hours.map { HourlyValue(it.s("fxTime"), it.d("precip"), it.d("pop")) },
            skycon = hours.map { HourlySkycon(it.s("fxTime"), skycon(it.s("icon"))) },
            cloudrate = hours.map { HourlyValue(it.s("fxTime"), it.d("cloud")?.div(100.0)) },
            humidity = hours.map { HourlyValue(it.s("fxTime"), it.d("humidity")?.div(100.0)) },
            pressure = hours.map { HourlyValue(it.s("fxTime"), it.d("pressure")?.times(100.0)) },
            wind = hours.map { HourlyWind(it.s("fxTime"), it.d("windSpeed"), it.d("wind360")) }
        )

        val days = dailyJ.optJSONArray("daily").objects()
        fun date(o: JSONObject) = (o.s("fxDate") ?: "") + "T00:00+08:00"
        val temps = days.map { o ->
            val mx = o.d("tempMax"); val mn = o.d("tempMin")
            DailyTemperature(date(o), mx, mn, if (mx != null && mn != null) (mx + mn) / 2 else mx ?: mn)
        }
        val windsDay = days.map { DailyWind(date(it), Wind(it.d("windSpeedDay"), it.d("wind360Day")), null, Wind(it.d("windSpeedDay"), it.d("wind360Day"))) }
        val windsNight = days.map { DailyWind(date(it), Wind(it.d("windSpeedNight"), it.d("wind360Night")), null, Wind(it.d("windSpeedNight"), it.d("wind360Night"))) }
        val skyDay = days.map { DailySkycon(date(it), skycon(it.s("iconDay"))) }
        val skyNight = days.map { DailySkycon(date(it), skycon(it.s("iconNight"))) }
        val daily = DailyForecast(
            status = "ok",
            temperature = temps, temperature_08h_20h = temps, temperature_20h_32h = temps,
            wind = windsDay, wind_08h_20h = windsDay, wind_20h_32h = windsNight,
            skycon = skyDay, skycon_08h_20h = skyDay, skycon_20h_32h = skyNight,
            precipitation = days.map { o ->
                val s = o.d("precip")
                DailyPrecipitation(date(o), s, 0.0, s?.div(24.0), null)
            },
            astro = days.map { o ->
                DailyAstro(date(o), AstroTime(o.s("sunrise")), AstroTime(o.s("sunset")))
            },
            humidity = days.map { o ->
                val v = o.d("humidity")?.div(100.0); DailyValue(date(o), v, v, v)
            },
            life_index = DailyLifeIndex(ultraviolet = days.map { o ->
                LifeIndexDay(date(o), o.s("uvIndex"), uvDesc(o.d("uvIndex")))
            })
        )

        // 分钟降水：5 分钟一条（mm/5min）展开成逐分钟 120 点（mm/h 量级）
        val mins = minutelyJ?.optJSONArray("minutely").objects()
        val perMin = mins.take(24).flatMap { o -> List(5) { (o.d("precip") ?: 0.0) * 12.0 } }
        val minutely = MinutelyForecast(
            status = "ok", datasource = "qweather",
            precipitation_2h = perMin,
            description = minutelyJ?.s("summary") ?: if (perMin.any { it > 0 }) "未来两小时有降水" else "未来两小时无降水"
        )

        val warnings = warningJ?.optJSONArray("warning").objects()
        val alert = if (warnings.isEmpty()) null else Alert(
            status = "ok",
            content = warnings.map { w ->
                AlertContent(
                    title = w.s("title"),
                    description = w.s("text"),
                    level = w.s("level"),
                    type = w.s("typeName") ?: w.s("type"),
                    status = w.s("status"),
                    id = w.s("id")
                )
            }
        )

        FileLogger.i(TAG, "和风成功 temp=${realtime.temperature} skycon=${realtime.skycon} 预警=${warnings.size}")
        return WeatherResponse(
            status = "ok", api_status = "qweather",
            tzshift = 28800, timezone = "Asia/Shanghai",
            server_time = System.currentTimeMillis() / 1000,
            location = listOf(lon, lat),
            result = WeatherResult(realtime = realtime, minutely = minutely, hourly = hourly, daily = daily, alert = alert)
        )
    }

    private fun uvDesc(uv: Double?): String = when {
        uv == null -> ""
        uv < 3 -> "低"; uv < 6 -> "中等"; uv < 8 -> "高"; uv < 11 -> "很高"; else -> "极高"
    }
}

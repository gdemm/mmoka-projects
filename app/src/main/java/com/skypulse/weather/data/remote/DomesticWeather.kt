package com.skypulse.weather.data.remote

import com.skypulse.weather.model.*
import com.skypulse.weather.util.FileLogger
import org.json.JSONArray
import org.json.JSONObject
import java.net.URLEncoder
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.util.Locale

/**
 * 免 Key 国内数据源（参考 ZhishengWeather 的公开接口接入方式）：
 * - 小米公开接口 weatherapi.market.xiaomi.com（实况/逐时/15 天/预警/AQI）
 * - 中央气象台 nmc.cn（测站实况/7 天/逐 3 小时/AQI；转载需标注数据来源：中央气象台）
 * - 腾讯天气 wis.qq.com（实况/逐时/逐日/预警）
 * 三者都先用小米 geo 按坐标反查省/市/区名，再映射成彩云 WeatherResponse 结构。
 */
object DomesticWeather {
    private const val TAG = "DomesticWeather"
    private const val UA =
        "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36"
    private const val XIAOMI_APP_KEY = "weather20151024"
    private const val XIAOMI_SIGN = "zUFJoAR2ZVrDy1vF3D07"

    private data class Geo(val name: String, val city: String, val province: String, val locationKey: String)

    // ---------- 公共工具 ----------

    private fun client(base: okhttp3.OkHttpClient) = base.newBuilder()
        .connectTimeout(10, java.util.concurrent.TimeUnit.SECONDS)
        .readTimeout(20, java.util.concurrent.TimeUnit.SECONDS).build()

    private fun getText(c: okhttp3.OkHttpClient, url: String): String {
        val req = okhttp3.Request.Builder().url(url).header("User-Agent", UA).build()
        return c.newCall(req).execute().use { r ->
            val b = r.body?.string().orEmpty()
            if (!r.isSuccessful) throw RuntimeException("HTTP ${r.code} $url")
            b
        }
    }

    private fun JSONObject.s(k: String): String? =
        optString(k).takeIf { it.isNotBlank() && it != "9999" && it != "-" }

    private fun JSONObject.d(k: String): Double? = s(k)?.toDoubleOrNull()?.takeIf { it != 9999.0 }
    private fun JSONArray?.objects(): List<JSONObject> =
        if (this == null) emptyList() else (0 until length()).mapNotNull { optJSONObject(it) }

    /** 国标天气现象码 → 彩云 skycon */
    private fun chinaSkycon(code: String?, isDay: Boolean = true): String {
        val n = code?.filter { it.isDigit() }?.trimStart('0')?.ifEmpty { "0" } ?: return "CLOUDY"
        return when (n) {
            "0" -> if (isDay) "CLEAR_DAY" else "CLEAR_NIGHT"
            "1" -> if (isDay) "PARTLY_CLOUDY_DAY" else "PARTLY_CLOUDY_NIGHT"
            "2" -> "CLOUDY"
            "3", "301" -> "LIGHT_RAIN"
            "4", "5" -> "THUNDER_SHOWER"
            "6", "19" -> "SLEET"
            "7", "21" -> "LIGHT_RAIN"
            "8", "22" -> "MODERATE_RAIN"
            "9", "23" -> "HEAVY_RAIN"
            "10", "11", "12", "24", "25" -> "STORM_RAIN"
            "13", "302" -> "LIGHT_SNOW"
            "14", "26", "34" -> "LIGHT_SNOW"
            "15", "27" -> "MODERATE_SNOW"
            "16", "28" -> "HEAVY_SNOW"
            "17" -> "STORM_SNOW"
            "18", "32", "35", "49", "57", "58" -> "FOG"
            "29", "30" -> "DUST"
            "20", "31" -> "SAND"
            "53" -> "LIGHT_HAZE"
            "54" -> "MODERATE_HAZE"
            "55" -> "HEAVY_HAZE"
            "56" -> "HEAVY_HAZE"
            else -> "CLOUDY"
        }
    }

    private fun windDirDegree(text: String?): Double? {
        val t = text?.trim()?.removeSuffix("风") ?: return null
        return when (t) {
            "北" -> 0.0; "东北" -> 45.0; "东" -> 90.0; "东南" -> 135.0
            "南" -> 180.0; "西南" -> 225.0; "西" -> 270.0; "西北" -> 315.0
            "北偏东", "东北偏北" -> 22.5; "东北偏东", "东偏北" -> 67.5
            "东偏南", "东南偏东" -> 112.5; "东南偏南", "南偏东" -> 157.5
            "南偏西", "西南偏南" -> 202.5; "西南偏西", "西偏南" -> 247.5
            "西偏北", "西北偏西" -> 292.5; "西北偏北", "北偏西" -> 337.5
            else -> null
        }
    }

    /** 蒲福风级文本（微风/3-4级）→ km/h 保守估值 */
    private fun windPowerSpeed(text: String?): Double? = when {
        text.isNullOrBlank() -> null
        text.contains("微风") -> 8.0
        // 晚间昼段风力为 9999 占位，不能当风级
        else -> Regex("""\d+""").findAll(text).mapNotNull { it.value.toDoubleOrNull() }
            .filter { it in 0.0..12.0 }.toList().maxOrNull()?.times(5.0)
    }

    private fun aqiLevel(aqi: Double?): String? = aqi?.toInt()?.let {
        when {
            it <= 50 -> "优"; it <= 100 -> "良"; it <= 150 -> "轻度"
            it <= 200 -> "中度"; it <= 300 -> "重度"; else -> "严重"
        }
    }

    private fun isDayNow(): Boolean {
        val h = LocalDateTime.now(ZoneOffset.ofHours(8)).hour
        return h in 6..18
    }

    private fun response(
        source: String, lon: Double, lat: Double,
        realtime: RealtimeWeather, hourly: HourlyForecast?,
        daily: DailyForecast?, minutely: MinutelyForecast?, alert: Alert?
    ) = WeatherResponse(
        status = "ok", api_status = source,
        tzshift = 28800, timezone = "Asia/Shanghai",
        server_time = System.currentTimeMillis() / 1000,
        location = listOf(lon, lat),
        result = WeatherResult(realtime = realtime, minutely = minutely, hourly = hourly, daily = daily, alert = alert)
    )

    private fun geo(c: okhttp3.OkHttpClient, lon: Double, lat: Double): Geo {
        val url = String.format(
            Locale.US,
            "https://weatherapi.market.xiaomi.com/wtr-v3/location/city/geo?latitude=%.4f&longitude=%.4f&locale=zh_CN&appKey=%s&sign=%s",
            lat, lon, XIAOMI_APP_KEY, XIAOMI_SIGN
        )
        val arr = JSONArray(getText(c, url))
        val first = arr.objects().firstOrNull { it.optInt("status", -1) == 0 }
            ?: throw RuntimeException("小米反查城市失败")
        val parts = (first.s("affiliation") ?: "").split(",").map { it.trim() }
            .filter { it.isNotBlank() && it != "中国" }
        val city = parts.getOrNull(0) ?: first.s("name") ?: throw RuntimeException("小米反查无城市")
        val provinceRaw = parts.getOrNull(1) ?: city
        val province = when {
            provinceRaw.endsWith("省") || provinceRaw.endsWith("市") ||
                provinceRaw.endsWith("自治区") || provinceRaw.endsWith("特别行政区") -> provinceRaw
            provinceRaw in listOf("内蒙古", "广西", "西藏", "宁夏", "新疆") -> provinceRaw + "自治区"
            provinceRaw in listOf("香港", "澳门") -> provinceRaw + "特别行政区"
            else -> provinceRaw + "省"
        }
        return Geo(
            name = first.s("name") ?: city, city = city, province = province,
            locationKey = first.s("locationKey") ?: first.s("key")
                ?: throw RuntimeException("小米反查无 locationKey")
        )
    }

    // ---------- 小米公开接口 ----------

    suspend fun fetchXiaomi(base: okhttp3.OkHttpClient, lon: Double, lat: Double): WeatherResponse =
        kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
            val c = client(base)
            val g = geo(c, lon, lat)
            val url = String.format(
                Locale.US,
                "https://weatherapi.market.xiaomi.com/wtr-v3/weather/all?latitude=%.4f&longitude=%.4f&isLocated=false&locationKey=%s&days=15&appKey=%s&sign=%s&isGlobal=false&locale=zh_CN",
                lat, lon, URLEncoder.encode(g.locationKey, "UTF-8"), XIAOMI_APP_KEY, XIAOMI_SIGN
            )
            val j = JSONObject(getText(c, url))
            val cur = j.optJSONObject("current") ?: throw RuntimeException("小米无实况")
            fun unit(o: JSONObject?, k: String) = o?.optJSONObject(k)?.d("value")
            val aqiJ = j.optJSONObject("aqi")
            val realtime = RealtimeWeather(
                status = "ok",
                temperature = unit(cur, "temperature"),
                apparent_temperature = unit(cur, "feelsLike"),
                humidity = unit(cur, "humidity")?.div(100.0),
                skycon = chinaSkycon(cur.s("weather"), isDayNow()),
                visibility = unit(cur, "visibility"),
                wind = Wind(
                    cur.optJSONObject("wind")?.optJSONObject("speed")?.d("value"),
                    cur.optJSONObject("wind")?.optJSONObject("direction")?.d("value")
                ),
                pressure = unit(cur, "pressure")?.times(100.0),
                air_quality = aqiJ?.let {
                    AirQuality(
                        pm25 = it.d("pm25"), pm10 = it.d("pm10"), o3 = it.d("o3"),
                        so2 = it.d("so2"), no2 = it.d("no2"), co = it.d("co"),
                        aqi = AirQualityIndex(chn = it.d("aqi")),
                        // suggest 是整句长文案，UI 只显示短等级（同彩云 description.chn）
                        description = AirQualityDescription(chn = aqiLevel(it.d("aqi")))
                    )
                }
            )
            // 逐时：pubTime 起逐小时温度/现象码
            val fh = j.optJSONObject("forecastHourly")
            val hTemp = fh?.optJSONObject("temperature")
            val hWeather = fh?.optJSONObject("weather")
            val start = parseOffsetTime(hTemp?.s("pubTime") ?: hWeather?.s("pubTime"))
            val temps = hTemp?.optJSONArray("value")?.let { a ->
                (0 until a.length()).map { if (a.isNull(it)) null else a.optDouble(it) }
            } ?: emptyList()
            val codes = hWeather?.optJSONArray("value")?.let { a ->
                (0 until a.length()).map { if (a.isNull(it)) null else a.optInt(it).toString() }
            } ?: emptyList()
            val hWind = fh?.optJSONObject("wind")?.optJSONArray("value").objects()
            val hourly = if (start != null && temps.isNotEmpty()) {
                val fmt = DateTimeFormatter.ISO_OFFSET_DATE_TIME
                // 小米逐时从下一整点起，UI 首项标「现在」：补一条实况当前小时，避免错位
                val nowHour = java.time.OffsetDateTime.now(ZoneOffset.ofHours(8))
                    .withMinute(0).withSecond(0).withNano(0)
                val prepend = start.isAfter(nowHour)
                val headTemp = if (prepend) listOf(HourlyValue(nowHour.format(fmt), realtime.temperature)) else emptyList()
                val headSky = if (prepend) listOf(HourlySkycon(nowHour.format(fmt), realtime.skycon)) else emptyList()
                val headWind = if (prepend) listOf(HourlyWind(nowHour.format(fmt), realtime.wind?.speed, realtime.wind?.direction)) else emptyList()
                HourlyForecast(
                    status = "ok",
                    temperature = headTemp + temps.mapIndexed { i, v -> HourlyValue(start.plusHours(i.toLong()).format(fmt), v) },
                    skycon = headSky + temps.indices.map { i ->
                        val t = start.plusHours(i.toLong())
                        HourlySkycon(t.format(fmt), chinaSkycon(codes.getOrNull(i), t.hour in 6..18))
                    },
                    wind = headWind + temps.indices.map { i ->
                        val w = hWind.getOrNull(i)
                        HourlyWind(start.plusHours(i.toLong()).format(fmt), w?.d("speed"), w?.d("direction"))
                    }
                )
            } else null
            // 逐日 15 天：from=白天（高），to=夜间（低）
            val fd = j.optJSONObject("forecastDaily")
            val dTemps = fd?.optJSONObject("temperature")?.optJSONArray("value").objects()
            val dWeathers = fd?.optJSONObject("weather")?.optJSONArray("value").objects()
            val dSun = fd?.optJSONObject("sunRiseSet")?.optJSONArray("value").objects()
            val dProb = fd?.optJSONObject("precipitationProbability")?.optJSONArray("value")?.let { a ->
                (0 until a.length()).map { a.optString(it).toDoubleOrNull() }
            } ?: emptyList()
            val today = LocalDate.now(ZoneOffset.ofHours(8))
            fun date(i: Int) = today.plusDays(i.toLong()).toString() + "T00:00+08:00"
            val tempsD = dTemps.mapIndexed { i, o ->
                val mx = o.d("from"); val mn = o.d("to")
                DailyTemperature(date(i), mx, mn, if (mx != null && mn != null) (mx + mn) / 2 else mx ?: mn)
            }
            val skyDay = dWeathers.mapIndexed { i, o -> DailySkycon(date(i), chinaSkycon(o.s("from"), true)) }
            val skyNight = dWeathers.mapIndexed { i, o -> DailySkycon(date(i), chinaSkycon(o.s("to"), false)) }
            val daily = DailyForecast(
                status = "ok",
                temperature = tempsD, temperature_08h_20h = tempsD, temperature_20h_32h = tempsD,
                skycon = skyDay, skycon_08h_20h = skyDay, skycon_20h_32h = skyNight,
                precipitation = dTemps.indices.map { i ->
                    DailyPrecipitation(date(i), null, null, null, dProb.getOrNull(i))
                },
                astro = dSun.mapIndexed { i, o ->
                    DailyAstro(
                        date(i),
                        AstroTime(o.s("from")?.substringAfter('T')?.take(5)),
                        AstroTime(o.s("to")?.substringAfter('T')?.take(5))
                    )
                }
            )
            val alerts = j.optJSONArray("alerts").objects()
            val alert = if (alerts.isEmpty()) null else Alert(
                status = "ok",
                content = alerts.map { a ->
                    AlertContent(
                        title = a.s("title"), description = a.s("detail"),
                        level = a.s("level"), type = a.s("type")
                    )
                }
            )
            val min = j.optJSONObject("minutely")?.optJSONObject("precipitation")
            val minValues = min?.optJSONArray("value")?.let { a ->
                (0 until a.length()).map { a.optDouble(it) }
            }
            val minutely = minValues?.takeIf { it.isNotEmpty() }?.let {
                MinutelyForecast(
                    status = "ok", datasource = "xiaomi",
                    precipitation_2h = it,
                    description = min.s("description") ?: min.s("shortDescription")
                )
            }
            FileLogger.i(TAG, "小米成功 ${g.province}${g.city} temp=${realtime.temperature}")
            response("xiaomi", lon, lat, realtime, hourly, daily, minutely, alert)
        }

    private fun parseOffsetTime(s: String?): java.time.OffsetDateTime? =
        s?.let { runCatching { java.time.OffsetDateTime.parse(it) }.getOrNull() }

    // ---------- 中央气象台 nmc.cn ----------

    suspend fun fetchNmc(base: okhttp3.OkHttpClient, lon: Double, lat: Double): WeatherResponse =
        kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
            val c = client(base)
            val g = geo(c, lon, lat)
            val provinces = JSONArray(getText(c, "https://www.nmc.cn/f/rest/province")).objects()
            val province = provinces.firstOrNull { p ->
                val name = p.s("name") ?: return@firstOrNull false
                name == g.province || g.province.startsWith(name.removeSuffix("省").removeSuffix("市")) ||
                    name.startsWith(g.province.removeSuffix("省").removeSuffix("市"))
            } ?: throw RuntimeException("中央气象台无此省：${g.province}")
            val entries = JSONArray(
                getText(c, "https://www.nmc.cn/f/rest/province/${province.s("code")}")
            ).objects()
            fun strip(s: String) = s.removeSuffix("市").removeSuffix("区").removeSuffix("县")
            val station = entries.firstOrNull { strip(it.s("city") ?: "") == strip(g.name) }
                ?: entries.firstOrNull { strip(it.s("city") ?: "") == strip(g.city) }
                ?: entries.firstOrNull { (it.s("city") ?: "").contains(strip(g.city)) }
                ?: throw RuntimeException("中央气象台无此站：${g.city}")
            val code = station.s("code") ?: throw RuntimeException("中央气象台站点无代码")
            val full = JSONObject(getText(c, "https://www.nmc.cn/rest/weather?stationid=$code"))
                .optJSONObject("data") ?: throw RuntimeException("中央气象台无数据")
            val real = full.optJSONObject("real") ?: throw RuntimeException("中央气象台无实况")
            val rw = real.optJSONObject("weather") ?: JSONObject()
            val rwind = real.optJSONObject("wind") ?: JSONObject()
            val air = full.optJSONObject("air")
            val realtime = RealtimeWeather(
                status = "ok",
                temperature = rw.d("temperature"),
                apparent_temperature = rw.d("feelst"),
                humidity = rw.d("humidity")?.div(100.0),
                skycon = chinaSkycon(rw.s("img"), isDayNow()),
                wind = Wind(
                    rwind.d("speed")?.times(3.6) ?: windPowerSpeed(rwind.s("power")),
                    rwind.d("degree") ?: windDirDegree(rwind.s("direct"))
                ),
                pressure = rw.d("airpressure")?.times(100.0),
                precipitation = Precipitation(local = PrecipitationLocal(
                    status = "ok", datasource = "nmc", intensity = rw.d("rain") ?: 0.0)),
                air_quality = air?.let {
                    AirQuality(
                        aqi = AirQualityIndex(chn = it.d("aqi")),
                        description = AirQualityDescription(chn = it.s("text"))
                    )
                }
            )
            // 逐日 7 天（晚间当天昼段为 9999，用夜段/实况兜底高低温）
            val detail = full.optJSONObject("predict")?.optJSONArray("detail").objects()
            val tempChart = full.optJSONArray("tempchart").objects()
            fun date(i: Int, o: JSONObject) = (o.s("date") ?: LocalDate.now(ZoneOffset.ofHours(8)).plusDays(i.toLong()).toString()) + "T00:00+08:00"
            val tempsD = detail.mapIndexed { i, o ->
                val dayT = o.optJSONObject("day")?.optJSONObject("weather")?.d("temperature")
                val nightT = o.optJSONObject("night")?.optJSONObject("weather")?.d("temperature")
                val chart = tempChart.firstOrNull { (it.s("time") ?: "").startsWith(o.s("date") ?: "x") }
                val mx = dayT ?: chart?.d("max_temp") ?: nightT
                val mn = nightT ?: chart?.d("min_temp") ?: dayT
                DailyTemperature(date(i, o), mx, mn, if (mx != null && mn != null) (mx + mn) / 2 else mx ?: mn)
            }
            val skyDay = detail.mapIndexed { i, o ->
                DailySkycon(date(i, o), chinaSkycon(
                    o.optJSONObject("day")?.optJSONObject("weather")?.s("img")
                        ?: o.optJSONObject("night")?.optJSONObject("weather")?.s("img"), true))
            }
            val skyNight = detail.mapIndexed { i, o ->
                DailySkycon(date(i, o), chinaSkycon(
                    o.optJSONObject("night")?.optJSONObject("weather")?.s("img"), false))
            }
            fun winds(half: String) = detail.mapIndexed { i, o ->
                val w = o.optJSONObject(half)?.optJSONObject("wind") ?: JSONObject()
                val wind = Wind(windPowerSpeed(w.s("power")), windDirDegree(w.s("direct")))
                DailyWind(date(i, o), wind, null, wind)
            }
            val sun = real.optJSONObject("sunriseSunset")
            val daily = DailyForecast(
                status = "ok",
                temperature = tempsD, temperature_08h_20h = tempsD, temperature_20h_32h = tempsD,
                wind = winds("day"), wind_08h_20h = winds("day"), wind_20h_32h = winds("night"),
                skycon = skyDay, skycon_08h_20h = skyDay, skycon_20h_32h = skyNight,
                precipitation = detail.mapIndexed { i, o ->
                    val s = o.d("precipitation")
                    DailyPrecipitation(date(i, o), s, 0.0, s?.div(24.0), null)
                },
                astro = detail.mapIndexed { i, o ->
                    if (i == 0) DailyAstro(
                        date(i, o),
                        AstroTime(sun?.s("sunrise")?.substringAfter(' ')),
                        AstroTime(sun?.s("sunset")?.substringAfter(' '))
                    ) else DailyAstro(date(i, o), null, null)
                }
            )
            // 逐 3 小时：预报页 HTML hour3 块（失败不影响主数据）
            val hourly = runCatching {
                val pageUrl = station.s("url") ?: return@runCatching null
                parseNmcHourly(getText(c, "https://www.nmc.cn$pageUrl"))
            }.getOrNull()
            FileLogger.i(TAG, "中央气象台成功 ${station.s("city")} temp=${realtime.temperature} 数据来源：中央气象台")
            response("nmc", lon, lat, realtime, hourly, daily, null, null)
        }

    private fun parseNmcHourly(html: String): HourlyForecast? {
        val start = html.indexOf("id=hourValues")
        if (start < 0) return null
        val section = html.substring(start, minOf(html.length, start + 200_000))
        val blocks = Regex("""class="?hour3""").findAll(section).toList()
        if (blocks.isEmpty()) return null
        val today = LocalDate.now(ZoneOffset.ofHours(8))
        var dayOffset = 0
        var prevHour = -1
        val temps = mutableListOf<HourlyValue>()
        val skycons = mutableListOf<HourlySkycon>()
        val winds = mutableListOf<HourlyWind>()
        val hums = mutableListOf<HourlyValue>()
        blocks.forEachIndexed { i, m ->
            val end = blocks.getOrNull(i + 1)?.range?.first ?: section.length
            val block = section.substring(m.range.first, minOf(end, m.range.first + 1200))
            val label = Regex("""<div>\s*(?:(\d{1,2})日)?(\d{1,2}):(\d{2})\s*</div>""").find(block)
                ?: return@forEachIndexed
            val hour = label.groupValues[2].toInt()
            if (prevHour >= 0 && hour < prevHour) dayOffset++
            prevHour = hour
            val values = Regex("""<div[^>]*>\s*([^<>]*?)\s*</div>""").findAll(block)
                .map { it.groupValues[1] }.filter { it.isNotEmpty() && !it.contains("px") }.toList()
            val temp = values.firstOrNull { it.endsWith("°") || it.endsWith("℃") }
                ?.trimEnd('°', '℃')?.toDoubleOrNull()
            val speed = values.firstOrNull { it.endsWith("m/s") }
                ?.removeSuffix("m/s")?.toDoubleOrNull()?.times(3.6)
            val dir = values.firstOrNull { it.endsWith("风") && it != "微风" && it.length <= 4 }
            val humidity = values.firstOrNull { it.endsWith("%") }
                ?.removeSuffix("%")?.toDoubleOrNull()?.div(100.0)
            val code = Regex("""40x40/[^/"]+/(\d+)\.png""").find(block)?.groupValues?.get(1)
            val dt = String.format(
                Locale.US, "%sT%02d:%s+08:00",
                today.plusDays(dayOffset.toLong()), hour, label.groupValues[3]
            )
            temps += HourlyValue(dt, temp)
            skycons += HourlySkycon(dt, chinaSkycon(code, hour in 6..18))
            winds += HourlyWind(dt, speed, windDirDegree(dir))
            hums += HourlyValue(dt, humidity)
        }
        if (temps.isEmpty()) return null
        return HourlyForecast(
            status = "ok", temperature = temps, skycon = skycons, wind = winds, humidity = hums
        )
    }

    // ---------- 腾讯天气 wis.qq.com ----------

    suspend fun fetchTencent(base: okhttp3.OkHttpClient, lon: Double, lat: Double): WeatherResponse =
        kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
            val c = client(base)
            val g = geo(c, lon, lat)
            val area = "province=${URLEncoder.encode(g.province, "UTF-8")}&city=${URLEncoder.encode(g.city, "UTF-8")}"
            val root = JSONObject(getText(
                c,
                "https://wis.qq.com/weather/common?source=pc&weather_type=observe%7Cforecast_24h%7Cforecast_1h%7Cindex%7Calarm&$area"
            ))
            if (root.optString("status") != "200") throw RuntimeException("腾讯天气状态 ${root.optString("status")}")
            val data = root.optJSONObject("data") ?: throw RuntimeException("腾讯天气无数据")
            val obs = data.optJSONObject("observe") ?: throw RuntimeException("腾讯天气无实况")
            val realtime = RealtimeWeather(
                status = "ok",
                temperature = obs.d("degree"),
                humidity = obs.d("humidity")?.div(100.0),
                skycon = chinaSkycon(obs.s("weather_code"), isDayNow()),
                wind = Wind(
                    windPowerSpeed(obs.s("wind_power")),
                    windDirDegree(obs.s("wind_direction_name"))
                ),
                pressure = obs.d("pressure")?.times(100.0),
                precipitation = Precipitation(local = PrecipitationLocal(
                    status = "ok", datasource = "tencent", intensity = obs.d("precipitation") ?: 0.0))
            )
            // 逐时 forecast_1h
            val hObj = data.optJSONObject("forecast_1h")
            val hourRows = hObj?.keys()?.asSequence()?.mapNotNull { hObj.optJSONObject(it) }
                ?.sortedBy { it.s("update_time") ?: "" }?.toList() ?: emptyList()
            fun tencentDt(raw: String?): String? {
                val v = raw?.filter { it.isDigit() } ?: return null
                if (v.length < 12) return null
                return "${v.substring(0, 4)}-${v.substring(4, 6)}-${v.substring(6, 8)}T${v.substring(8, 10)}:${v.substring(10, 12)}+08:00"
            }
            val hourly = if (hourRows.isEmpty()) null else HourlyForecast(
                status = "ok",
                temperature = hourRows.map { HourlyValue(tencentDt(it.s("update_time")), it.d("degree")) },
                skycon = hourRows.map {
                    val dt = tencentDt(it.s("update_time"))
                    HourlySkycon(dt, chinaSkycon(it.s("weather_code"), (dt?.substring(11, 13)?.toIntOrNull() ?: 12) in 6..18))
                },
                wind = hourRows.map {
                    HourlyWind(tencentDt(it.s("update_time")), null, windDirDegree(it.s("wind_direction")))
                }
            )
            // 逐日 forecast_24h（含昨日，过滤掉）
            val dObj = data.optJSONObject("forecast_24h")
            val today = LocalDate.now(ZoneOffset.ofHours(8))
            val dayRows = dObj?.keys()?.asSequence()?.mapNotNull { dObj.optJSONObject(it) }
                ?.sortedBy { it.s("time") ?: "" }
                ?.filter { (it.s("time") ?: "") >= today.toString() }?.toList() ?: emptyList()
            fun date(o: JSONObject) = (o.s("time") ?: today.toString()) + "T00:00+08:00"
            val tempsD = dayRows.map { o ->
                val mx = o.d("max_degree"); val mn = o.d("min_degree")
                DailyTemperature(date(o), mx, mn, if (mx != null && mn != null) (mx + mn) / 2 else mx ?: mn)
            }
            val skyDay = dayRows.map { DailySkycon(date(it), chinaSkycon(it.s("day_weather_code"), true)) }
            val skyNight = dayRows.map { DailySkycon(date(it), chinaSkycon(it.s("night_weather_code"), false)) }
            val daily = DailyForecast(
                status = "ok",
                temperature = tempsD, temperature_08h_20h = tempsD, temperature_20h_32h = tempsD,
                skycon = skyDay, skycon_08h_20h = skyDay, skycon_20h_32h = skyNight,
                air_quality = DailyAirQuality(
                    aqi = dayRows.map { DailyAqiIndexValue(date(it), AirQualityIndex(chn = it.d("aqi")), null, null) }
                )
            )
            val alarms = data.optJSONArray("alarm").objects()
                .filter { (it.s("city") ?: "").isBlank() || g.city.contains(it.s("city")!!.removeSuffix("市")) || (it.s("city") ?: "").contains(g.city.removeSuffix("市")) }
            val alert = if (alarms.isEmpty()) null else Alert(
                status = "ok",
                content = alarms.map { a ->
                    AlertContent(
                        province = a.s("province"), city = a.s("city"), county = a.s("county"),
                        title = "${a.s("province").orEmpty()}${a.s("city").orEmpty()}${a.s("county").orEmpty()}${a.s("type_name").orEmpty()}${a.s("level_name").orEmpty()}预警",
                        description = a.s("detail"),
                        level = a.s("level_name")?.let { it + "预警" },
                        type = a.s("type_name")
                    )
                }
            )
            FileLogger.i(TAG, "腾讯成功 ${g.province}${g.city} temp=${realtime.temperature}")
            response("tencent", lon, lat, realtime, hourly, daily, null, alert)
        }
}

package com.skypulse.weather.data.remote

import com.skypulse.weather.model.*
import com.skypulse.weather.util.FileLogger
import java.net.URLEncoder
import java.time.LocalDate
import java.time.ZoneOffset
import java.util.Locale
import kotlinx.coroutines.async
import kotlinx.coroutines.selects.onAwait
import kotlinx.coroutines.selects.select

/**
 * 彩云逐日数据不足（免费 Token 只有 3 天）时，用中国天气网（weather.com.cn）
 * 把后面缺的天补到 [want] 天。只追加彩云没有的日期，前面保持原源；
 * 补数据失败就原样返回。
 *
 * 中国天气没有阵风数据，逐小时阵风又只覆盖前面几天，所以后几天的阵风
 * （以及中国天气个别天缺失的天气/温度/风向/风力）用 Open-Meteo 逐日数据
 * 补齐，全部字段一次查完，不估算编造。
 */
object DailyGapFiller {
    private const val TAG = "DailyGapFiller"
    private const val UA =
        "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36"
    private const val XIAOMI_APP_KEY = "weather20151024"
    private const val XIAOMI_SIGN = "zUFJoAR2ZVrDy1vF3D07"

    /** 最近一次补数据的结果，显示在多日预报卡片上便于排查（null = 成功或无需补） */
    @Volatile var lastError: String? = null

    private data class Day(
        val date: LocalDate, val max: Double?, val min: Double?,
        val code: String?, val windDir: String?, val windPower: String?
    )

    private fun getText(c: okhttp3.OkHttpClient, url: String): String {
        val req = okhttp3.Request.Builder().url(url)
            .header("User-Agent", UA)
            .header("Referer", "https://www.weather.com.cn/")
            .build()
        return c.newCall(req).execute().use { r ->
            val b = r.body?.string().orEmpty()
            if (!r.isSuccessful) throw RuntimeException("HTTP ${r.code} $url")
            b
        }
    }

    /** 坐标 → 区/县名 + 市名（小米 geo 反查，与 DomesticWeather 同一公开接口） */
    private fun cityNames(c: okhttp3.OkHttpClient, lon: Double, lat: Double): List<String> {
        val url = String.format(
            Locale.US,
            "https://weatherapi.market.xiaomi.com/wtr-v3/location/city/geo?latitude=%.4f&longitude=%.4f&locale=zh_CN&appKey=%s&sign=%s",
            lat, lon, XIAOMI_APP_KEY, XIAOMI_SIGN
        )
        val arr = org.json.JSONArray(getText(c, url))
        val first = (0 until arr.length()).mapNotNull { arr.optJSONObject(it) }
            .firstOrNull { it.optInt("status", -1) == 0 }
            ?: throw RuntimeException("反查城市失败")
        val parts = first.optString("affiliation").split(",").map { it.trim() }
            .filter { it.isNotBlank() && it != "中国" }
        return listOfNotNull(first.optString("name").takeIf { it.isNotBlank() }, parts.getOrNull(0))
            .distinct()
    }

    /** 城市名 → 中国天气站号（toy1 搜索，取 9 位站号、名称最匹配的一条） */
    private fun stationId(c: okhttp3.OkHttpClient, names: List<String>): String {
        for (name in names) {
            val q = URLEncoder.encode(name.removeSuffix("市").removeSuffix("区").removeSuffix("县"), "UTF-8")
            val body = getText(c, "https://toy1.weather.com.cn/search?cityname=$q")
            val refs = Regex(""""ref":"([^"]+)"""").findAll(body).map { it.groupValues[1] }.toList()
            val parsed = refs.map { it.split("~") }
                .filter { it.size >= 3 && it[0].length == 9 && it[0].all(Char::isDigit) }
            val hit = parsed.firstOrNull { it[2] == name.removeSuffix("市") }
                ?: parsed.firstOrNull()
            if (hit != null) return hit[0]
        }
        throw RuntimeException("中国天气无此城市 $names")
    }

    private fun stripTags(s: String) = s.replace(Regex("<[^>]+>"), " ")
        .replace("&lt;", "<").replace("&gt;", ">").replace("&nbsp;", " ")
        .replace(Regex("\\s+"), " ").trim()

    /** 解析 7 天页（weather/）或 8-15 天页（weather15d/）的逐日 li，日期按起始日顺序推 */
    private fun parseDays(html: String, start: LocalDate): List<Day> {
        val ul = Regex("""<ul class="t clearfix">(.*?)</ul>""", RegexOption.DOT_MATCHES_ALL)
            .find(html)?.groupValues?.get(1) ?: return emptyList()
        val lis = Regex("""<li[^>]*>(.*?)</li>""", RegexOption.DOT_MATCHES_ALL)
            .findAll(ul).map { it.groupValues[1] }.toList()
        return lis.mapIndexedNotNull { i, li ->
            val tem = Regex("""class="tem"[^>]*>(.*?)(?:</p>|</span>\s*<span class="wind")""", RegexOption.DOT_MATCHES_ALL)
                .find(li)?.groupValues?.get(1) ?: return@mapIndexedNotNull null
            val nums = Regex("""-?\d+(?:\.\d+)?""").findAll(stripTags(tem))
                .map { it.value.toDouble() }.toList()
            if (nums.isEmpty()) return@mapIndexedNotNull null
            val max = if (nums.size >= 2) nums[0] else null
            val min = if (nums.size >= 2) nums[1] else nums[0]
            val code = Regex("""png(?:30|40) d(\d+)""").find(li)?.groupValues?.get(1)
                ?: Regex("""png(?:30|40) n(\d+)""").find(li)?.groupValues?.get(1)
            val windDir = Regex("""<span title="([^"]*风)"""").find(li)?.groupValues?.get(1)
                ?: Regex("""class="wind">([^<]+)</span>""").find(li)?.groupValues?.get(1)?.trim()
                    ?.substringBefore("转")
            // 风力原文带裸 "<"（如 <i><3级</i>、<span class="wind1"><3级</span>），
            // 不能用 [^<]+ 匹配，否则 <3级 / 3-4级转<3级 全部取不到
            val windPower = Regex("""class="wind1">(.*?)</span>""", RegexOption.DOT_MATCHES_ALL)
                .find(li)?.groupValues?.get(1)
                ?: Regex("""class="win">.*?<i>(.*?)</i>""", RegexOption.DOT_MATCHES_ALL)
                    .find(li)?.groupValues?.get(1)
            Day(start.plusDays(i.toLong()), max, min, code, windDir,
                windPower?.replace("&lt;", "<")?.trim())
        }
    }

    private fun fetch(client: okhttp3.OkHttpClient, lon: Double, lat: Double): List<Day> {
        val c = client.newBuilder().connectTimeout(10, java.util.concurrent.TimeUnit.SECONDS)
            .readTimeout(15, java.util.concurrent.TimeUnit.SECONDS).build()
        val id = stationId(c, cityNames(c, lon, lat))
        val today = LocalDate.now(ZoneOffset.ofHours(8))
        val week = parseDays(getText(c, "https://www.weather.com.cn/weather/$id.shtml"), today)
        val later = try {
            parseDays(getText(c, "https://www.weather.com.cn/weather15d/$id.shtml"), today.plusDays(7))
        } catch (e: Throwable) {
            FileLogger.w(TAG, "中国天气15天页失败: ${e.message}"); emptyList()
        }
        val days = (week + later).distinctBy { it.date }.sortedBy { it.date }
        if (days.isEmpty()) throw RuntimeException("中国天气解析为空")
        return days
    }

    /** Open-Meteo 逐日一天：阵风来源 + 中国天气缺字段时的兜底 */
    private data class OmDay(
        val code: Int?, val max: Double?, val min: Double?,
        val windMax: Double?, val gust: Double?, val dir: Double?
    )

    private fun fetchOpenMeteoDaily(c: okhttp3.OkHttpClient, url: String): Map<String, OmDay> {
        val daily = org.json.JSONObject(getText(c, url)).optJSONObject("daily")
            ?: throw RuntimeException("Open-Meteo 无逐日数据")
        fun arr(k: String) = daily.optJSONArray(k)
        fun num(k: String, i: Int): Double? =
            arr(k)?.takeIf { !it.isNull(i) }?.optDouble(i)
        val times = arr("time") ?: return emptyMap()
        return (0 until times.length()).mapNotNull { i ->
            val date = times.optString(i).takeIf { it.length >= 10 } ?: return@mapNotNull null
            date to OmDay(
                code = num("weather_code", i)?.toInt(),
                max = num("temperature_2m_max", i), min = num("temperature_2m_min", i),
                windMax = num("wind_speed_10m_max", i), gust = num("wind_gusts_10m_max", i),
                dir = num("wind_direction_10m_dominant", i)
            )
        }.toMap()
    }

    /**
     * Open-Meteo 逐日阵风双路竞速：自有域名代理（om.win10.ccwu.cc，国内可达）
     * 与 api.open-meteo.com 直连并行，谁先成功用谁。3.6.4 只直连且串行在
     * 中国天气之后，手机网络慢时整次刷新超 12 秒被取消、旧缓存不更新，
     * 后几天阵风第二行一直空。整体上限 9 秒，失败返回空不拖垮主刷新。
     */
    private suspend fun openMeteoDaily(
        client: okhttp3.OkHttpClient, lon: Double, lat: Double
    ): Map<String, OmDay> {
        val urls = listOf(
            String.format(Locale.US, "https://om.win10.ccwu.cc/?lat=%.4f&lon=%.4f", lat, lon),
            String.format(
                Locale.US,
                "https://api.open-meteo.com/v1/forecast?latitude=%.4f&longitude=%.4f" +
                    "&timezone=Asia%%2FShanghai&forecast_days=16&wind_speed_unit=kmh" +
                    "&daily=weather_code,temperature_2m_max,temperature_2m_min," +
                    "wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant",
                lat, lon
            )
        )
        return try {
            kotlinx.coroutines.withTimeoutOrNull(9_000) {
                kotlinx.coroutines.supervisorScope {
                    val jobs = urls.map { url ->
                        async(kotlinx.coroutines.Dispatchers.IO) {
                            runCatching {
                                val c = client.newBuilder()
                                    .connectTimeout(5, java.util.concurrent.TimeUnit.SECONDS)
                                    .readTimeout(8, java.util.concurrent.TimeUnit.SECONDS).build()
                                fetchOpenMeteoDaily(c, url)
                            }.onFailure {
                                FileLogger.w(TAG, "Open-Meteo 逐日阵风失败 $url: ${it.message}")
                            }.getOrDefault(emptyMap())
                        }
                    }
                    var result: Map<String, OmDay> = emptyMap()
                    val pending = jobs.toMutableList()
                    while (pending.isNotEmpty() && result.isEmpty()) {
                        val done = select {
                            pending.forEach { j -> j.onAwait { j to it } }
                        }
                        pending.remove(done.first)
                        result = done.second
                    }
                    pending.forEach { it.cancel() }
                    result
                }
            } ?: emptyMap()
        } catch (e: kotlinx.coroutines.CancellationException) { throw e }
        catch (e: Throwable) {
            FileLogger.w(TAG, "Open-Meteo 逐日阵风失败: ${e.message}"); emptyMap()
        }
    }

    /** 给逐日风力补阵风（已有阵风或逐小时阵风覆盖的日期不动显示优先级） */
    private fun applyGust(d: DailyForecast, om: Map<String, OmDay>): DailyForecast {
        if (om.isEmpty()) return d
        fun mapWinds(list: List<DailyWind>?) = list?.map { w ->
            if (w.gust != null) w else w.copy(gust = w.date?.take(10)?.let { om[it]?.gust })
        }
        return d.copy(
            wind = mapWinds(d.wind),
            wind_08h_20h = mapWinds(d.wind_08h_20h),
            wind_20h_32h = mapWinds(d.wind_20h_32h)
        )
    }

    /**
     * 其他数据源（小米/中央气象台/腾讯/和风）逐日也没有阵风，
     * 逐小时阵风覆盖不到的日期统一用 Open-Meteo 逐日阵风补。
     */
    suspend fun enrichGust(
        resp: WeatherResponse, client: okhttp3.OkHttpClient, lon: Double, lat: Double
    ): WeatherResponse {
        val result = resp.result ?: return resp
        val d = result.daily ?: return resp
        val winds = d.wind.orEmpty()
        if (winds.isEmpty() || winds.all { it.gust != null }) return resp
        val hourlyGustDates = result.hourly?.gust.orEmpty()
            .filter { it.value != null }.mapNotNull { it.datetime?.take(10) }.toSet()
        if (winds.all { it.gust != null || it.date?.take(10) in hourlyGustDates }) return resp
        val om = openMeteoDaily(client, lon, lat)
        if (om.isEmpty()) return resp
        return resp.copy(result = result.copy(daily = applyGust(d, om)))
    }

    suspend fun fill(resp: WeatherResponse, client: okhttp3.OkHttpClient, lon: Double, lat: Double, want: Int): WeatherResponse =
        kotlinx.coroutines.coroutineScope { fillInner(resp, client, lon, lat, want) }

    private suspend fun kotlinx.coroutines.CoroutineScope.fillInner(resp: WeatherResponse, client: okhttp3.OkHttpClient, lon: Double, lat: Double, want: Int): WeatherResponse {
        val result = resp.result ?: return resp
        val d = result.daily ?: return resp
        val have = d.temperature.orEmpty()
        // 天数够也要补阵风（自填 Token 逐日 16 天但逐小时阵风只覆盖前面几天）
        if (have.size >= want.coerceAtMost(15)) {
            lastError = null
            return enrichGust(resp, client, lon, lat)
        }
        // 阵风与中国天气并行拉，不串行叠加耗时
        val omDeferred = async { openMeteoDaily(client, lon, lat) }
        var err: String? = null
        var fetched: List<Day>? = null
        for (attempt in 1..2) {
            fetched = try {
                kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) { fetch(client, lon, lat) }
            } catch (e: kotlinx.coroutines.CancellationException) { throw e }
            catch (e: Throwable) { err = "${e.javaClass.simpleName}: ${e.message}"; FileLogger.w(TAG, "中国天气失败($attempt): $err"); null }
            if (fetched != null) break
        }
        if (fetched == null) {
            lastError = "后续天数获取失败（$err）"
            omDeferred.cancel()
            return enrichGust(resp, client, lon, lat)
        }
        lastError = null
        val haveDates = have.mapNotNull { it.date?.take(10) }.toSet()
        val lastHave = haveDates.maxOrNull() ?: ""
        val tz = offsetStr(resp.tzshift ?: 28800)
        val add = fetched.filter { it.date.toString() > lastHave && it.date.toString() !in haveDates }
            .take((want - have.size).coerceAtLeast(0))
        if (add.isEmpty()) {
            lastError = "后续天数获取失败（中国天气 ${fetched.size} 天，彩云已有至 $lastHave，无可补日期）"
            omDeferred.cancel()
            return enrichGust(resp, client, lon, lat)
        }
        FileLogger.i(TAG, "彩云 ${have.size} 天，中国天气补 ${add.size} 天")

        // 阵风 + 缺字段兜底（Open-Meteo 逐日，失败不影响中国天气补天）
        val om = omDeferred.await()

        fun date(day: Day) = day.date.toString() + "T00:00" + tz
        val temps = add.map { day ->
            val o = om[day.date.toString()]
            val mx = day.max ?: o?.max
            val mn = day.min ?: o?.min
            DailyTemperature(date(day), mx, mn, avgOf(mx, mn))
        }
        val winds = add.map { day ->
            val o = om[day.date.toString()]
            val dir = windDirDegree(day.windDir) ?: o?.dir
            val speed = windPowerSpeed(day.windPower) ?: o?.windMax
            DailyWind(date(day), Wind(speed, dir), null, Wind(speed, dir), gust = o?.gust)
        }
        val skycons = add.map { day ->
            DailySkycon(
                date(day),
                if (day.code != null) chinaSkycon(day.code)
                else wmoToSkycon(om[day.date.toString()]?.code)
            )
        }
        val precs = add.map { DailyPrecipitation(date(it), null, null, null, null) }
        val astro = add.map { DailyAstro(date(it), null, null) }
        val hum = add.map { DailyValue(date(it), null, null, null) }

        fun <T> plus(a: List<T>?, b: List<T>) = if (a == null) null else a + b
        // wind/skycon 原源为 null 时也不能丢补的天（否则后几天没风没天气图标）
        val newDaily = applyGust(d.copy(
            temperature = have + temps,
            temperature_08h_20h = plus(d.temperature_08h_20h, temps),
            temperature_20h_32h = plus(d.temperature_20h_32h, temps),
            wind = d.wind.orEmpty() + winds,
            wind_08h_20h = plus(d.wind_08h_20h, winds),
            wind_20h_32h = plus(d.wind_20h_32h, winds),
            skycon = d.skycon.orEmpty() + skycons,
            skycon_08h_20h = plus(d.skycon_08h_20h, skycons),
            skycon_20h_32h = plus(d.skycon_20h_32h, skycons),
            precipitation = plus(d.precipitation, precs),
            astro = plus(d.astro, astro),
            humidity = plus(d.humidity, hum)
        ), om)
        return resp.copy(result = result.copy(daily = newDaily))
    }

    private fun avgOf(a: Double?, b: Double?) = if (a != null && b != null) (a + b) / 2 else a ?: b

    private fun offsetStr(sec: Int): String {
        val s = if (sec < 0) "-" else "+"; val m = kotlin.math.abs(sec) / 60
        return String.format(Locale.US, "%s%02d:%02d", s, m / 60, m % 60)
    }

    private fun windDirDegree(text: String?): Double? {
        val t = text?.trim()?.removeSuffix("风") ?: return null
        return when (t) {
            "北" -> 0.0; "东北" -> 45.0; "东" -> 90.0; "东南" -> 135.0
            "南" -> 180.0; "西南" -> 225.0; "西" -> 270.0; "西北" -> 315.0
            else -> null
        }
    }

    /**
     * 蒲福风级文本 → km/h 代表值（落在 WindText.level 对应档位内）。
     * "<3级" 是小于 3 级，按 2 级；"3-4级" 取上限 4 级；带"转"取白天一段。
     */
    private fun windPowerSpeed(text: String?): Double? {
        val t = text?.trim()?.substringBefore("转")?.trim() ?: return null
        if (t.isEmpty()) return null
        if (t.contains("微风")) return 8.0
        val nums = Regex("""\d+""").findAll(t).mapNotNull { it.value.toIntOrNull() }.toList()
        if (nums.isEmpty()) return null
        val level = if (t.startsWith("<")) (nums[0] - 1).coerceAtLeast(0) else nums.max()
        // 各风级 km/h 代表值，与 WindText.level 阈值对齐
        val speeds = doubleArrayOf(0.0, 3.0, 8.0, 15.0, 24.0, 33.0, 44.0, 55.0, 68.0, 82.0, 96.0, 110.0, 125.0)
        return speeds[level.coerceIn(0, speeds.lastIndex)]
    }

    /** 中国天气图标码（国标天气现象码）→ 彩云 skycon */
    fun chinaSkycon(code: String?): String {
        val n = code?.filter { it.isDigit() }?.trimStart('0')?.ifEmpty { "0" } ?: return "CLOUDY"
        return when (n) {
            "0" -> "CLEAR_DAY"
            "1" -> "PARTLY_CLOUDY_DAY"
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
            "55", "56" -> "HEAVY_HAZE"
            else -> "CLOUDY"
        }
    }

    /** WMO 天气代码 → 彩云 skycon（Open-Meteo 源仍在用） */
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

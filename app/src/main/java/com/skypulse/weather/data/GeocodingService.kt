package com.skypulse.weather.data

import android.util.Log
import com.squareup.moshi.JsonClass
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.withContext
import retrofit2.http.GET
import retrofit2.http.Query
import javax.inject.Inject
import kotlin.math.abs
import kotlinx.coroutines.delay
import okhttp3.HttpUrl
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONArray
import java.util.concurrent.TimeUnit

data class CityEntry(
    val name: String,
    val province: String,
    val lat: Double,
    val lon: Double
)

@JsonClass(generateAdapter = true)
data class OpenMeteoCityResult(
    val name: String? = null,
    val latitude: Double? = null,
    val longitude: Double? = null,
    val admin1: String? = null,
    val admin2: String? = null,
    val country: String? = null,
    val population: Long? = null
)

@JsonClass(generateAdapter = true)
data class OpenMeteoGeocodingResponse(
    val results: List<OpenMeteoCityResult>? = null
)

interface OpenMeteoGeocodingApi {
    @GET("v1/search")
    suspend fun search(
        @Query("name") name: String,
        @Query("count") count: Int = 20,
        @Query("language") language: String = "zh",
        @Query("format") format: String = "json"
    ): OpenMeteoGeocodingResponse
}

/**
 * City search.
 * 1) Nominatim (OpenStreetMap, free, no key): finds 县/区/县级市 that Open-Meteo lacks
 *    (e.g. 洛宁县、长安区、海淀区 return nothing on Open-Meteo).
 * 2) Open-Meteo geocoding as a supplement / fallback.
 * Admin areas (市/区/县) rank first, then towns, then villages.
 */
class GeocodingService @Inject constructor(
    private val api: OpenMeteoGeocodingApi,
    private val okHttpClient: OkHttpClient
) {

    private data class Hit(val entry: CityEntry, val rank: Int, val pop: Long)

    private val adminTypes = setOf("city", "county", "district", "municipality", "state_district", "borough")
    private val townTypes = setOf("town", "suburb", "city_district", "quarter")

    private fun nominatim(q: String): List<Hit> {
        val url = HttpUrl.Builder().scheme("https").host("nominatim.openstreetmap.org")
            .addPathSegment("search")
            .addQueryParameter("q", q)
            .addQueryParameter("format", "jsonv2")
            .addQueryParameter("countrycodes", "cn")
            .addQueryParameter("accept-language", "zh-CN")
            .addQueryParameter("addressdetails", "1")
            .addQueryParameter("layer", "address")
            .addQueryParameter("limit", "10")
            .build()
        val client = okHttpClient.newBuilder()
            .connectTimeout(5, TimeUnit.SECONDS).readTimeout(6, TimeUnit.SECONDS).build()
        val req = Request.Builder().url(url)
            .header("User-Agent", "SkyPulseWeather/1.0 (com.skypulse.weather)")
            .build()
        client.newCall(req).execute().use { resp ->
            if (!resp.isSuccessful) return emptyList()
            val arr = JSONArray(resp.body?.string() ?: return emptyList())
            val out = ArrayList<Hit>()
            for (i in 0 until arr.length()) {
                val o = arr.getJSONObject(i)
                val name = o.optString("name")
                if (name.isBlank()) continue
                val lat = o.optString("lat").toDoubleOrNull() ?: continue
                val lon = o.optString("lon").toDoubleOrNull() ?: continue
                val type = o.optString("addresstype")
                val rank = when (type) {
                    in adminTypes -> 0
                    in townTypes -> 2
                    "village", "hamlet", "neighbourhood" -> 4
                    else -> continue
                }
                val addr = o.optJSONObject("address")
                fun a(k: String) = addr?.optString(k)?.takeIf { it.isNotBlank() }
                val parent = listOfNotNull(a("state"), a("city"), a("county"))
                    .filter { it != name }.distinct().joinToString(" · ")
                out += Hit(CityEntry(name, parent.ifBlank { "中国" }, lat, lon), rank, 0L)
            }
            return out
        }
    }

    suspend fun search(query: String): List<CityEntry> {
        val q = query.trim()
        if (q.isBlank()) return emptyList()
        val cjk = q.none { it.code < 128 }
        val hasSuffix = q.endsWith("市") || q.endsWith("区") || q.endsWith("县") || q.endsWith("旗") || q.endsWith("镇")

        return withContext(Dispatchers.IO) {
            try {
                coroutineScope {
                    val nomi = async {
                        runCatching {
                            var hits = nominatim(q)
                            // 「昌平」「洛宁」这类不带后缀的县区名：补搜 区/县
                            if (cjk && !hasSuffix && hits.none { it.rank == 0 }) {
                                for (suf in listOf("区", "县")) {
                                    delay(1000) // Nominatim 限速 1 次/秒
                                    hits = hits + nominatim(q + suf)
                                    if (hits.any { it.rank == 0 }) break
                                }
                            }
                            hits
                        }.getOrElse { Log.w("GeocodingService", "nominatim failed", it); emptyList() }
                    }
                    val plain = async { runCatching { api.search(q).results.orEmpty() }.getOrDefault(emptyList()) }
                    val suffixed = async {
                        if (q.endsWith("市") || !cjk) emptyList()
                        else runCatching { api.search(q + "市").results.orEmpty() }.getOrDefault(emptyList())
                    }
                    val om = (plain.await() + suffixed.await()).mapNotNull { item ->
                        val name = item.name ?: return@mapNotNull null
                        val lat = item.latitude ?: return@mapNotNull null
                        val lon = item.longitude ?: return@mapNotNull null
                        val pop = item.population ?: 0L
                        Hit(
                            CityEntry(
                                name = name.removeSuffix("市").ifBlank { name },
                                province = listOfNotNull(item.admin1, item.admin2).distinct().joinToString(" · "),
                                lat = lat, lon = lon
                            ),
                            if (pop >= 100_000) 1 else 3, pop
                        )
                    }
                    val all = (nomi.await() + om)
                        .sortedWith(compareBy<Hit> { it.rank }.thenByDescending { it.pop })
                    val kept = ArrayList<Hit>()
                    for (h in all) {
                        val dup = kept.any {
                            abs(it.entry.lat - h.entry.lat) < 0.15 && abs(it.entry.lon - h.entry.lon) < 0.15 &&
                                (it.entry.name.startsWith(h.entry.name.take(2)) || h.entry.name.startsWith(it.entry.name.take(2)))
                        }
                        if (!dup) kept += h
                    }
                    val entries = kept.take(15).map { it.entry }
                    Log.d("GeocodingService", "search '$q' -> ${entries.size} results")
                    entries
                }
            } catch (e: Exception) {
                Log.e("GeocodingService", "search failed", e)
                emptyList()
            }
        }
    }
}

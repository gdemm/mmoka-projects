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
import kotlin.math.round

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
 * City search via Open-Meteo geocoding (free, no API key).
 * The previous Xiaomi endpoint needed appKey/sign that CI never injected,
 * so search always returned empty and no city could be added.
 * Querying both "洛阳" and "洛阳市" then sorting by population puts the
 * real prefecture city first (Open-Meteo ranks small same-name towns higher).
 */
class GeocodingService @Inject constructor(
    private val api: OpenMeteoGeocodingApi
) {

    suspend fun search(query: String): List<CityEntry> {
        val q = query.trim()
        if (q.isBlank()) return emptyList()

        return withContext(Dispatchers.IO) {
            try {
                val merged = coroutineScope {
                    val plain = async { runCatching { api.search(q).results.orEmpty() }.getOrDefault(emptyList()) }
                    val suffixed = async {
                        if (q.endsWith("市") || q.any { it.code < 128 }) emptyList()
                        else runCatching { api.search(q + "市").results.orEmpty() }.getOrDefault(emptyList())
                    }
                    plain.await() + suffixed.await()
                }
                val entries = merged
                    .mapNotNull { item ->
                        val name = item.name ?: return@mapNotNull null
                        val lat = item.latitude ?: return@mapNotNull null
                        val lon = item.longitude ?: return@mapNotNull null
                        Triple(
                            CityEntry(
                                name = name.removeSuffix("市").ifBlank { name },
                                province = listOfNotNull(item.admin1, item.admin2)
                                    .distinct().joinToString(" · "),
                                lat = lat,
                                lon = lon
                            ),
                            item.population ?: 0L,
                            Pair(round(lat * 1000), round(lon * 1000))
                        )
                    }
                    .distinctBy { it.third }
                    .sortedByDescending { it.second }
                    .take(15)
                    .map { it.first }
                Log.d("GeocodingService", "Open-Meteo returned ${entries.size} results for '$q'")
                entries
            } catch (e: Exception) {
                Log.e("GeocodingService", "search failed", e)
                emptyList()
            }
        }
    }
}

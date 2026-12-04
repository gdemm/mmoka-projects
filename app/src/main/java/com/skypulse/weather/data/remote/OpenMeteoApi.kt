package com.skypulse.weather.data.remote

import com.squareup.moshi.JsonClass
import retrofit2.http.GET
import retrofit2.http.Query

/**
 * Open-Meteo 免费预报（无需密钥，最长 16 天）。
 * 彩云免费 Token 套餐只给 3 天逐日预报，用它补齐后面的天数。
 */
interface OpenMeteoApi {
    @GET("v1/forecast")
    suspend fun daily(
        @Query("latitude") latitude: Double,
        @Query("longitude") longitude: Double,
        @Query("timezone") timezone: String = "auto",
        @Query("forecast_days") days: Int = 16,
        @Query("wind_speed_unit") windUnit: String = "kmh",
        @Query("daily") fields: String = "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,wind_speed_10m_mean,wind_gusts_10m_max,wind_direction_10m_dominant,sunrise,sunset,uv_index_max,relative_humidity_2m_mean"
    ): OpenMeteoResponse
}

@JsonClass(generateAdapter = true)
data class OpenMeteoResponse(
    val utc_offset_seconds: Int? = null,
    val daily: OpenMeteoDaily? = null
)

@JsonClass(generateAdapter = true)
data class OpenMeteoDaily(
    val time: List<String>? = null,
    val weather_code: List<Int?>? = null,
    val temperature_2m_max: List<Double?>? = null,
    val temperature_2m_min: List<Double?>? = null,
    val precipitation_sum: List<Double?>? = null,
    val precipitation_probability_max: List<Double?>? = null,
    val wind_speed_10m_max: List<Double?>? = null,
    val wind_speed_10m_mean: List<Double?>? = null,
    val wind_gusts_10m_max: List<Double?>? = null,
    val wind_direction_10m_dominant: List<Double?>? = null,
    val sunrise: List<String?>? = null,
    val sunset: List<String?>? = null,
    val uv_index_max: List<Double?>? = null,
    val relative_humidity_2m_mean: List<Double?>? = null
)

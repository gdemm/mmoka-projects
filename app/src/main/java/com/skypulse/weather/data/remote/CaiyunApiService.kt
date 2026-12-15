package com.skypulse.weather.data.remote

import com.skypulse.weather.BuildConfig
import com.skypulse.weather.data.SettingsRepository
import com.skypulse.weather.model.WeatherResponse
import javax.inject.Inject
import javax.inject.Singleton

/**
 * 彩云天气 API 实现。
 *
 * 封装 CaiyunApi（Retrofit 接口），处理 token 注入和版本号。
 * 未来切换 API 提供商时，只需新建一个 WeatherApiService 实现类。
 */
@Singleton
class CaiyunApiService @Inject constructor(
    private val caiyunApi: CaiyunApi,
    private val okHttpClient: okhttp3.OkHttpClient,
    private val settingsRepository: SettingsRepository
) : WeatherApiService {

    companion object {
        private const val APP_VERSION = "7.59.0"
    }

    override suspend fun getWeather(
        longitude: Double,
        latitude: Double,
        span: Int,
        alert: Boolean,
        dailyStart: Int?,
        hourlySteps: Int,
        lang: String
    ): WeatherResponse {
        val userToken = settingsRepository.caiyunToken()
        // 用户自填的开发者 Token 小时数据有条数上限，带 dailystart=-1 时小时数据会从昨天 0 点算起，
        // 过滤掉过去的小时后只剩当天几小时。所以用户 Token 不请求昨天，并显式要 16 天。
        val usingUserToken = userToken.isNotBlank()
        val resp = try {
            caiyunApi.getWeather(
            token = userToken.ifBlank { BuildConfig.CAIYUN_TOKEN },
            longitude = longitude,
            latitude = latitude,
            span = span,
            alert = alert,
            dailyStart = if (usingUserToken) null else dailyStart,
            dailySteps = if (usingUserToken) span else null,
            hourlySteps = hourlySteps,
            lang = lang,
                version = APP_VERSION
            )
        } catch (e: kotlinx.coroutines.CancellationException) { throw e }
        catch (e: Exception) {
            // 内置兜底 Token 失效等：彩云拿不到就全量切 Open-Meteo（免密钥），新加城市也能出天气
            com.skypulse.weather.util.FileLogger.w("CaiyunApiService", "彩云失败，切 Open-Meteo: ${e.message}")
            return OpenMeteoWeather.fetch(okHttpClient, longitude, latitude)
        }
        if (resp.status != "ok" || resp.result?.realtime == null) {
            return OpenMeteoWeather.fetch(okHttpClient, longitude, latitude)
        }
        // 免费 Token 逐日只有 3 天，缺的天用 Open-Meteo 补齐
        return DailyGapFiller.fill(resp, okHttpClient, longitude, latitude, if (span >= 16) 15 else span)
    }
}

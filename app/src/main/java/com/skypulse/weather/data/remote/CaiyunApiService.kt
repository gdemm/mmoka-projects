package com.skypulse.weather.data.remote

import com.skypulse.weather.BuildConfig
import com.skypulse.weather.data.SettingsRepository
import com.skypulse.weather.data.WeatherDataSource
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
        val source = settingsRepository.weatherDataSource()
        if (source == WeatherDataSource.OPEN_METEO) {
            return OpenMeteoWeather.fetch(okHttpClient, longitude, latitude)
        }
        if (source == WeatherDataSource.XIAOMI) {
            return DailyGapFiller.enrichGust(
                DomesticWeather.fetchXiaomi(okHttpClient, longitude, latitude),
                okHttpClient, longitude, latitude)
        }
        if (source == WeatherDataSource.NMC) {
            return DailyGapFiller.enrichGust(
                DomesticWeather.fetchNmc(okHttpClient, longitude, latitude),
                okHttpClient, longitude, latitude)
        }
        if (source == WeatherDataSource.TENCENT) {
            return DailyGapFiller.enrichGust(
                DomesticWeather.fetchTencent(okHttpClient, longitude, latitude),
                okHttpClient, longitude, latitude)
        }
        if (source == WeatherDataSource.QWEATHER) {
            return DailyGapFiller.enrichGust(
                QWeatherWeather.fetch(
                    okHttpClient, longitude, latitude,
                    settingsRepository.qweatherApiKey(), settingsRepository.qweatherApiHost()
                ), okHttpClient, longitude, latitude)
        }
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
            // 彩云模式不兜底，直接报错（提示填 Token）；自动模式切 Open-Meteo（免密钥）
            if (source == WeatherDataSource.CAIYUN) throw e
            com.skypulse.weather.util.FileLogger.w("CaiyunApiService", "彩云失败，切 Open-Meteo: ${e.message}")
            return OpenMeteoWeather.fetch(okHttpClient, longitude, latitude)
        }
        if (resp.status != "ok" || resp.result?.realtime == null) {
            if (source == WeatherDataSource.CAIYUN) return resp
            return OpenMeteoWeather.fetch(okHttpClient, longitude, latitude)
        }
        // 免费 Token 逐日只有 3 天，后面缺的天用中国天气补齐（CAIYUN 旧偏好也补）
        return DailyGapFiller.fill(resp, okHttpClient, longitude, latitude, if (span >= 16) 15 else span)
    }
}

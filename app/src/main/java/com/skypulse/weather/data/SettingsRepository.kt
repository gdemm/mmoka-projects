package com.skypulse.weather.data

import android.content.Context
import android.content.SharedPreferences
import com.skypulse.weather.notification.WeatherNotificationScheduler
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import javax.inject.Inject
import javax.inject.Singleton

enum class ThemeMode { LIGHT, DARK, SYSTEM }

/** 天气数据源：自动=彩云优先、失败切 Open-Meteo；彩云=只用彩云；Open-Meteo=只用 Open-Meteo（免密钥） */
enum class WeatherDataSource { AUTO, CAIYUN, OPEN_METEO, QWEATHER, XIAOMI, NMC, TENCENT }

data class WeatherSettings(
    val rainAlert: Boolean = true,
    val warningAlert: Boolean = true,
    val tempChangeAlert: Boolean = false,
    val windAlert: Boolean = false,
    val typhoonAlert: Boolean = true,
    val showHourlyAqi: Boolean = true,
    val showHourlyUv: Boolean = true,
    val showCardDetail: Boolean = true,
    val showClothingIndex: Boolean = true,
    val showCardPressure: Boolean = true,
    val showCardVisibility: Boolean = true,
    val showCardSunriseSunset: Boolean = true,
    val showCardMinutely: Boolean = true,
    val showCardTyphoon: Boolean = true,
    val capsuleEnabled: Boolean = true,
    val windCapsuleEnabled: Boolean = true,
    val windCapsuleMinLevel: Int = 6,
    val themeMode: ThemeMode = ThemeMode.SYSTEM,
    val weatherDataSource: WeatherDataSource = WeatherDataSource.AUTO,
    val preciseLocationEnabled: Boolean = true,
    val developerModeEnabled: Boolean = false,
    val debugWeatherPreset: DebugWeatherPreset? = null
)

@Singleton
class SettingsRepository @Inject constructor(
    @ApplicationContext context: Context
) {
    private val prefs = context.getSharedPreferences(
        WeatherNotificationScheduler.PREFS_NAME,
        Context.MODE_PRIVATE
    )

    private val _settings = MutableStateFlow(readSettings())
    val settings: StateFlow<WeatherSettings> = _settings.asStateFlow()

    private val listener = SharedPreferences.OnSharedPreferenceChangeListener { _, _ ->
        _settings.value = readSettings()
    }

    init {
        // 旧版独立「彩云」入口已删，存量 CAIYUN 偏好迁移到 AUTO 并失效旧缓存
        if (prefs.getString(KEY_WEATHER_DATA_SOURCE, null) == WeatherDataSource.CAIYUN.name) {
            prefs.edit()
                .putString(KEY_WEATHER_DATA_SOURCE, WeatherDataSource.AUTO.name)
                .putLong(KEY_WEATHER_DATA_SOURCE_CHANGED_AT, System.currentTimeMillis())
                .apply()
            _settings.value = readSettings()
        }
        prefs.registerOnSharedPreferenceChangeListener(listener)
    }

    fun setRainAlert(enabled: Boolean) = updateBoolean(KEY_RAIN_ALERT, enabled)
    fun setWarningAlert(enabled: Boolean) = updateBoolean(KEY_WARNING_ALERT, enabled)
    fun setTempChangeAlert(enabled: Boolean) = updateBoolean(KEY_TEMP_CHANGE_ALERT, enabled)
    fun setWindAlert(enabled: Boolean) = updateBoolean(KEY_WIND_ALERT, enabled)
    fun setTyphoonAlert(enabled: Boolean) = updateBoolean(KEY_TYPHOON_ALERT, enabled)
    fun setShowHourlyAqi(enabled: Boolean) = updateBoolean(KEY_SHOW_HOURLY_AQI, enabled)
    fun setShowHourlyUv(enabled: Boolean) = updateBoolean(KEY_SHOW_HOURLY_UV, enabled)
    fun setShowCardDetail(enabled: Boolean) = updateBoolean(KEY_SHOW_CARD_DETAIL, enabled)
    fun setShowClothingIndex(enabled: Boolean) = updateBoolean(KEY_SHOW_CLOTHING_INDEX, enabled)
    fun setShowCardPressure(enabled: Boolean) = updateBoolean(KEY_SHOW_CARD_PRESSURE, enabled)
    fun setShowCardVisibility(enabled: Boolean) = updateBoolean(KEY_SHOW_CARD_VISIBILITY, enabled)
    fun setShowCardSunriseSunset(enabled: Boolean) = updateBoolean(KEY_SHOW_CARD_SUNRISE_SUNSET, enabled)
    fun setShowCardMinutely(enabled: Boolean) = updateBoolean(KEY_SHOW_CARD_MINUTELY, enabled)
    fun setShowCardTyphoon(enabled: Boolean) = updateBoolean(KEY_SHOW_CARD_TYPHOON, enabled)
    fun setCapsuleEnabled(enabled: Boolean) = updateBoolean(KEY_CAPSULE_ENABLED, enabled)
    fun setWindCapsuleEnabled(enabled: Boolean) = updateBoolean(KEY_WIND_CAPSULE_ENABLED, enabled)
    fun setWindCapsuleMinLevel(level: Int) {
        prefs.edit().putInt(KEY_WIND_CAPSULE_MIN_LEVEL, level.coerceIn(4, 8)).apply()
        _settings.value = readSettings()
    }
    fun setThemeMode(mode: ThemeMode) {
        prefs.edit().putString(KEY_THEME_MODE, mode.name).apply()
        _settings.value = readSettings()
    }

    fun setWeatherDataSource(source: WeatherDataSource) {
        // 即使重选当前源也打时间戳：旧版本切源留下的旧缓存靠重点一次失效
        // 记录切换时刻：此前缓存属于旧数据源，新鲜度判断必须失效，
        // 否则切源后 90 秒内下拉刷新会被当作“缓存新鲜”跳过，看起来没生效。
        prefs.edit()
            .putString(KEY_WEATHER_DATA_SOURCE, source.name)
            .putLong(KEY_WEATHER_DATA_SOURCE_CHANGED_AT, System.currentTimeMillis())
            .apply()
        _settings.value = readSettings()
    }

    fun weatherDataSource(): WeatherDataSource = _settings.value.weatherDataSource

    fun weatherDataSourceChangedAt(): Long =
        prefs.getLong(KEY_WEATHER_DATA_SOURCE_CHANGED_AT, 0L)

    fun qweatherApiKey(): String = prefs.getString(KEY_QWEATHER_API_KEY, "")?.trim().orEmpty()
    fun qweatherApiHost(): String = prefs.getString(KEY_QWEATHER_API_HOST, "")?.trim().orEmpty()

    fun caiyunToken(): String = prefs.getString(KEY_CAIYUN_TOKEN, "")?.trim().orEmpty()

    fun preciseLocationEnabled(): Boolean = _settings.value.preciseLocationEnabled
    fun setPreciseLocationEnabled(enabled: Boolean) = updateBoolean(KEY_PRECISE_LOCATION, enabled)
    fun setDeveloperModeEnabled(enabled: Boolean) = updateBoolean(KEY_DEVELOPER_MODE_ENABLED, enabled)

    fun setDebugWeatherPreset(preset: DebugWeatherPreset?) {
        prefs.edit().putString(KEY_DEBUG_WEATHER_PRESET, preset?.name).apply()
        _settings.value = readSettings()
    }

    /**
     * 开启开发者选项（设置页底部版本号双击触发）。
     * @return 本次是否恰好从关闭状态变为开启（用于提示 Toast）
     */
    fun enableDeveloperMode(): Boolean {
        val alreadyEnabled = prefs.getBoolean(KEY_DEVELOPER_MODE_ENABLED, false)
        if (!alreadyEnabled) {
            prefs.edit().putBoolean(KEY_DEVELOPER_MODE_ENABLED, true).apply()
            _settings.value = readSettings()
        }
        return !alreadyEnabled
    }

    private fun updateBoolean(key: String, enabled: Boolean) {
        prefs.edit().putBoolean(key, enabled).apply()
        _settings.value = readSettings()
    }

    private fun readSettings(): WeatherSettings = WeatherSettings(
        rainAlert = prefs.getBoolean(KEY_RAIN_ALERT, true),
        warningAlert = prefs.getBoolean(KEY_WARNING_ALERT, true),
        tempChangeAlert = prefs.getBoolean(KEY_TEMP_CHANGE_ALERT, false),
        windAlert = prefs.getBoolean(KEY_WIND_ALERT, false),
        typhoonAlert = prefs.getBoolean(KEY_TYPHOON_ALERT, true),
        showHourlyAqi = prefs.getBoolean(KEY_SHOW_HOURLY_AQI, true),
        showHourlyUv = prefs.getBoolean(KEY_SHOW_HOURLY_UV, true),
        showCardDetail = prefs.getBoolean(KEY_SHOW_CARD_DETAIL, true),
        showClothingIndex = prefs.getBoolean(KEY_SHOW_CLOTHING_INDEX, true),
        showCardPressure = prefs.getBoolean(KEY_SHOW_CARD_PRESSURE, true),
        showCardVisibility = prefs.getBoolean(KEY_SHOW_CARD_VISIBILITY, true),
        showCardSunriseSunset = prefs.getBoolean(KEY_SHOW_CARD_SUNRISE_SUNSET, true),
        showCardMinutely = prefs.getBoolean(KEY_SHOW_CARD_MINUTELY, true),
        showCardTyphoon = prefs.getBoolean(KEY_SHOW_CARD_TYPHOON, true),
        capsuleEnabled = prefs.getBoolean(KEY_CAPSULE_ENABLED, true),
        windCapsuleEnabled = prefs.getBoolean(KEY_WIND_CAPSULE_ENABLED, true),
        windCapsuleMinLevel = prefs.getInt(KEY_WIND_CAPSULE_MIN_LEVEL, 6),
        themeMode = try {
            ThemeMode.valueOf(prefs.getString(KEY_THEME_MODE, ThemeMode.SYSTEM.name) ?: ThemeMode.SYSTEM.name)
        } catch (_: Exception) { ThemeMode.SYSTEM },
        weatherDataSource = try {
            WeatherDataSource.valueOf(prefs.getString(KEY_WEATHER_DATA_SOURCE, WeatherDataSource.AUTO.name) ?: WeatherDataSource.AUTO.name)
        } catch (_: Exception) { WeatherDataSource.AUTO },
        preciseLocationEnabled = prefs.getBoolean(KEY_PRECISE_LOCATION, true),
        developerModeEnabled = prefs.getBoolean(KEY_DEVELOPER_MODE_ENABLED, false),
        debugWeatherPreset = DebugWeatherPreset.fromName(prefs.getString(KEY_DEBUG_WEATHER_PRESET, null))
    )

    companion object {
        const val KEY_CAIYUN_TOKEN = "caiyun_user_token"
        const val KEY_QWEATHER_API_KEY = "qweather_api_key"
        const val KEY_QWEATHER_API_HOST = "qweather_api_host"
        private const val KEY_RAIN_ALERT = "rain_alert"
        private const val KEY_WARNING_ALERT = "warning_alert"
        private const val KEY_TEMP_CHANGE_ALERT = "temp_change_alert"
        private const val KEY_WIND_ALERT = "wind_alert"
        private const val KEY_TYPHOON_ALERT = "typhoon_alert"
        private const val KEY_SHOW_HOURLY_AQI = "show_hourly_aqi"
        private const val KEY_SHOW_HOURLY_UV = "show_hourly_uv"
        private const val KEY_SHOW_CARD_DETAIL = "show_card_detail"
        private const val KEY_SHOW_CLOTHING_INDEX = "show_clothing_index"
        private const val KEY_SHOW_CARD_PRESSURE = "show_card_pressure"
        private const val KEY_SHOW_CARD_VISIBILITY = "show_card_visibility"
        private const val KEY_SHOW_CARD_SUNRISE_SUNSET = "show_card_sunrise_sunset"
        private const val KEY_SHOW_CARD_MINUTELY = "show_card_minutely"
        private const val KEY_SHOW_CARD_TYPHOON = "show_card_typhoon"
        private const val KEY_THEME_MODE = "theme_mode"
        private const val KEY_WEATHER_DATA_SOURCE = "weather_data_source"
        private const val KEY_WEATHER_DATA_SOURCE_CHANGED_AT = "weather_data_source_changed_at"
        private const val KEY_CAPSULE_ENABLED = "capsule_enabled"
        private const val KEY_WIND_CAPSULE_ENABLED = "wind_capsule_enabled"
        private const val KEY_WIND_CAPSULE_MIN_LEVEL = "wind_capsule_min_level"
        private const val KEY_PRECISE_LOCATION = "precise_location_enabled"
        private const val KEY_DEVELOPER_MODE_ENABLED = "developer_mode_enabled"
        private const val KEY_DEBUG_WEATHER_PRESET = "debug_weather_preset"
    }
}
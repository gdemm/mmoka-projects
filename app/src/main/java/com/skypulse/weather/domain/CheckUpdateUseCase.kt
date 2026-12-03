package com.skypulse.weather.domain

import com.skypulse.weather.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import javax.inject.Inject
import javax.inject.Singleton

/**
 * 自用版应用内更新：读取自己的更新源 latest（{"version":"3.5.44+1055","url":"...apk"}），
 * "+" 后的构建号大于当前 versionCode 即提示更新，点击直接下载 APK。
 */
@Singleton
class CheckUpdateUseCase @Inject constructor() {

    sealed class Result {
        data object UpToDate : Result()
        data class UpdateAvailable(val version: String, val url: String) : Result()
        data class Error(val message: String) : Result()
    }

    suspend fun checkForUpdate(): Result = withContext(Dispatchers.IO) {
        try {
            val conn = (URL(UPDATE_URL).openConnection() as HttpURLConnection).apply {
                connectTimeout = 10_000; readTimeout = 10_000; useCaches = false
            }
            val body = conn.inputStream.bufferedReader().use { it.readText() }
            conn.disconnect()
            val json = JSONObject(body)
            val version = json.getString("version")
            val url = json.getString("url")
            val build = version.substringAfter('+', "0").toIntOrNull() ?: 0
            if (build > BuildConfig.VERSION_CODE) {
                Result.UpdateAvailable(version.substringBefore('+'), url)
            } else Result.UpToDate
        } catch (e: Exception) {
            Result.Error("检查更新失败，请稍后重试")
        }
    }

    companion object {
        const val UPDATE_URL = "https://xibu.mokaa.ccwu.cc/tianqi/v1/latest"
    }
}

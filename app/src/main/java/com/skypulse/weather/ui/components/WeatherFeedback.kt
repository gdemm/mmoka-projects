package com.skypulse.weather.ui.components

import android.content.Context
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.skypulse.weather.BuildConfig
import com.skypulse.weather.data.SettingsRepository
import com.skypulse.weather.notification.WeatherNotificationScheduler
import com.skypulse.weather.ui.theme.TextSecondary
import com.skypulse.weather.util.FileLogger
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.net.HttpURLConnection
import java.net.URL
import java.util.Locale

/** 彩云「社会化观测」预设：名称, main_info, sub_info 类型, 级别（取自彩云文档 App 客户端预设） */
private val PRESETS = listOf(
    Triple("晴", 0, 0 to 0), Triple("少云", 2, 0 to 1), Triple("多云", 2, 0 to 2), Triple("阴", 2, 0 to 3),
    Triple("小雨", 3, 1 to 1), Triple("中雨", 3, 1 to 2), Triple("大雨", 3, 1 to 3), Triple("雨夹雪", 3, 2 to 1),
    Triple("小雪", 4, 2 to 1), Triple("中雪", 4, 2 to 2), Triple("大雪", 4, 2 to 3), Triple("雾", 5, 3 to 5),
    Triple("霾", 5, 6 to 1), Triple("沙尘", 5, 6 to 3), Triple("雷暴", 3, 4 to 6), Triple("冰雹", 3, 5 to 5),
    Triple("大风", 6, 7 to 5), Triple("结冰", 7, 8 to 1),
)

private fun report(ctx: Context, lat: Double, lon: Double, main: Int, sub: Pair<Int, Int>): String {
    val token = ctx.getSharedPreferences(WeatherNotificationScheduler.PREFS_NAME, Context.MODE_PRIVATE)
        .getString(SettingsRepository.KEY_CAIYUN_TOKEN, "")?.trim().orEmpty().ifBlank { BuildConfig.CAIYUN_TOKEN }
    if (token.isBlank()) return "未填写彩云 Token（设置 → 数据源）"
    val url = String.format(Locale.US,
        "https://api.caiyunapp.com/v1/social_observation?longitude=%.6f&latitude=%.6f&main_info=%d&sub_info=%d,%d&token=%s",
        lon, lat, main, sub.first, sub.second, token)
    return try {
        val c = URL(url).openConnection() as HttpURLConnection
        c.connectTimeout = 10000; c.readTimeout = 15000
        val code = c.responseCode
        val body = (if (code in 200..299) c.inputStream else c.errorStream)?.bufferedReader()?.readText().orEmpty()
        c.disconnect()
        FileLogger.i("WeatherFeedback", "code=$code body=${body.take(120)}")
        when {
            code in 200..299 && body.contains("\"ok\"") -> "已上报，谢谢反馈"
            code == 401 -> "你的彩云 Token 没开通反馈接口（401）"
            code == 403 -> "Token 被禁用或 IP 不在白名单（403）"
            code == 429 -> "请求太频繁或额度用尽（429）"
            else -> "上报失败：HTTP $code ${body.take(60)}"
        }
    } catch (e: Exception) {
        "上报失败：${e.javaClass.simpleName} ${e.message?.take(60) ?: ""}"
    }
}

/** 实况下方一行小字「天气不准？反馈实况」，点开选实际天气，上报给彩云 */
@Composable
fun WeatherFeedbackEntry(location: List<Double>?, modifier: Modifier = Modifier) {
    if (location == null || location.size < 2) return
    val lat = location[0]; val lon = location[1]
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var open by remember { mutableStateOf(false) }
    var sending by remember { mutableStateOf(false) }
    var msg by remember { mutableStateOf<String?>(null) }

    Text(
        text = msg ?: "天气不准？反馈实况",
        color = TextSecondary, fontSize = 13.sp, textAlign = TextAlign.Center,
        modifier = modifier.fillMaxWidth().clickable { msg = null; open = true }.padding(vertical = 8.dp)
    )

    if (open) {
        AlertDialog(
            onDismissRequest = { if (!sending) open = false },
            title = { Text("你这儿现在是什么天气？") },
            text = {
                Column {
                    LazyVerticalGrid(columns = GridCells.Fixed(3), modifier = Modifier.heightIn(max = 360.dp)) {
                        items(PRESETS) { (name, main, sub) ->
                            OutlinedButton(
                                enabled = !sending,
                                onClick = {
                                    sending = true
                                    scope.launch {
                                        val r = withContext(Dispatchers.IO) { report(ctx, lat, lon, main, sub) }
                                        sending = false; open = false; msg = "$name · $r"
                                    }
                                },
                                shape = RoundedCornerShape(12.dp),
                                contentPadding = PaddingValues(4.dp),
                                modifier = Modifier.padding(3.dp)
                            ) { Text(name, fontSize = 14.sp) }
                        }
                    }
                    if (sending) Row(Modifier.fillMaxWidth().padding(top = 8.dp), horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
                        CircularProgressIndicator(Modifier.size(16.dp), strokeWidth = 2.dp); Spacer(Modifier.width(8.dp)); Text("上报中…", fontSize = 13.sp)
                    }
                }
            },
            confirmButton = { TextButton(onClick = { open = false }, enabled = !sending) { Text("取消") } }
        )
    }
}

package com.skypulse.weather.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.skypulse.weather.ui.theme.IosCardBg
import com.skypulse.weather.ui.theme.IosTextPrimary
import com.skypulse.weather.ui.theme.IosTextSecondary
import com.skypulse.weather.ui.theme.SkyPulseDesignSystem
import com.skypulse.weather.ui.theme.LocalWeatherTheme
import com.skypulse.weather.ui.theme.TextPrimary
import com.skypulse.weather.util.WeatherUtils
import com.skypulse.weather.util.WindTipInfo

private val WindTipGreen = Color(0xFF3DAA78)
private val WindTipCardBg = Color(0xFFEAF8F1)
private val WindTipTitle = Color(0xFF1E6B49)
private val WindTipSubtitle = Color(0xFF5F7D6E)

@Composable
fun WindTipDialog(info: WindTipInfo, onDismiss: () -> Unit) {
    run {
        val gustSpeed = info.maxGustSpeedKmh
        val gustTime = WeatherUtils.formatHourShort(info.maxGustDateTime).ifBlank { "—" }
        AlertDialog(
            onDismissRequest = onDismiss,
            containerColor = IosCardBg,
            shape = RoundedCornerShape(14.dp),
            title = {
                Text(
                    text = "注意防风",
                    style = MaterialTheme.typography.titleMedium,
                    color = IosTextPrimary
                )
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        text = info.summary,
                        style = MaterialTheme.typography.bodyLarge,
                        color = IosTextPrimary
                    )
                    if (gustSpeed != null) {
                        Text(
                            text = "阵风最大值：${formatSpeed(gustSpeed)} km/h",
                            style = MaterialTheme.typography.bodyMedium,
                            color = IosTextSecondary
                        )
                        Text(
                            text = "出现时间：$gustTime",
                            style = MaterialTheme.typography.bodyMedium,
                            color = IosTextSecondary
                        )
                    }
                    Text(
                        text = "峰值风速：${info.level}级（${formatSpeed(info.peakSpeedKmh)} km/h）",
                        style = MaterialTheme.typography.bodyMedium,
                        color = IosTextSecondary
                    )
                }
            },
            confirmButton = {
                Text(
                    text = "知道了",
                    style = MaterialTheme.typography.labelLarge,
                    color = WindTipGreen,
                    modifier = Modifier
                        .clip(RoundedCornerShape(8.dp))
                        .clickable { onDismiss() }
                        .padding(horizontal = 12.dp, vertical = 8.dp)
                )
            }
        )
    }
}

private fun formatSpeed(speed: Double): String {
    return if (speed % 1.0 == 0.0) speed.toInt().toString() else "%.1f".format(speed)
}

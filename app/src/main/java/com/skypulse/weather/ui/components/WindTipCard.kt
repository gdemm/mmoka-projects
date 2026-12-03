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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.skypulse.weather.ui.theme.IosCardBg
import com.skypulse.weather.ui.theme.IosTextPrimary
import com.skypulse.weather.ui.theme.IosTextSecondary
import com.skypulse.weather.ui.theme.SkyPulseDesignSystem
import com.skypulse.weather.util.WeatherUtils
import com.skypulse.weather.util.WindTipInfo

private val WindTipGreen = Color(0xFF3DAA78)
private val WindTipCardBg = Color(0xFFEAF8F1)
private val WindTipTitle = Color(0xFF1E6B49)
private val WindTipSubtitle = Color(0xFF5F7D6E)

@Composable
fun WindTipCard(
    info: WindTipInfo,
    modifier: Modifier = Modifier
) {
    var showDetail by remember { mutableStateOf(false) }

    Row(
        modifier = modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(SkyPulseDesignSystem.Radius.card))
            .background(WindTipCardBg)
            .clickable { showDetail = true }
            .padding(horizontal = 16.dp, vertical = 14.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(
            modifier = Modifier
                .size(40.dp)
                .clip(CircleShape)
                .background(WindTipGreen.copy(alpha = 0.16f)),
            contentAlignment = Alignment.Center
        ) {
            LucideIcon(
                name = "wind",
                contentDescription = "防风提醒",
                tint = WindTipGreen,
                size = 22.dp
            )
        }

        Spacer(modifier = Modifier.width(12.dp))

        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = "明天注意防风",
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold,
                color = WindTipTitle
            )
            Spacer(modifier = Modifier.height(3.dp))
            Text(
                text = info.summary,
                style = MaterialTheme.typography.bodySmall.copy(fontSize = 12.sp),
                color = WindTipSubtitle
            )
        }

        Spacer(modifier = Modifier.width(10.dp))

        Box(
            modifier = Modifier
                .clip(RoundedCornerShape(SkyPulseDesignSystem.Radius.pill))
                .background(WindTipGreen)
                .clickable { showDetail = true }
                .padding(horizontal = 14.dp, vertical = 7.dp),
            contentAlignment = Alignment.Center
        ) {
            Text(
                text = "详情",
                style = MaterialTheme.typography.labelLarge.copy(fontSize = 13.sp),
                color = Color.White
            )
        }
    }

    if (showDetail) {
        val gustSpeed = info.maxGustSpeedKmh
        val gustTime = WeatherUtils.formatHourShort(info.maxGustDateTime).ifBlank { "—" }
        AlertDialog(
            onDismissRequest = { showDetail = false },
            containerColor = IosCardBg,
            shape = RoundedCornerShape(14.dp),
            title = {
                Text(
                    text = "明天风力详情",
                    style = MaterialTheme.typography.titleMedium,
                    color = IosTextPrimary
                )
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (gustSpeed != null) {
                        Text(
                            text = "阵风最大值：${formatSpeed(gustSpeed)} km/h",
                            style = MaterialTheme.typography.bodyMedium,
                            color = IosTextPrimary
                        )
                        Text(
                            text = "出现时间：$gustTime",
                            style = MaterialTheme.typography.bodyMedium,
                            color = IosTextPrimary
                        )
                    }
                    Text(
                        text = "峰值风速：${info.level}级（${formatSpeed(info.peakSpeedKmh)} km/h）",
                        style = MaterialTheme.typography.bodyMedium,
                        color = IosTextSecondary
                    )
                    Text(
                        text = info.summary,
                        style = MaterialTheme.typography.bodySmall,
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
                        .clickable { showDetail = false }
                        .padding(horizontal = 12.dp, vertical = 8.dp)
                )
            }
        )
    }
}

private fun formatSpeed(speed: Double): String {
    return if (speed % 1.0 == 0.0) speed.toInt().toString() else "%.1f".format(speed)
}

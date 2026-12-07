package com.skypulse.weather.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

private val AlertOrange = Color(0xFFFF9F0A)

/**
 * 悬浮状态胶囊：借鉴常见天气 App 顶部的悬浮小药丸。
 * 显示当前降水状态（正在降雪/即将下雨等）或生效中的预警，可拖动。
 */
@Composable
fun StatusCapsule(
    iconType: String?,
    text: String,
    showAlert: Boolean,
    modifier: Modifier = Modifier
) {
    Row(
        modifier = modifier
            .shadow(8.dp, RoundedCornerShape(percent = 50))
            .clip(RoundedCornerShape(percent = 50))
            .background(Color.Black.copy(alpha = 0.62f))
            .padding(horizontal = 16.dp, vertical = 9.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        if (iconType != null) {
            WeatherIcon(iconType = iconType, size = 22.dp, animated = false)
            Spacer(modifier = Modifier.width(7.dp))
        }
        Text(
            text = text,
            style = MaterialTheme.typography.bodyMedium.copy(fontSize = 15.sp),
            fontWeight = FontWeight.SemiBold,
            color = Color.White
        )
        if (showAlert) {
            Spacer(modifier = Modifier.width(7.dp))
            LucideIcon(
                name = "triangle-alert",
                contentDescription = "预警",
                tint = AlertOrange,
                size = 17.dp
            )
        }
    }
}

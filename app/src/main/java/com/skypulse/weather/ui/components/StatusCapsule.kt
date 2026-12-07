package com.skypulse.weather.ui.components

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.animateContentSize
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.expandHorizontally
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkHorizontally
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

private val AlertOrange = Color(0xFFFF9F0A)

/** 胶囊色调：随天气变化，均为深色底，保证白字可读。 */
enum class CapsuleTone { RAIN, SNOW, SLEET, ALERT }

private fun toneColor(tone: CapsuleTone): Color = when (tone) {
    CapsuleTone.RAIN -> Color(0xFF274B63)
    CapsuleTone.SNOW -> Color(0xFF3A5A78)
    CapsuleTone.SLEET -> Color(0xFF2F5D6B)
    CapsuleTone.ALERT -> Color(0xFF8A3A14)
}

/**
 * 悬浮状态胶囊：借鉴常见天气 App 顶部的悬浮小药丸。
 * 显示当前降水状态（正在降雪/即将下雨等）或生效中的预警，可拖动；
 * 底色随天气变（雨深蓝、雪蓝灰、雨夹雪青灰、预警深橙红），白字粗体。
 * 动画照参考视频：出现时淡入放大；页面下滑时文字淡出、胶囊平滑收缩成
 * 只剩图标的小药丸，滑回顶部再展开；底色变化时渐变过渡。
 */
@Composable
fun StatusCapsule(
    iconType: String?,
    text: String,
    showAlert: Boolean,
    tone: CapsuleTone = CapsuleTone.RAIN,
    collapsed: Boolean = false,
    modifier: Modifier = Modifier
) {
    var appeared by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { appeared = true }
    val appear by animateFloatAsState(
        targetValue = if (appeared) 1f else 0f,
        animationSpec = spring(dampingRatio = 0.75f, stiffness = 260f),
        label = "capsuleAppear"
    )
    val bgColor by animateColorAsState(
        targetValue = toneColor(tone).copy(alpha = 0.88f),
        animationSpec = spring(dampingRatio = 0.9f, stiffness = 200f),
        label = "capsuleBg"
    )
    // 收缩态至少留一个图标：无天气图标时用预警三角标兜底
    val showAlertIcon = showAlert || (collapsed && iconType == null)
    Row(
        modifier = modifier
            .graphicsLayer {
                alpha = appear
                scaleX = 0.8f + 0.2f * appear
                scaleY = 0.8f + 0.2f * appear
            }
            .shadow(8.dp, RoundedCornerShape(percent = 50))
            .clip(RoundedCornerShape(percent = 50))
            .background(bgColor)
            .animateContentSize(
                animationSpec = spring(dampingRatio = 0.82f, stiffness = 320f)
            )
            .padding(horizontal = 16.dp, vertical = 9.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        if (iconType != null) {
            WeatherIcon(iconType = iconType, size = 22.dp, animated = false)
        }
        AnimatedVisibility(
            visible = !collapsed,
            enter = fadeIn() + expandHorizontally(),
            exit = fadeOut() + shrinkHorizontally()
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                if (iconType != null) {
                    Spacer(modifier = Modifier.width(7.dp))
                }
                Text(
                    text = text,
                    style = MaterialTheme.typography.bodyMedium.copy(fontSize = 15.sp),
                    fontWeight = FontWeight.SemiBold,
                    color = Color.White,
                    maxLines = 1
                )
            }
        }
        if (showAlertIcon) {
            if (!collapsed) {
                Spacer(modifier = Modifier.width(7.dp))
            } else if (iconType != null) {
                Spacer(modifier = Modifier.width(5.dp))
            }
            LucideIcon(
                name = "triangle-alert",
                contentDescription = "预警",
                tint = AlertOrange,
                size = 17.dp
            )
        }
    }
}

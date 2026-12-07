package com.skypulse.weather.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.skypulse.weather.ui.theme.IosCardBg
import com.skypulse.weather.ui.theme.IosTextPrimary
import com.skypulse.weather.ui.theme.IosTextSecondary
import com.skypulse.weather.ui.theme.TextSecondary
import com.skypulse.weather.util.RainTipInfo

private val RainGreen = Color(0xFF3DAA78)
private val RainGreenLight = Color(0xFFE6F4EC)
private val CurveGreen = Color(0xFF7CB342)
private val CurveLabelGreen = Color(0xFF558B2F)
private val GridLine = Color(0xFFE3E3E3)

/**
 * 短时降雨弹窗：参照彩云天气的分钟级降水提醒。
 * 顶部一句话提醒 + 未来 2 小时降水曲线，点弹窗外或右上角 × 关闭。
 */
@Composable
fun RainTipDialog(
    info: RainTipInfo,
    onDismiss: () -> Unit,
    onViewChart: () -> Unit
) {
    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Column(
            modifier = Modifier
                .padding(horizontal = 24.dp)
                .clip(RoundedCornerShape(24.dp))
                .background(IosCardBg)
                .padding(20.dp)
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(
                    modifier = Modifier
                        .size(40.dp)
                        .clip(CircleShape)
                        .background(RainGreenLight),
                    contentAlignment = Alignment.Center
                ) {
                    LucideIcon(
                        name = "volume-2",
                        contentDescription = "降雨提醒",
                        tint = RainGreen,
                        size = 22.dp
                    )
                }
                Spacer(modifier = Modifier.width(12.dp))
                Text(
                    text = info.message,
                    style = MaterialTheme.typography.titleMedium.copy(fontSize = 17.sp),
                    fontWeight = FontWeight.SemiBold,
                    color = IosTextPrimary,
                    modifier = Modifier.weight(1f)
                )
                Box(
                    modifier = Modifier
                        .size(32.dp)
                        .clip(CircleShape)
                        .clickable { onDismiss() },
                    contentAlignment = Alignment.Center
                ) {
                    LucideIcon(
                        name = "x",
                        contentDescription = "关闭",
                        tint = IosTextSecondary,
                        size = 18.dp
                    )
                }
            }

            Spacer(modifier = Modifier.height(16.dp))

            RainCurveChart(info = info)

            Spacer(modifier = Modifier.height(16.dp))

            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(48.dp)
                    .clip(RoundedCornerShape(12.dp))
                    .background(RainGreen)
                    .clickable { onViewChart() },
                contentAlignment = Alignment.Center
            ) {
                Text(
                    text = "查看降水图",
                    style = MaterialTheme.typography.titleMedium.copy(fontSize = 16.sp),
                    fontWeight = FontWeight.SemiBold,
                    color = Color.White
                )
            }
        }
    }
}

@Composable
private fun RainCurveChart(info: RainTipInfo) {
    val bins = info.binsMmH
    if (bins.size < 2) return
    val maxVal = (bins.maxOrNull() ?: 0.0).coerceAtLeast(0.01)
    val chartHeight = 96.dp

    Row(modifier = Modifier.fillMaxWidth()) {
        // 左侧水滴档位轴
        Column(
            modifier = Modifier
                .height(chartHeight)
                .width(16.dp),
            verticalArrangement = Arrangement.SpaceBetween,
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            LucideIcon(name = "droplet", contentDescription = null, tint = CurveLabelGreen, size = 13.dp)
            LucideIcon(name = "droplet", contentDescription = null, tint = CurveLabelGreen.copy(alpha = 0.7f), size = 11.dp)
            LucideIcon(name = "droplet", contentDescription = null, tint = CurveLabelGreen.copy(alpha = 0.45f), size = 9.dp)
        }
        Spacer(modifier = Modifier.width(6.dp))
        Column(modifier = Modifier.weight(1f)) {
            BoxWithConstraints(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(chartHeight)
            ) {
                val wDp = maxWidth
                val hDp = maxHeight
                Canvas(modifier = Modifier.fillMaxSize()) {
                    val dash = PathEffect.dashPathEffect(floatArrayOf(8f, 8f), 0f)
                    listOf(1f / 3f, 2f / 3f).forEach { f ->
                        drawLine(
                            color = GridLine,
                            start = Offset(0f, size.height * f),
                            end = Offset(size.width, size.height * f),
                            strokeWidth = 1f,
                            pathEffect = dash
                        )
                    }
                    val stepX = size.width / (bins.size - 1)
                    val topPad = size.height * 0.16f
                    fun py(v: Double): Float =
                        size.height - (v / maxVal).toFloat() * (size.height - topPad)
                    val pts = bins.indices.map { Offset(it * stepX, py(bins[it])) }

                    // 中点平滑曲线
                    val path = Path()
                    path.moveTo(pts.first().x, pts.first().y)
                    for (i in 0 until pts.size - 1) {
                        val p0 = pts[i]
                        val p1 = pts[i + 1]
                        val mid = Offset((p0.x + p1.x) / 2f, (p0.y + p1.y) / 2f)
                        if (i == 0) path.lineTo(mid.x, mid.y)
                        else path.quadraticBezierTo(p0.x, p0.y, mid.x, mid.y)
                        if (i == pts.size - 2) path.lineTo(p1.x, p1.y)
                    }
                    val fillPath = Path()
                    fillPath.addPath(path)
                    fillPath.lineTo(size.width, size.height)
                    fillPath.lineTo(0f, size.height)
                    fillPath.close()
                    drawPath(
                        path = fillPath,
                        brush = Brush.verticalGradient(
                            colors = listOf(CurveGreen.copy(alpha = 0.28f), CurveGreen.copy(alpha = 0f))
                        )
                    )
                    drawPath(
                        path = path,
                        color = CurveGreen,
                        style = Stroke(width = 2.5.dp.toPx(), cap = StrokeCap.Round)
                    )
                }
                // 峰值标注
                info.peakLabels.forEach { (idx, mm) ->
                    if (mm < 0.05) return@forEach
                    val fx = idx.toFloat() / (bins.size - 1)
                    val fy = (bins[idx] / maxVal).toFloat()
                    val labelX = (wDp * fx - 26.dp).coerceIn(0.dp, (wDp - 52.dp).coerceAtLeast(0.dp))
                    val labelY = (hDp * (1f - fy * 0.84f) - 24.dp).coerceAtLeast(0.dp)
                    Row(
                        modifier = Modifier.offset(x = labelX, y = labelY),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        LucideIcon(name = "droplet", contentDescription = null, tint = CurveLabelGreen, size = 10.dp)
                        Spacer(modifier = Modifier.width(2.dp))
                        Text(
                            text = "%.1f 毫米".format(mm),
                            style = MaterialTheme.typography.labelSmall.copy(fontSize = 12.sp),
                            fontWeight = FontWeight.SemiBold,
                            color = CurveLabelGreen
                        )
                    }
                }
            }
            Spacer(modifier = Modifier.height(4.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(text = "现在", style = MaterialTheme.typography.labelSmall.copy(fontSize = 12.sp), color = TextSecondary)
                Text(text = "1小时", style = MaterialTheme.typography.labelSmall.copy(fontSize = 12.sp), color = TextSecondary)
                Text(text = "2小时", style = MaterialTheme.typography.labelSmall.copy(fontSize = 12.sp), color = TextSecondary)
            }
        }
    }
}

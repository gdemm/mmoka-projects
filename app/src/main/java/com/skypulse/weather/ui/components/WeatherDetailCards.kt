package com.skypulse.weather.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.skypulse.weather.model.RealtimeWeather
import com.skypulse.weather.ui.theme.TextPrimary
import com.skypulse.weather.ui.theme.TextSecondary
import com.skypulse.weather.util.WeatherUtils

private data class DetailItem(
    val label: String,
    val value: String,
    val unit: String,
    val iconName: String
)

@Composable
fun WeatherDetailCards(
    realtime: RealtimeWeather?,
    modifier: Modifier = Modifier,
    showClothingIndex: Boolean = true
) {
    val feelsLike = WeatherUtils.formatTemperature(realtime?.apparent_temperature)
    val windSpeedLevel = WeatherUtils.formatWindSpeed(realtime?.wind?.speed)
    val windDir = WeatherUtils.formatWindDirection(realtime?.wind?.direction)
    val humidity = WeatherUtils.formatHumidity(realtime?.humidity)

    val uvIndex = realtime?.life_index?.ultraviolet?.index ?: "--"
    val uvDesc = realtime?.life_index?.ultraviolet?.desc ?: ""

    val pressureRaw = realtime?.pressure
    val pressureValue = if (pressureRaw != null) "${(pressureRaw / 100).toInt()}" else "--"
    val pressureUnit = "\u767e\u5e15"

    val visRaw = realtime?.visibility
    val visValue = if (visRaw != null) {
        if (visRaw >= 1000) "${"%.1f".format(visRaw / 1000)}" else "${visRaw.toInt()}"
    } else "--"
    val visUnit = "\u5343\u7c73"

    val windLevelNum = windSpeedLevel.replace("\u7ea7", "")

    val items = listOf(
        DetailItem("\u7d2b\u5916\u7ebf", uvIndex, uvDesc, "sun"),
        DetailItem("\u4f53\u611f\u6e29\u5ea6", feelsLike, "", "thermometer"),
        DetailItem("\u6e7f\u5ea6", humidity, "", "droplet"),
        DetailItem(windDir, windLevelNum, "\u7ea7", "wind"),
        DetailItem("\u6c14\u538b", pressureValue, pressureUnit, "gauge"),
        DetailItem("\u80fd\u89c1\u5ea6", visValue, visUnit, "eye")
    )

    Column(
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            items.take(3).forEach { item ->
                DetailSquareCard(
                    iconName = item.iconName,
                    label = item.label,
                    value = item.value,
                    unit = item.unit,
                    modifier = Modifier.weight(1f)
                )
            }
        }
        Spacer(modifier = Modifier.height(8.dp))
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            items.drop(3).forEach { item ->
                DetailSquareCard(
                    iconName = item.iconName,
                    label = item.label,
                    value = item.value,
                    unit = item.unit,
                    modifier = Modifier.weight(1f)
                )
            }
        }
        }
        if (showClothingIndex) {
            Spacer(modifier = Modifier.height(8.dp))
            ClothingCard(realtime = realtime)
        }
    }
}

@Composable
private fun ClothingCard(realtime: RealtimeWeather?) {
    val feels = realtime?.apparent_temperature ?: realtime?.temperature
    val advice = when {
        feels == null -> "--"
        feels <= 0 -> "适宜羽绒服"
        feels <= 5 -> "适宜棉衣"
        feels <= 10 -> "适宜大衣"
        feels <= 15 -> "适宜毛衣"
        feels <= 20 -> "适宜长袖"
        feels <= 26 -> "适宜短袖"
        else -> "适宜短袖短裤"
    }
    GlassCard(modifier = Modifier.fillMaxWidth()) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 14.dp, vertical = 14.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            LucideIcon(
                name = "shirt",
                contentDescription = "穿衣指数",
                tint = TextSecondary,
                size = 28.dp
            )
            Spacer(modifier = Modifier.width(12.dp))
            Column {
                Text(
                    text = "穿衣指数",
                    style = MaterialTheme.typography.labelMedium,
                    color = TextSecondary
                )
                Spacer(modifier = Modifier.height(2.dp))
                Text(
                    text = advice,
                    style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Medium),
                    color = TextPrimary
                )
            }
            Spacer(modifier = Modifier.weight(1f))
            Text(
                text = if (feels != null) "体感 ${WeatherUtils.formatTemperature(feels)}" else "",
                style = MaterialTheme.typography.labelMedium,
                color = TextSecondary
            )
        }
    }
}

@Composable
private fun DetailSquareCard(
    iconName: String,
    label: String,
    value: String,
    unit: String = "",
    modifier: Modifier = Modifier
) {
    GlassCard(
        modifier = modifier.aspectRatio(1f)
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(horizontal = 12.dp, vertical = 10.dp),
            verticalArrangement = Arrangement.Center
        ) {
            LucideIcon(
                name = iconName,
                contentDescription = label,
                tint = TextSecondary,
                size = 24.dp
            )
            Spacer(modifier = Modifier.height(4.dp))
            Text(
                text = label,
                style = MaterialTheme.typography.labelMedium,
                color = TextSecondary
            )
            Spacer(modifier = Modifier.height(4.dp))
            if (unit.isNotBlank()) {
                Row(
                    verticalAlignment = Alignment.Bottom,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        text = value,
                        style = MaterialTheme.typography.titleMedium.copy(
                            fontWeight = FontWeight.Medium
                        ),
                        color = TextPrimary,
                    )
                    Spacer(modifier = Modifier.width(3.dp))
                    Text(
                        text = unit,
                        style = MaterialTheme.typography.labelMedium.copy(
                            fontSize = 12.sp
                        ),
                        color = TextSecondary,
                        modifier = Modifier.padding(bottom = 2.dp)
                    )
                }
            } else {
                Text(
                    text = value,
                    style = MaterialTheme.typography.titleMedium.copy(
                        fontWeight = FontWeight.Medium
                    ),
                    color = TextPrimary
                )
            }
        }
    }
}
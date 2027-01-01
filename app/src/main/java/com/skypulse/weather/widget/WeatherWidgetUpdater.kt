package com.skypulse.weather.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.*
import android.widget.RemoteViews
import com.skypulse.weather.MainActivity
import com.skypulse.weather.R
import com.skypulse.weather.model.WeatherResponse
import com.skypulse.weather.ui.components.WeatherSvgRenderer
import com.skypulse.weather.util.FileLogger
import androidx.compose.ui.graphics.toArgb
import com.skypulse.weather.util.WeatherUtils
import com.skypulse.weather.data.MembershipRepository
import java.text.SimpleDateFormat
import java.util.*

object WeatherWidgetUpdater {

    private const val TAG = "WidgetUpdater"
    private val iconCache = android.util.LruCache<String, Bitmap>(14)

    fun updateLoading(context: Context, cityName: String? = null) {
        try {
            val manager = AppWidgetManager.getInstance(context)
            val ids = manager.getAppWidgetIds(ComponentName(context, WeatherWidgetProvider::class.java))
            if (ids.isEmpty()) {
                FileLogger.w(TAG, "updateLoading: \u65e0\u6d3b\u8dc3 widget\uff0c\u8df3\u8fc7\u6e32\u67d3")
                return
            }

            val cityText = shortenLocation(cityName ?: "\u5b9a\u4f4d\u4e2d...")
            val iconBitmap = renderIcon(context, "partly-cloudy-day")
            ids.forEach { widgetId ->
                val views = RemoteViews(context.packageName, R.layout.widget_small)
                views.setTextViewText(R.id.widget_city, cityText)
                views.setTextViewText(R.id.widget_temp, "--")
                if (iconBitmap != null) {
                    views.setImageViewBitmap(R.id.widget_icon, iconBitmap)
                }
                // Set placeholder for forecast items
                views.setTextViewText(R.id.widget_time_now, "\u73b0\u5728")
                views.setTextViewText(R.id.widget_time_1h, "--")
                views.setTextViewText(R.id.widget_time_2h, "--")
                views.setTextViewText(R.id.widget_temp_now, "--")
                views.setTextViewText(R.id.widget_temp_1h, "--")
                views.setTextViewText(R.id.widget_temp_2h, "--")

                val (w, h) = getWidgetSizePx(context, widgetId)
                val sizedBg = buildGradientBitmap(context, null, w, h)
                views.setImageViewBitmap(R.id.widget_bg, sizedBg)
                                views.setBoolean(R.id.widget_container, "setClipToOutline", true)
                views.setInt(R.id.widget_container, "setBackgroundResource", R.drawable.widget_rounded_bg)

                val intent = Intent(context, MainActivity::class.java)
                val pending = PendingIntent.getActivity(
                    context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                views.setOnClickPendingIntent(R.id.widget_container, pending)
                manager.updateAppWidget(widgetId, views)
            }
            FileLogger.i(TAG, "updateLoading: \u6e32\u67d3\u5b9a\u4f4d\u5360\u4f4d\u6001\u5b8c\u6210, widgetCount=${ids.size}")
        } catch (e: Exception) {
            FileLogger.e(TAG, "updateLoading: \u6e32\u67d3\u5f02\u5e38", e)
        }
    }

    fun updateAll(context: Context, weather: WeatherResponse?, cityName: String?) {
        try {
            val manager = AppWidgetManager.getInstance(context)
            val ids = manager.getAppWidgetIds(ComponentName(context, WeatherWidgetProvider::class.java))
            if (ids.isEmpty()) {
                FileLogger.w(TAG, "updateAll: \u65e0\u6d3b\u8dc3 widget\uff0c\u8df3\u8fc7\u6e32\u67d3")
                return
            }

            val realtime = weather?.result?.realtime
            val daily = weather?.result?.daily
            val hourly = weather?.result?.hourly
            val skycon = realtime?.skycon
            val isDay = WeatherUtils.isCurrentlyDay(daily)
            val info = WeatherUtils.getWeatherInfo(skycon)
            val tempText = WeatherUtils.formatTemperature(realtime?.temperature)
            val cityText = shortenLocation(cityName ?: "--")

            // Get hourly forecast for now, +1h, +2h
            val hourlyTemps = hourly?.temperature
            val hourlySkycons = hourly?.skycon
            val now = Calendar.getInstance()
            val currentHour = now.get(Calendar.HOUR_OF_DAY)

            // Find current hour index in hourly data
            val nowIndex = findHourlyIndex(hourlyTemps, currentHour)
            val h1Index = if (nowIndex >= 0) nowIndex + 1 else -1
            val h2Index = if (nowIndex >= 0) nowIndex + 2 else -1

            // Get temperatures
            val tempNow = realtime?.temperature
            val temp1h = getHourlyValue(hourlyTemps, h1Index)
            val temp2h = getHourlyValue(hourlyTemps, h2Index)

            // Get skycons
            val skycon1h = getHourlySkycon(hourlySkycons, h1Index)
            val skycon2h = getHourlySkycon(hourlySkycons, h2Index)

            // Get weather info for each hour
            val info1h = WeatherUtils.getWeatherInfo(skycon1h)
            val info2h = WeatherUtils.getWeatherInfo(skycon2h)

            // Format times
            val timeNow = "\u73b0\u5728"
            val time1h = formatHour(currentHour + 1)
            val time2h = formatHour(currentHour + 2)

            FileLogger.i(TAG, "updateAll: \u6e32\u67d3\u6570\u636e \u2014 city=$cityText, temp=$tempText, skycon=$skycon, isDay=$isDay")
            FileLogger.d(TAG, "updateAll: \u5c0f\u65f6\u9884\u62a5 now=$tempNow/${info.icon}, 1h=$temp1h/${info1h.icon}, 2h=$temp2h/${info2h.icon}")

            val precipitationColor = WeatherUtils.getPrecipitationIconColor(skycon, isDay).toArgb()
            val iconBitmap = renderIcon(context, info.icon, precipitationColor)
            val icon1hBitmap = renderIcon(context, info1h.icon, precipitationColor)
            val icon2hBitmap = renderIcon(context, info2h.icon, precipitationColor)

            if (iconBitmap == null) {
                FileLogger.w(TAG, "updateAll: \u56fe\u6807\u6e32\u67d3\u5931\u8d25 skycon=$skycon, icon=${info.icon}")
            }

            ids.forEach { widgetId ->
                val views = RemoteViews(context.packageName, R.layout.widget_small)
                // Main temperature and city
                views.setTextViewText(R.id.widget_temp, tempText)
                views.setTextViewText(R.id.widget_city, cityText)

                // Main icon
                if (iconBitmap != null) {
                    views.setImageViewBitmap(R.id.widget_icon, iconBitmap)
                }

                // Forecast row - Now
                views.setTextViewText(R.id.widget_time_now, timeNow)
                if (iconBitmap != null) {
                    views.setImageViewBitmap(R.id.widget_icon_now, iconBitmap)
                }
                views.setTextViewText(R.id.widget_temp_now, WeatherUtils.formatTemperature(tempNow))

                // Forecast row - +1h
                views.setTextViewText(R.id.widget_time_1h, time1h)
                if (icon1hBitmap != null) {
                    views.setImageViewBitmap(R.id.widget_icon_1h, icon1hBitmap)
                }
                views.setTextViewText(R.id.widget_temp_1h, WeatherUtils.formatTemperature(temp1h))

                // Forecast row - +2h
                views.setTextViewText(R.id.widget_time_2h, time2h)
                if (icon2hBitmap != null) {
                    views.setImageViewBitmap(R.id.widget_icon_2h, icon2hBitmap)
                }
                views.setTextViewText(R.id.widget_temp_2h, WeatherUtils.formatTemperature(temp2h))

                applyBgTextColors(views, skycon, isDay, R.id.widget_time_now, R.id.widget_temp_now, R.id.widget_time_1h, R.id.widget_temp_1h, R.id.widget_time_2h, R.id.widget_temp_2h)
                val (w, h) = getWidgetSizePx(context, widgetId)
                val sizedBg = buildGradientBitmap(context, skycon, w, h, isDay)
                views.setImageViewBitmap(R.id.widget_bg, sizedBg)
                                views.setBoolean(R.id.widget_container, "setClipToOutline", true)
                views.setInt(R.id.widget_container, "setBackgroundResource", R.drawable.widget_rounded_bg)

                val intent = Intent(context, MainActivity::class.java)
                val pending = PendingIntent.getActivity(
                    context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                views.setOnClickPendingIntent(R.id.widget_container, pending)
                manager.updateAppWidget(widgetId, views)
            }
            FileLogger.i(TAG, "updateAll: \u6e32\u67d3\u5b8c\u6210, widgetCount=${ids.size}")
        } catch (e: Exception) {
            FileLogger.e(TAG, "updateAll: \u6e32\u67d3\u5f02\u5e38", e)
            try {
                val manager = AppWidgetManager.getInstance(context)
                val ids = manager.getAppWidgetIds(ComponentName(context, WeatherWidgetProvider::class.java))
                ids.forEach { widgetId ->
                    try {
                        val views = RemoteViews(context.packageName, R.layout.widget_small)
                        views.setTextViewText(R.id.widget_city, "--")
                        views.setTextViewText(R.id.widget_temp, "--")
                        views.setTextViewText(R.id.widget_time_now, "\u73b0\u5728")
                        views.setTextViewText(R.id.widget_time_1h, "--")
                        views.setTextViewText(R.id.widget_time_2h, "--")
                        views.setTextViewText(R.id.widget_temp_now, "--")
                        views.setTextViewText(R.id.widget_temp_1h, "--")
                        views.setTextViewText(R.id.widget_temp_2h, "--")
                        val (w, h) = getWidgetSizePx(context, widgetId)
                        val sizedBg = buildGradientBitmap(context, null, w, h)
                        views.setImageViewBitmap(R.id.widget_bg, sizedBg)
                                                views.setBoolean(R.id.widget_container, "setClipToOutline", true)
                        views.setInt(R.id.widget_container, "setBackgroundResource", R.drawable.widget_rounded_bg)
                        val intent = Intent(context, MainActivity::class.java)
                        val pending = PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
                        views.setOnClickPendingIntent(R.id.widget_container, pending)
                        manager.updateAppWidget(widgetId, views)
                    } catch (_: Exception) {}
                }
                FileLogger.i(TAG, "updateAll: \u9ed8\u8ba4\u72b6\u6001\u6e32\u67d3\u5b8c\u6210")
            } catch (e2: Exception) {
                FileLogger.e(TAG, "updateAll: \u9ed8\u8ba4\u72b6\u6001\u6e32\u67d3\u4e5f\u5931\u8d25", e2)
            }
        }
    }

    private fun findHourlyIndex(hourlyTemps: List<com.skypulse.weather.model.HourlyValue>?, targetHour: Int): Int {
        if (hourlyTemps == null) return -1
        val targetSuffix = String.format("T%02d:", targetHour)
        return hourlyTemps.indexOfFirst { it.datetime?.contains(targetSuffix) == true }
    }

    private fun getHourlyValue(hourlyTemps: List<com.skypulse.weather.model.HourlyValue>?, index: Int): Double? {
        if (hourlyTemps == null || index < 0 || index >= hourlyTemps.size) return null
        return hourlyTemps[index].value
    }

    private fun getHourlySkycon(hourlySkycons: List<com.skypulse.weather.model.HourlySkycon>?, index: Int): String? {
        if (hourlySkycons == null || index < 0 || index >= hourlySkycons.size) return null
        return hourlySkycons[index].value
    }

    private fun formatHour(hour: Int): String {
        val h = ((hour % 24) + 24) % 24
        return String.format("%02d:00", h)
    }

    private fun shortenLocation(raw: String): String {
        val value = raw.trim()
        if (value.isEmpty()) return "--"
        if (value == "\u5b9a\u4f4d\u4e2d...") return value

        val districtMatch = Regex("([\u5e02\u533a\u53bf]+[\u533a\u53bf])").find(value)
        if (districtMatch != null) return districtMatch.groupValues[1]

        val cityMatch = Regex("([\u5e02]+[\u5e02])").find(value)
        if (cityMatch != null) return cityMatch.groupValues[1]

        val segment = value.split(Regex("[\u3001\u3002\uff0c]")).firstOrNull { it.length >= 2 } ?: value
        return if (segment.length > 4) segment.substring(0, 4) else segment
    }

    private fun getWidgetSizePx(context: Context, widgetId: Int): Pair<Int, Int> {
        val manager = AppWidgetManager.getInstance(context)
        val options = manager.getAppWidgetOptions(widgetId)
        val density = context.resources.displayMetrics.density

        // Use MIN width/height for more consistent sizing across launchers
        // MIN is closer to the actual cell size, MAX can be much larger
        val widthDp = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 110)
        val heightDp = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 110)

        // Convert to pixels with reasonable bounds
        val width = (widthDp * density).toInt().coerceIn(300, 600)
        val height = (heightDp * density).toInt().coerceIn(300, 600)

        FileLogger.d(TAG, "getWidgetSizePx: widgetId=$widgetId, widthDp=$widthDp, heightDp=$heightDp, width=$width, height=$height, density=$density")
        return width to height
    }

    private fun renderIcon(context: Context, icon: String, precipitationColor: Int? = null): Bitmap? {
        val cacheKey = if (precipitationColor == null) icon else "$icon:$precipitationColor"
        iconCache.get(cacheKey)?.let { return it }
        val bitmap = when (icon) {
            "clear-night" -> renderMoonBitmap(context)
            else -> renderSvgIcon(context, icon, precipitationColor)
        }
        if (bitmap != null) {
            iconCache.put(cacheKey, bitmap)
        }
        return bitmap
    }

    private fun renderSvgIcon(context: Context, icon: String, precipitationColor: Int?): Bitmap? {
        return try {
            val sizePx = (48 * context.resources.displayMetrics.density).toInt()
            WeatherSvgRenderer.renderBitmap(context, icon, sizePx, precipitationColor)
        } catch (e: Exception) {
            FileLogger.e(TAG, "renderSvgIcon failed: icon=$icon", e)
            null
        }
    }

    /**
     * Hand-drawn moon icon matching the Compose MoonIcon in WeatherIcon.kt.
     * Uses the same preserved Meteocons moon bezier path with warm golden gradient.
     */
    private fun renderMoonBitmap(context: Context): Bitmap? {
        return try {
            val density = context.resources.displayMetrics.density
            val size = (96 * density).toInt()
            val bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
            val canvas = Canvas(bitmap)
            val scale = size / 128f

            // Preserved Meteocons moon path (128x128 canvas)
            val v = arrayOf(
                floatArrayOf(60.3018f, 32.582f),
                floatArrayOf(95.3252f, 72.5146f),
                floatArrayOf(64.5361f, 95.5f),
                floatArrayOf(32.5f, 63.8984f),
                floatArrayOf(60.3018f, 32.582f)
            )
            val o = arrayOf(
                floatArrayOf(-5.0201f, 21.1179f),
                floatArrayOf(-3.8059f, 13.2556f),
                floatArrayOf(-17.6986f, 0f),
                floatArrayOf(0f, -16.0296f),
                floatArrayOf(0f, 0f)
            )
            val inn = arrayOf(
                floatArrayOf(0f, 0f),
                floatArrayOf(-21.7251f, 1.8331f),
                floatArrayOf(14.6625f, -0.0002f),
                floatArrayOf(0.0001f, 17.446f),
                floatArrayOf(-15.6952f, 2.0458f)
            )

            val path = Path().apply {
                moveTo(v[0][0] * scale, v[0][1] * scale)
                for (i in 0 until 4) {
                    val p0 = v[i]
                    val p1 = v[i + 1]
                    cubicTo(
                        (p0[0] + o[i][0]) * scale,
                        (p0[1] + o[i][1]) * scale,
                        (p1[0] + inn[i + 1][0]) * scale,
                        (p1[1] + inn[i + 1][1]) * scale,
                        p1[0] * scale,
                        p1[1] * scale
                    )
                }
                close()
            }

            // Gradient fill: warm yellow matching WeatherIcon MoonIcon
            val gradient = LinearGradient(
                0f, 32f * scale,
                0f, 96f * scale,
                intArrayOf(Color.parseColor("#FFFFD54F"), Color.parseColor("#FFFFCA28")),
                null,
                Shader.TileMode.CLAMP
            )
            val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.FILL
                shader = gradient
            }
            canvas.drawPath(path, fillPaint)

            // Gold stroke matching original
            val strokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.STROKE
                color = Color.parseColor("#FFF9AF03")
                strokeWidth = 1f * density
                strokeCap = Paint.Cap.ROUND
                strokeJoin = Paint.Join.ROUND
            }
            canvas.drawPath(path, strokePaint)

            bitmap
        } catch (_: Exception) {
            null
        }
    }

    /**
     * Build a weather-appropriate gradient background bitmap.
     *
     * Uses 4 visual layers for natural sky simulation:
     *   1. Radial gradient base center biased upward for natural sky depth
     *   2. Top highlight focused light simulating zenith sun / moon glow
     *   3. Bottom shadow subtle ground-level darkening for contrast
     *   4. Rain streaks (optional) decorative rain lines for rainy weather
     */
    private fun buildGradientBitmap(context: Context, skycon: String?, width: Int, height: Int, isDay: Boolean = true): Bitmap {
        val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)
        val density = context.resources.displayMetrics.density
        val radius = 24f * density
        val rect = RectF(0f, 0f, width.toFloat(), height.toFloat())
        val isRain = isRainSkycon(skycon)
        // Google/Material split: background tint follows the weather
        val gradientColors = weatherBgColors(skycon, isDay)

        // Layer 1: Radial gradient base
        val cx = width * 0.48f
        val cy = height * 0.32f
        val gradRadius = maxOf(width, height) * 0.82f
        Paint(Paint.ANTI_ALIAS_FLAG).apply {
            shader = RadialGradient(cx, cy, gradRadius, gradientColors, null, Shader.TileMode.CLAMP)
            canvas.drawRoundRect(rect, radius, radius, this)
        }

        // Layer 2: Top highlight
        val highlightAlpha = if (isDay) 36 else 22
        Paint(Paint.ANTI_ALIAS_FLAG).apply {
            shader = LinearGradient(
                0f, 0f, 0f, height * 0.38f,
                intArrayOf(Color.argb(highlightAlpha, 255, 255, 255), Color.TRANSPARENT),
                floatArrayOf(0f, 1f),
                Shader.TileMode.CLAMP
            )
            canvas.drawRoundRect(rect, radius, radius, this)
        }

        // Layer 3: Bottom shadow
        val shadowAlpha = if (isDay) 22 else 48
        Paint(Paint.ANTI_ALIAS_FLAG).apply {
            shader = LinearGradient(
                0f, height * 0.55f, 0f, height.toFloat(),
                intArrayOf(Color.TRANSPARENT, Color.argb(shadowAlpha, 0, 0, 0)),
                floatArrayOf(0f, 1f),
                Shader.TileMode.CLAMP
            )
            canvas.drawRoundRect(rect, radius, radius, this)
        }

        if (isRain) {
            drawStaticRainStreaks(canvas, rect, radius, density, isDay)
        }

        return bitmap
    }

    private fun isRainSkycon(skycon: String?): Boolean {
        return skycon?.let {
            it.contains("RAIN") || it.contains("STORM") || it == "THUNDER_SHOWER"
        } == true
    }

    private fun weatherWidgetGradient(skycon: String?, isDay: Boolean): IntArray {
        return WeatherUtils.getWeatherGradient(skycon, isDay).map { it.toArgb() }.toIntArray()
    }

    /** Weather-tinted background (bf 分栏样式3): 晴暖黄天蓝/多云灰蓝/阴深灰/雨蓝灰/雪浅蓝白/夜深蓝紫. */
    private fun weatherBgColors(skycon: String?, isDay: Boolean): IntArray {
        val c = when {
            skycon == null -> intArrayOf(0xCDE8D2, 0xB9DCC4, 0xA8CFB6) // no cache: shallow green (style 3 base)
            skycon.contains("SNOW") -> intArrayOf(0xE8F2FA, 0xD6E8F5, 0xC2DCEF)
            isRainSkycon(skycon) -> intArrayOf(0x7E97AD, 0x647E96, 0x4E657C)
            skycon.contains("OVERCAST") || skycon.contains("FOG") || skycon.contains("HAZE") || skycon.contains("DUST") || skycon.contains("SAND") ->
                intArrayOf(0x6B7280, 0x565D68, 0x434A54)
            !isDay -> intArrayOf(0x3B3F6B, 0x2C3054, 0x1F2242) // night
            skycon.contains("CLEAR") -> intArrayOf(0xF7D98B, 0xA8D4F0, 0x7FBCE8)
            else -> intArrayOf(0xB9CBD8, 0x9DB4C6, 0x87A2B8) // cloudy / partly
        }
        return c.map { Color.rgb(Color.red(it), Color.green(it), Color.blue(it)) }.toIntArray()
    }

    private fun isDarkWeatherBg(skycon: String?, isDay: Boolean): Boolean = when {
        skycon == null -> false
        skycon.contains("SNOW") -> false
        isRainSkycon(skycon) -> true
        skycon.contains("OVERCAST") || skycon.contains("FOG") || skycon.contains("HAZE") || skycon.contains("DUST") || skycon.contains("SAND") -> true
        !isDay -> true
        else -> false
    }

    /** Text sitting directly on the tinted bg flips to white on dark tints; white-card text stays ink. */
    private fun applyBgTextColors(views: RemoteViews, skycon: String?, isDay: Boolean, vararg ids: Int) {
        val color = if (isDarkWeatherBg(skycon, isDay)) Color.WHITE else Color.parseColor("#123524")
        ids.forEach { views.setTextColor(it, color) }
    }

    private fun drawStaticRainStreaks(canvas: Canvas, rect: RectF, radius: Float, density: Float, isDay: Boolean) {
        val width = rect.width()
        val height = rect.height()
        val mask = Path().apply { addRoundRect(rect, radius, radius, Path.Direction.CW) }
        val fan = Path().apply {
            moveTo(width, 0f)
            arcTo(RectF(width - 142f * density, -22f * density, width + 42f * density, 162f * density), -92f, -110f, false)
            lineTo(width, height * 0.54f)
            close()
        }
        fan.op(mask, Path.Op.INTERSECT)

        canvas.save()
        canvas.clipPath(fan)
        val streaks = arrayOf(
            floatArrayOf(width - 18f * density, 8f * density, width - 48f * density, 46f * density, 1.35f * density),
            floatArrayOf(width - 42f * density, 8f * density, width - 76f * density, 54f * density, 1.1f * density),
            floatArrayOf(width - 64f * density, 18f * density, width - 94f * density, 56f * density, 1.0f * density),
            floatArrayOf(width - 30f * density, 44f * density, width - 66f * density, 88f * density, 1.15f * density)
        )
        streaks.forEachIndexed { index, streak ->
            Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.STROKE
                strokeWidth = streak[4]
                strokeCap = Paint.Cap.ROUND
                shader = LinearGradient(
                    streak[0], streak[1], streak[2], streak[3],
                    intArrayOf(
                        Color.TRANSPARENT,
                        Color.argb(if (isDay) 84 - index * 10 else 72 - index * 8, 224, 242, 255),
                        Color.TRANSPARENT
                    ),
                    floatArrayOf(0f, 0.48f, 1f),
                    Shader.TileMode.CLAMP
                )
                canvas.drawLine(streak[0], streak[1], streak[2], streak[3], this)
            }
        }
        canvas.restore()
    }

    fun updateMediumLoading(context: Context, cityName: String? = null) {
        try {
            val manager = AppWidgetManager.getInstance(context)
            val ids = manager.getAppWidgetIds(ComponentName(context, WeatherWidgetMediumProvider::class.java))
            if (ids.isEmpty()) {
                FileLogger.w(TAG, "updateMediumLoading: 无活跃 widget，跳过渲染")
                return
            }

            val cityText = shortenLocation(cityName ?: "定位中...")
            ids.forEach { widgetId ->
                val views = RemoteViews(context.packageName, R.layout.widget_medium)
                views.setTextViewText(R.id.widget_city, cityText)
                views.setTextViewText(R.id.widget_temp, "--")

                // Set placeholder for wind, humidity, AQI, UV
                views.setTextViewText(R.id.widget_wind, "--")
                views.setTextViewText(R.id.widget_humidity, "--")
                views.setTextViewText(R.id.widget_aqi, "--")
                views.setTextViewText(R.id.widget_uv, "--")

                // Set placeholder for weather
                views.setTextViewText(R.id.widget_weather_desc, "")

                val (w, h) = getWidgetSizePx(context, widgetId)
                val sizedBg = buildGradientBitmap(context, null, w, h)
                views.setImageViewBitmap(R.id.widget_bg, sizedBg)
                views.setBoolean(R.id.widget_container, "setClipToOutline", true)
                views.setInt(R.id.widget_container, "setBackgroundResource", R.drawable.widget_rounded_bg)

                val intent = Intent(context, MainActivity::class.java)
                val pending = PendingIntent.getActivity(
                    context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                views.setOnClickPendingIntent(R.id.widget_container, pending)
                manager.updateAppWidget(widgetId, views)
            }
            FileLogger.i(TAG, "updateMediumLoading: 渲染定位占位态完成, widgetCount=${ids.size}")
        } catch (e: Exception) {
            FileLogger.e(TAG, "updateMediumLoading: 渲染异常", e)
        }
    }

    fun updateMediumAll(context: Context, weather: WeatherResponse?, cityName: String?) {
        try {
            val manager = AppWidgetManager.getInstance(context)
            val ids = manager.getAppWidgetIds(ComponentName(context, WeatherWidgetMediumProvider::class.java))
            if (ids.isEmpty()) {
                FileLogger.w(TAG, "updateMediumAll: 无活跃 widget，跳过渲染")
                return
            }

            // Check premium status
            val membershipRepository = MembershipRepository()
            val isPremium = membershipRepository.isPremium.value
            
            // If not premium, show locked state
            if (!isPremium) {
                FileLogger.i(TAG, "updateMediumAll: 用户未付费，显示锁定状态")
                ids.forEach { widgetId ->
                    try {
                        val views = RemoteViews(context.packageName, R.layout.widget_medium)
                        views.setTextViewText(R.id.widget_city, "需要付费解锁")
                        views.setTextViewText(R.id.widget_temp, "")
                        views.setTextViewText(R.id.widget_wind, "此功能需要付费解锁")
                        views.setTextViewText(R.id.widget_humidity, "")
                        views.setTextViewText(R.id.widget_aqi, "")
                        views.setTextViewText(R.id.widget_uv, "")
                        views.setBoolean(R.id.widget_container, "setClipToOutline", true)
                        views.setInt(R.id.widget_container, "setBackgroundResource", R.drawable.widget_rounded_bg)
                        
                        val intent = Intent(context, MainActivity::class.java)
                        val pending = PendingIntent.getActivity(
                            context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                        )
                        views.setOnClickPendingIntent(R.id.widget_container, pending)
                        manager.updateAppWidget(widgetId, views)
                    } catch (_: Exception) {}
                }
                FileLogger.i(TAG, "updateMediumAll: 渲染锁定状态完成, widgetCount=${ids.size}")
                return
            }

            val realtime = weather?.result?.realtime
            val daily = weather?.result?.daily
            val skycon = realtime?.skycon
            val isDay = WeatherUtils.isCurrentlyDay(daily)
            FileLogger.i(TAG, "updateMediumAll: isDay=$isDay, daily=${daily != null}, astro=${daily?.astro?.size}")
            val tempText = WeatherUtils.formatTemperature(realtime?.temperature)
            val cityText = shortenLocation(cityName ?: "--")

            // Get weather info (contains icon name and description)
            val weatherInfo = WeatherUtils.getWeatherInfo(skycon)
            val weatherIcon = weatherInfo.icon
            val weatherDesc = weatherInfo.description

            // Get wind direction and level ("南风 2级" format)
            val todayDateForGust = java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.getDefault()).format(java.util.Date())
            val windSpeed = realtime?.wind?.speed
            val windDirection = realtime?.wind?.direction
            val gustSpeed = weather?.result?.hourly?.gust
                ?.filter { it.datetime?.startsWith(todayDateForGust) == true }
                ?.mapNotNull { it.value }?.maxOrNull()
                ?: weather?.result?.hourly?.gust?.mapNotNull { it.value }?.maxOrNull()
            val gustLevel = com.skypulse.weather.util.WindText.level(gustSpeed)
            val windText = getWindDirectionText(windDirection, windSpeed) +
                if (gustLevel != null) " 阵风${gustLevel}" else ""

            // Get humidity
            val humidity = realtime?.humidity
            val humidityText = if (humidity != null) "湿度 ${(humidity * 100).toInt()}%" else "湿度 --"

            // Get AQI
            val aqi = realtime?.air_quality?.aqi?.chn
            val aqiText = if (aqi != null) {
                val aqiDesc = when {
                    aqi <= 50 -> "优"
                    aqi <= 100 -> "良"
                    aqi <= 150 -> "轻度"
                    aqi <= 200 -> "中度"
                    aqi <= 300 -> "重度"
                    else -> "严重"
                }
                "空气 $aqiDesc"
            } else "空气 --"

            // Get UV index
            val uvIndex = realtime?.life_index?.ultraviolet?.desc
            val uvText = if (!uvIndex.isNullOrBlank()) "紫外线 $uvIndex" else "紫外线 --"

            // White color for rain icons
            val whitePrecipColor = if (isDarkWeatherBg(skycon, isDay)) android.graphics.Color.WHITE else null

            ids.forEach { widgetId ->
                try {
                    val views = RemoteViews(context.packageName, R.layout.widget_medium)

                    // Top left: city and temperature
                    views.setTextViewText(R.id.widget_city, cityText)
                    views.setTextViewText(R.id.widget_temp, tempText)

                    // Middle: wind, humidity, AQI, UV
                    views.setTextViewText(R.id.widget_wind, windText)
                    views.setTextViewText(R.id.widget_humidity, humidityText)
                    views.setTextViewText(R.id.widget_aqi, aqiText)
                    views.setTextViewText(R.id.widget_uv, uvText)

                    // Right: weather icon and description (with white rain)
                    val weatherIconBitmap = renderIcon(context, weatherIcon, whitePrecipColor)
                    if (weatherIconBitmap != null) {
                        views.setImageViewBitmap(R.id.widget_weather_icon, weatherIconBitmap)
                    }
                    views.setTextViewText(R.id.widget_weather_desc, weatherDesc)
                    applyBgTextColors(views, skycon, isDay, R.id.widget_humidity, R.id.widget_aqi, R.id.widget_uv)
                    val (w, h) = getWidgetSizePx(context, widgetId)
                    val sizedBg = buildGradientBitmap(context, skycon, w, h, isDay)
                    views.setImageViewBitmap(R.id.widget_bg, sizedBg)
                    views.setBoolean(R.id.widget_container, "setClipToOutline", true)
                    views.setInt(R.id.widget_container, "setBackgroundResource", R.drawable.widget_rounded_bg)

                    val intent = Intent(context, MainActivity::class.java)
                    val pending = PendingIntent.getActivity(
                        context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                    )
                    views.setOnClickPendingIntent(R.id.widget_container, pending)
                    manager.updateAppWidget(widgetId, views)
                } catch (_: Exception) {}
            }
            FileLogger.i(TAG, "updateMediumAll: 渲染完成, widgetCount=${ids.size}")
        } catch (e: Exception) {
            FileLogger.e(TAG, "updateMediumAll: 渲染异常", e)
        }
    }

    private fun getWindDirectionText(direction: Double?, speed: Double?): String {
        val dir = when {
            direction == null -> ""
            direction < 22.5 || direction >= 337.5 -> "北风"
            direction < 67.5 -> "东北风"
            direction < 112.5 -> "东风"
            direction < 157.5 -> "东南风"
            direction < 202.5 -> "南风"
            direction < 247.5 -> "西南风"
            direction < 292.5 -> "西风"
            else -> "西北风"
        }
        val level = if (speed != null) {
            val l = when {
                speed < 1 -> "0"
                speed < 6 -> "1"
                speed < 12 -> "2"
                speed < 20 -> "3"
                speed < 29 -> "4"
                speed < 39 -> "5"
                speed < 50 -> "6"
                speed < 62 -> "7"
                speed < 75 -> "8"
                speed < 89 -> "9"
                speed < 103 -> "10"
                speed < 117 -> "11"
                else -> "12"
            }
            "${l}级"
        } else ""
        return "$dir$level"
    }

    fun update4x2Loading(context: Context, cityName: String? = null) {
        try {
            val manager = AppWidgetManager.getInstance(context)
            val ids = manager.getAppWidgetIds(ComponentName(context, WeatherWidget4x2Provider::class.java))
            if (ids.isEmpty()) {
                FileLogger.w(TAG, "update4x2Loading: 无活跃 widget，跳过渲染")
                return
            }

            val cityText = shortenLocation(cityName ?: "定位中...")

            ids.forEach { widgetId ->
                val views = RemoteViews(context.packageName, R.layout.widget_4x2)
                views.setTextViewText(R.id.widget_city, cityText)
                views.setTextViewText(R.id.widget_temp, "--")
                views.setTextViewText(R.id.widget_weather_desc, "")
                views.setTextViewText(R.id.widget_temp_range, "--")
                views.setTextViewText(R.id.widget_wind, "--")

                run { val (bw, bh) = getWidgetSizePx(context, widgetId); views.setImageViewBitmap(R.id.widget_bg, buildGradientBitmap(context, null, bw, bh)); views.setBoolean(R.id.widget_container, "setClipToOutline", true); views.setInt(R.id.widget_container, "setBackgroundResource", R.drawable.widget_rounded_bg) }

                val intent = Intent(context, MainActivity::class.java)
                val pending = PendingIntent.getActivity(
                    context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                views.setOnClickPendingIntent(R.id.widget_container, pending)
                manager.updateAppWidget(widgetId, views)
            }
            FileLogger.i(TAG, "update4x2Loading: 渲染定位占位态完成, widgetCount=${ids.size}")
        } catch (e: Exception) {
            FileLogger.e(TAG, "update4x2Loading: 渲染异常", e)
        }
    }

    fun update4x2All(context: Context, weather: WeatherResponse?, cityName: String?) {
        try {
            val manager = AppWidgetManager.getInstance(context)
            val ids = manager.getAppWidgetIds(ComponentName(context, WeatherWidget4x2Provider::class.java))
            if (ids.isEmpty()) {
                FileLogger.w(TAG, "update4x2All: 无活跃 widget，跳过渲染")
                return
            }

            // Check premium status
            val membershipRepository = MembershipRepository()
            val isPremium = membershipRepository.isPremium.value
            
            // If not premium, show locked state
            if (!isPremium) {
                FileLogger.i(TAG, "update4x2All: 用户未付费，显示锁定状态")
                ids.forEach { widgetId ->
                    try {
                        val views = RemoteViews(context.packageName, R.layout.widget_4x2)
                        views.setTextViewText(R.id.widget_city, "需要付费解锁")
                        views.setTextViewText(R.id.widget_temp, "--")
                        views.setTextViewText(R.id.widget_weather_desc, "此功能需要付费解锁")
                        views.setTextViewText(R.id.widget_temp_range, "")
                        views.setTextViewText(R.id.widget_wind, "--")
                        run { val (bw, bh) = getWidgetSizePx(context, widgetId); views.setImageViewBitmap(R.id.widget_bg, buildGradientBitmap(context, null, bw, bh)); views.setBoolean(R.id.widget_container, "setClipToOutline", true); views.setInt(R.id.widget_container, "setBackgroundResource", R.drawable.widget_rounded_bg) }
                        
                        val intent = Intent(context, MainActivity::class.java)
                        val pending = PendingIntent.getActivity(
                            context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                        )
                        views.setOnClickPendingIntent(R.id.widget_container, pending)
                        manager.updateAppWidget(widgetId, views)
                    } catch (_: Exception) {}
                }
                FileLogger.i(TAG, "update4x2All: 渲染锁定状态完成, widgetCount=${ids.size}")
                return
            }

            val realtime = weather?.result?.realtime
            val daily = weather?.result?.daily
            val skycon = realtime?.skycon
            val cityText = shortenLocation(cityName ?: "--")

            // Get weather info
            val weatherInfo = WeatherUtils.getWeatherInfo(skycon)
            val weatherIcon = weatherInfo.icon
            val weatherDesc = weatherInfo.description

            // Get daily temperature range for today
            val dailyTemps = daily?.temperature
            val todayDate = java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.getDefault()).format(java.util.Date())
            val todayTempIndex = dailyTemps?.indexOfFirst { it.date?.startsWith(todayDate) == true }?.coerceAtLeast(0) ?: 0

            val todayMinTemp = dailyTemps?.getOrNull(todayTempIndex)?.min
            val todayMaxTemp = dailyTemps?.getOrNull(todayTempIndex)?.max
            val tempRangeText = if (todayMinTemp != null && todayMaxTemp != null) {
                "高${WeatherUtils.formatTemperature(todayMaxTemp)} 低${WeatherUtils.formatTemperature(todayMinTemp)}"
            } else "--"
            val isDay = WeatherUtils.isCurrentlyDay(daily)
            val todayDateForGust = java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.getDefault()).format(java.util.Date())
            val gustSpeed = weather?.result?.hourly?.gust
                ?.filter { it.datetime?.startsWith(todayDateForGust) == true }
                ?.mapNotNull { it.value }?.maxOrNull()
                ?: weather?.result?.hourly?.gust?.mapNotNull { it.value }?.maxOrNull()
            val gustLevel = com.skypulse.weather.util.WindText.level(gustSpeed)
            val windText = getWindDirectionText(realtime?.wind?.direction, realtime?.wind?.speed) +
                if (gustLevel != null) " 阵风${gustLevel}" else ""

            val whitePrecipColor = if (isDarkWeatherBg(skycon, isDay)) android.graphics.Color.WHITE else null

            FileLogger.i(TAG, "update4x2All: 渲染数据 — city=$cityText, weather=$weatherDesc, tempRange=$tempRangeText")

            ids.forEach { widgetId ->
                try {
                    val views = RemoteViews(context.packageName, R.layout.widget_4x2)

                    // Top left: City (Clock and Date are TextClock, auto-updated)
                    views.setTextViewText(R.id.widget_city, cityText)

                    // Top right: Weather icon, description, temp range
                    val weatherIconBitmap = renderIcon(context, weatherIcon, whitePrecipColor)
                    if (weatherIconBitmap != null) {
                        views.setImageViewBitmap(R.id.widget_weather_icon, weatherIconBitmap)
                    }
                    views.setTextViewText(R.id.widget_temp, WeatherUtils.formatTemperature(realtime?.temperature))
                    views.setTextViewText(R.id.widget_weather_desc, weatherDesc)
                    views.setTextViewText(R.id.widget_temp_range, tempRangeText)
                    views.setTextViewText(R.id.widget_wind, windText.ifBlank { "--" })
                    applyBgTextColors(views, skycon, isDay, R.id.widget_city, R.id.widget_temp, R.id.widget_weather_desc, R.id.widget_temp_range)


                    run { val (bw, bh) = getWidgetSizePx(context, widgetId); views.setImageViewBitmap(R.id.widget_bg, buildGradientBitmap(context, skycon, bw, bh, isDay)); views.setBoolean(R.id.widget_container, "setClipToOutline", true); views.setInt(R.id.widget_container, "setBackgroundResource", R.drawable.widget_rounded_bg) }

                    val intent = Intent(context, MainActivity::class.java)
                    val pending = PendingIntent.getActivity(
                        context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                    )
                    views.setOnClickPendingIntent(R.id.widget_container, pending)
                    manager.updateAppWidget(widgetId, views)
                } catch (_: Exception) {}
            }
            FileLogger.i(TAG, "update4x2All: 渲染完成, widgetCount=${ids.size}")
        } catch (e: Exception) {
            FileLogger.e(TAG, "update4x2All: 渲染异常", e)
        }
    }

    // ===== Square card widget (bf reference photo): blue gradient, temp+location TL, icon TR, date+clock BR =====

    fun updateSquareLoading(context: Context, cityName: String? = null) {
        try {
            val manager = AppWidgetManager.getInstance(context)
            val ids = manager.getAppWidgetIds(ComponentName(context, WeatherWidgetSquareProvider::class.java))
            if (ids.isEmpty()) return
            val cityText = shortenLocation(cityName ?: "定位中...")
            ids.forEach { widgetId ->
                val views = RemoteViews(context.packageName, R.layout.widget_square)
                views.setTextViewText(R.id.widget_city, cityText)
                views.setTextViewText(R.id.widget_temp, "--")
                renderIcon(context, "partly-cloudy-day")?.let { views.setImageViewBitmap(R.id.widget_weather_icon, it) }
                val (w, h) = getWidgetSizePx(context, widgetId)
                views.setImageViewBitmap(R.id.widget_bg, buildSquareGradientBitmap(context, null, w, h))
                views.setBoolean(R.id.widget_container, "setClipToOutline", true)
                views.setInt(R.id.widget_container, "setBackgroundResource", R.drawable.widget_rounded_bg)
                val intent = Intent(context, MainActivity::class.java)
                val pending = PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
                views.setOnClickPendingIntent(R.id.widget_container, pending)
                manager.updateAppWidget(widgetId, views)
            }
        } catch (e: Exception) {
            FileLogger.e(TAG, "updateSquareLoading: 渲染异常", e)
        }
    }

    fun updateSquareAll(context: Context, weather: WeatherResponse?, cityName: String?) {
        try {
            val manager = AppWidgetManager.getInstance(context)
            val ids = manager.getAppWidgetIds(ComponentName(context, WeatherWidgetSquareProvider::class.java))
            if (ids.isEmpty()) return
            val realtime = weather?.result?.realtime
            val daily = weather?.result?.daily
            val skycon = realtime?.skycon
            val isDay = WeatherUtils.isCurrentlyDay(daily)
            val info = WeatherUtils.getWeatherInfo(skycon)
            val tempText = WeatherUtils.formatTemperature(realtime?.temperature)
            val cityText = shortenLocation(cityName ?: "--")
            val iconBitmap = renderIcon(context, info.icon, Color.WHITE)
            ids.forEach { widgetId ->
                try {
                    val views = RemoteViews(context.packageName, R.layout.widget_square)
                    views.setTextViewText(R.id.widget_temp, tempText)
                    views.setTextViewText(R.id.widget_city, cityText)
                    if (iconBitmap != null) views.setImageViewBitmap(R.id.widget_weather_icon, iconBitmap)
                    val (w, h) = getWidgetSizePx(context, widgetId)
                    views.setImageViewBitmap(R.id.widget_bg, buildSquareGradientBitmap(context, skycon, w, h, isDay))
                    views.setBoolean(R.id.widget_container, "setClipToOutline", true)
                    views.setInt(R.id.widget_container, "setBackgroundResource", R.drawable.widget_rounded_bg)
                    val intent = Intent(context, MainActivity::class.java)
                    val pending = PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
                    views.setOnClickPendingIntent(R.id.widget_container, pending)
                    manager.updateAppWidget(widgetId, views)
                } catch (_: Exception) {}
            }
            FileLogger.i(TAG, "updateSquareAll: 渲染完成, widgetCount=${ids.size}")
        } catch (e: Exception) {
            FileLogger.e(TAG, "updateSquareAll: 渲染异常", e)
        }
    }

    /** Blue-base vertical gradient shifting by weather / day-night; white text stays readable. */
    private fun buildSquareGradientBitmap(context: Context, skycon: String?, width: Int, height: Int, isDay: Boolean = true): Bitmap {
        val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)
        val density = context.resources.displayMetrics.density
        val radius = 24f * density
        val rect = RectF(0f, 0f, width.toFloat(), height.toFloat())
        val colors = when {
            skycon == null -> intArrayOf(0x5B9BD5, 0x6FA8DC, 0x9DC3E6)
            skycon.contains("SNOW") -> intArrayOf(0x7FA8C9, 0x9DBFD9, 0xBDD3E6)
            isRainSkycon(skycon) -> intArrayOf(0x4A6B8A, 0x5D7F9E, 0x7E9DB8)
            skycon.contains("OVERCAST") || skycon.contains("FOG") || skycon.contains("HAZE") || skycon.contains("DUST") || skycon.contains("SAND") ->
                intArrayOf(0x5E7186, 0x72869C, 0x8CA0B4)
            !isDay -> intArrayOf(0x1E3A5F, 0x2C4E7A, 0x3E6396)
            skycon.contains("CLEAR") -> intArrayOf(0x3E8EDD, 0x5BA3E6, 0x8FC3F0)
            else -> intArrayOf(0x5B9BD5, 0x6FA8DC, 0x9DC3E6)
        }.map { Color.rgb(Color.red(it), Color.green(it), Color.blue(it)) }.toIntArray()
        Paint(Paint.ANTI_ALIAS_FLAG).apply {
            shader = LinearGradient(0f, 0f, 0f, height.toFloat(), colors, null, Shader.TileMode.CLAMP)
            canvas.drawRoundRect(rect, radius, radius, this)
        }
        if (isRainSkycon(skycon)) drawStaticRainStreaks(canvas, rect, radius, density, isDay)
        return bitmap
    }

    // ===== Magazine widget, NO clock (bf 2027-01-01): paper tint + ink follow weather =====

    private data class MagPalette(
        val bg: IntArray, val ink: Int, val muted: Int, val accent: Int, val hairline: Int, val divider: Int
    )

    private fun magPalette(skycon: String?, isDay: Boolean): MagPalette {
        fun p(bg: IntArray, ink: Int, muted: Int, accent: Int, hair: Int, div: Int) = MagPalette(
            bg.map { Color.rgb(Color.red(it), Color.green(it), Color.blue(it)) }.toIntArray(),
            Color.rgb(Color.red(ink), Color.green(ink), Color.blue(ink)),
            Color.rgb(Color.red(muted), Color.green(muted), Color.blue(muted)),
            Color.rgb(Color.red(accent), Color.green(accent), Color.blue(accent)),
            Color.rgb(Color.red(hair), Color.green(hair), Color.blue(hair)),
            Color.rgb(Color.red(div), Color.green(div), Color.blue(div))
        )
        return when {
            !isDay && isRainSkycon(skycon) ->
                p(intArrayOf(0x1B2A3C, 0x16222F, 0x101A26), 0xE8EEF4, 0x93A7BC, 0x60A5FA, 0x3D5269, 0x33475E)
            !isDay && skycon?.contains("SNOW") == true ->
                p(intArrayOf(0x2A3B4D, 0x223242, 0x1A2836), 0xF0F6FB, 0xA8BFD2, 0x7DD3FC, 0x4A6076, 0x3D5269)
            !isDay ->
                p(intArrayOf(0x262B38, 0x1D212C, 0x151922), 0xF5EFE2, 0x9AA3B5, 0xF59E0B, 0x454C5E, 0x3A4152)
            skycon?.contains("SNOW") == true || skycon == "SLEET" ->
                p(intArrayOf(0xF4F9FC, 0xE9F2F8, 0xDCEAF3), 0x23405A, 0x6E8CA3, 0x0284C7, 0x23405A, 0xB9CFDE)
            isRainSkycon(skycon) ->
                p(intArrayOf(0xE3ECF4, 0xD6E4F0, 0xC7D9EA), 0x16324A, 0x5B7A94, 0x2563EB, 0x16324A, 0xAEC6DA)
            skycon == "CLOUDY" || skycon == "FOG" || skycon?.contains("HAZE") == true ||
                skycon == "DUST" || skycon == "SAND" ->
                p(intArrayOf(0xE9EAEB, 0xDEE0E2, 0xD2D5D8), 0x2B2F33, 0x6E757B, 0x64748B, 0x2B2F33, 0xBFC4C9)
            skycon?.contains("CLEAR") == true ->
                p(intArrayOf(0xFFF3DC, 0xFBE7BC, 0xF7D89B), 0x3A2A14, 0x8A6F45, 0xE86A17, 0x3A2A14, 0xDEC493)
            else -> // 多云 / 无数据: 奶白杂志原版
                p(intArrayOf(0xF7F1E3, 0xF3EBD8, 0xEFE6D2), 0x26221C, 0x7A7264, 0xD9481F, 0x26221C, 0xB9AE97)
        }
    }

    private fun buildMagBgBitmap(context: Context, palette: MagPalette, width: Int, height: Int): Bitmap {
        val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)
        val radius = 24f * context.resources.displayMetrics.density
        val rect = RectF(0f, 0f, width.toFloat(), height.toFloat())
        Paint(Paint.ANTI_ALIAS_FLAG).apply {
            shader = LinearGradient(0f, 0f, width.toFloat(), height.toFloat(), palette.bg, null, Shader.TileMode.CLAMP)
            canvas.drawRoundRect(rect, radius, radius, this)
        }
        return bitmap
    }

    private fun applyMagColors(views: RemoteViews, palette: MagPalette) {
        listOf(
            R.id.widget_city, R.id.widget_date, R.id.widget_temp,
            R.id.widget_weather_desc, R.id.widget_mag_clothing, R.id.widget_wind,
            R.id.widget_mag_aqi, R.id.widget_mag_humid_uv
        ).forEach { views.setTextColor(it, palette.ink) }
        listOf(
            R.id.widget_mag_top_desc, R.id.widget_temp_range,
            R.id.widget_mag_label_clothing, R.id.widget_mag_label_wind,
            R.id.widget_mag_label_aqi, R.id.widget_mag_label_hu
        ).forEach { views.setTextColor(it, palette.muted) }
        views.setTextColor(R.id.widget_mag_dot, palette.accent)
        views.setInt(R.id.widget_mag_hairline, "setBackgroundColor", palette.hairline)
        views.setInt(R.id.widget_mag_divider, "setBackgroundColor", palette.divider)
    }

    private fun magClothingText(feels: Double?): String = when {
        feels == null -> "--"
        feels <= 5 -> "羽绒服"
        feels <= 10 -> "棉衣"
        feels <= 14 -> "大衣"
        feels <= 18 -> "毛衣"
        feels <= 22 -> "长袖"
        feels <= 27 -> "短袖"
        else -> "短袖短裤"
    }

    fun updateMagLoading(context: Context, cityName: String? = null) {
        try {
            val manager = AppWidgetManager.getInstance(context)
            val ids = manager.getAppWidgetIds(ComponentName(context, WeatherWidgetMagProvider::class.java))
            if (ids.isEmpty()) return
            val palette = magPalette(null, WeatherUtils.isCurrentlyDay())
            val cityText = shortenLocation(cityName ?: "定位中...")
            ids.forEach { widgetId ->
                val views = RemoteViews(context.packageName, R.layout.widget_mag)
                views.setTextViewText(R.id.widget_city, cityText)
                views.setTextViewText(R.id.widget_mag_top_desc, "")
                views.setTextViewText(R.id.widget_temp, "--")
                views.setTextViewText(R.id.widget_weather_desc, "")
                views.setTextViewText(R.id.widget_temp_range, "--")
                views.setTextViewText(R.id.widget_mag_clothing, "--")
                views.setTextViewText(R.id.widget_wind, "--")
                views.setTextViewText(R.id.widget_mag_aqi, "--")
                views.setTextViewText(R.id.widget_mag_humid_uv, "--")
                applyMagColors(views, palette)
                val (w, h) = getWidgetSizePx(context, widgetId)
                views.setImageViewBitmap(R.id.widget_bg, buildMagBgBitmap(context, palette, w, h))
                views.setBoolean(R.id.widget_container, "setClipToOutline", true)
                views.setInt(R.id.widget_container, "setBackgroundResource", R.drawable.widget_rounded_bg)
                val intent = Intent(context, MainActivity::class.java)
                val pending = PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
                views.setOnClickPendingIntent(R.id.widget_container, pending)
                manager.updateAppWidget(widgetId, views)
            }
        } catch (e: Exception) {
            FileLogger.e(TAG, "updateMagLoading: 渲染异常", e)
        }
    }

    fun updateMagAll(context: Context, weather: WeatherResponse?, cityName: String?) {
        try {
            val manager = AppWidgetManager.getInstance(context)
            val ids = manager.getAppWidgetIds(ComponentName(context, WeatherWidgetMagProvider::class.java))
            if (ids.isEmpty()) return
            val realtime = weather?.result?.realtime
            val daily = weather?.result?.daily
            val skycon = realtime?.skycon
            val isDay = WeatherUtils.isCurrentlyDay(daily)
            val palette = magPalette(skycon, isDay)
            val info = WeatherUtils.getWeatherInfo(skycon)
            val cityText = shortenLocation(cityName ?: "--")
            val descText = if (weather == null) "" else info.description
            val topDescText = if (descText.isBlank()) "" else " · $descText"

            val todayDate = SimpleDateFormat("yyyy-MM-dd", Locale.getDefault()).format(Date())
            val dailyTemps = daily?.temperature
            val todayIdx = dailyTemps?.indexOfFirst { it.date?.startsWith(todayDate) == true }
                ?.takeIf { it >= 0 } ?: 0
            val feels = realtime?.apparent_temperature ?: realtime?.temperature
            val rangeParts = mutableListOf<String>()
            dailyTemps?.getOrNull(todayIdx)?.max?.let { rangeParts.add("高${WeatherUtils.formatTemperature(it)}") }
            dailyTemps?.getOrNull(todayIdx)?.min?.let { rangeParts.add("低${WeatherUtils.formatTemperature(it)}") }
            feels?.let { rangeParts.add("体感${WeatherUtils.formatTemperature(it)}") }
            val rangeText = if (rangeParts.isEmpty()) "--" else rangeParts.joinToString(" · ")

            val gustSpeed = weather?.result?.hourly?.gust
                ?.filter { it.datetime?.startsWith(todayDate) == true }
                ?.mapNotNull { it.value }?.maxOrNull()
                ?: weather?.result?.hourly?.gust?.mapNotNull { it.value }?.maxOrNull()
            val gustLevel = com.skypulse.weather.util.WindText.level(gustSpeed)
            val windText = (getWindDirectionText(realtime?.wind?.direction, realtime?.wind?.speed) +
                if (gustLevel != null) " 阵风${gustLevel}" else "").ifBlank { "--" }

            val aqi = realtime?.air_quality?.aqi?.chn
            val aqiText = when {
                aqi == null -> "--"
                aqi <= 50 -> "优"
                aqi <= 100 -> "良"
                aqi <= 150 -> "轻度"
                aqi <= 200 -> "中度"
                aqi <= 300 -> "重度"
                else -> "严重"
            }
            val huParts = mutableListOf<String>()
            realtime?.humidity?.let { huParts.add("${(it * 100).toInt()}%") }
            realtime?.life_index?.ultraviolet?.desc?.takeIf { it.isNotBlank() }?.let { huParts.add(it) }
            val huText = if (huParts.isEmpty()) "--" else huParts.joinToString(" · ")

            ids.forEach { widgetId ->
                try {
                    val views = RemoteViews(context.packageName, R.layout.widget_mag)
                    views.setTextViewText(R.id.widget_city, cityText)
                    views.setTextViewText(R.id.widget_mag_top_desc, topDescText)
                    views.setTextViewText(R.id.widget_temp, WeatherUtils.formatTemperature(realtime?.temperature))
                    views.setTextViewText(R.id.widget_weather_desc, descText)
                    views.setTextViewText(R.id.widget_temp_range, rangeText)
                    views.setTextViewText(R.id.widget_mag_clothing, magClothingText(feels))
                    views.setTextViewText(R.id.widget_wind, windText)
                    views.setTextViewText(R.id.widget_mag_aqi, aqiText)
                    views.setTextViewText(R.id.widget_mag_humid_uv, huText)
                    applyMagColors(views, palette)
                    val (w, h) = getWidgetSizePx(context, widgetId)
                    views.setImageViewBitmap(R.id.widget_bg, buildMagBgBitmap(context, palette, w, h))
                    views.setBoolean(R.id.widget_container, "setClipToOutline", true)
                    views.setInt(R.id.widget_container, "setBackgroundResource", R.drawable.widget_rounded_bg)
                    val intent = Intent(context, MainActivity::class.java)
                    val pending = PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
                    views.setOnClickPendingIntent(R.id.widget_container, pending)
                    manager.updateAppWidget(widgetId, views)
                } catch (_: Exception) {}
            }
            FileLogger.i(TAG, "updateMagAll: 渲染完成, widgetCount=${ids.size}, skycon=$skycon, isDay=$isDay")
        } catch (e: Exception) {
            FileLogger.e(TAG, "updateMagAll: 渲染异常", e)
        }
    }
}

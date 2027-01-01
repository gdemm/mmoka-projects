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

    // 地址字见 WidgetLocationText：只显示区/县（bf 2027-01-01 定），无区县才回退原名
    private fun shortenLocation(raw: String): String = WidgetLocationText.shorten(raw)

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

    // ===== Square card widget, original style (bf 2027-01-01 clock to TL): blue gradient, clock+date TL, icon TR, temp+location BR =====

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

}

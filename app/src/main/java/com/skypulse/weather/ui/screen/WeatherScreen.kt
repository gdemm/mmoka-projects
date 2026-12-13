package com.skypulse.weather.ui.screen

import android.app.Activity
import androidx.activity.compose.BackHandler
import androidx.compose.animation.*
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearOutSlowInEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.ExperimentalFoundationApi
import android.content.Context
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.Image
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.ExperimentalMaterialApi
import androidx.compose.material.pullrefresh.pullRefresh
import androidx.compose.material.pullrefresh.rememberPullRefreshState
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.unit.IntOffset
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.unit.IntSize
import kotlin.math.roundToInt
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.skypulse.weather.util.skyGradientColorStops
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.hilt.navigation.compose.hiltViewModel
import com.skypulse.weather.data.ThemeMode
import com.skypulse.weather.data.WeatherSettings
import com.skypulse.weather.domain.CitySelectionPolicy
import com.skypulse.weather.model.sortedByPublishTimeDescending
import com.skypulse.weather.util.DayPhase
import com.skypulse.weather.util.WeatherUtils
import com.skypulse.weather.util.RainTipPolicy
import com.skypulse.weather.util.WindTipPolicy
import com.skypulse.weather.ui.components.RadarMapCard
import com.skypulse.weather.ui.components.*
import com.skypulse.weather.ui.theme.*
import com.skypulse.weather.viewmodel.AppScreen
import com.skypulse.weather.viewmodel.CitySearchViewModel
import com.skypulse.weather.viewmodel.RefreshPhase
import com.skypulse.weather.viewmodel.SettingsViewModel
import com.skypulse.weather.viewmodel.WeatherUiState
import com.skypulse.weather.viewmodel.WeatherViewModel
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

val LocalSkipCardAnimation = compositionLocalOf { false }

@OptIn(ExperimentalFoundationApi::class, ExperimentalMaterialApi::class)
internal data class AlertItem(val title: String, val level: String?)

@Composable
fun WeatherScreen(
    viewModel: WeatherViewModel = hiltViewModel(),
    searchViewModel: CitySearchViewModel = hiltViewModel(),
    settingsViewModel: SettingsViewModel = hiltViewModel()
) {
    val uiState by viewModel.uiState.collectAsStateWithLifecycle()
    val refreshPhase by viewModel.refreshPhase.collectAsStateWithLifecycle()
    val isLocating by viewModel.isLocating.collectAsStateWithLifecycle()
    val currentScreen by viewModel.currentScreen.collectAsStateWithLifecycle()
    val savedCities by viewModel.savedCities.collectAsStateWithLifecycle()
    val cityWeatherMap by viewModel.cityWeatherMap.collectAsStateWithLifecycle()
    val searchResults by searchViewModel.searchResults.collectAsStateWithLifecycle()
    val isSearching by searchViewModel.isSearching.collectAsStateWithLifecycle()
    val isSearchActive by searchViewModel.isSearchActive.collectAsStateWithLifecycle()
    val updateState by viewModel.updateState.collectAsStateWithLifecycle()
    val selectedAlertIndex by viewModel.selectedAlertIndex.collectAsStateWithLifecycle()
    val selectedCityId by viewModel.selectedCityId.collectAsStateWithLifecycle()
    val onboardingReady by viewModel.onboardingReady.collectAsStateWithLifecycle()
    val settings by settingsViewModel.settings.collectAsStateWithLifecycle()
    val isPremium by settingsViewModel.isPremium.collectAsStateWithLifecycle()
    var showMembershipDialog by remember { mutableStateOf(false) }
    // 免费用户定位名称截断到区/县级（取空格前第一段）
    val effectiveLocationName by remember {
        derivedStateOf {
            val fullName = when (val s = uiState) {
                is WeatherUiState.Success -> s.locationName
                else -> ""
            }
            if (isPremium || fullName.isBlank()) fullName
            else fullName.split(Regex("\\s+")).firstOrNull()?.takeIf { it.isNotBlank() } ?: fullName
        }
    }

    // 会员城市过滤：免费用户只展示定位城市
    val effectiveCities by remember {
        derivedStateOf {
            if (isPremium) savedCities else savedCities.filter { it.isCurrentLocation }
        }
    }

    val currentCityIndex by remember {
        derivedStateOf {
            CitySelectionPolicy.currentIndex(effectiveCities, selectedCityId)
        }
    }

    var previousScreen by remember { mutableStateOf(currentScreen) }
    val justEnteredCityDetail = remember { mutableStateOf(true) }
    LaunchedEffect(currentScreen) {
        if (currentScreen == AppScreen.CityDetail && previousScreen != AppScreen.CityDetail) {
            justEnteredCityDetail.value = true
            delay(600)
            justEnteredCityDetail.value = false
        }
        previousScreen = currentScreen
    }

    val showOnboarding by viewModel.showOnboarding.collectAsStateWithLifecycle()
    var allPermissionsHandled by rememberSaveable { mutableStateOf(false) }
    var homeBootstrapStarted by rememberSaveable { mutableStateOf(false) }

    var backgroundTimestamp by remember { mutableLongStateOf(0L) }
    var skipLifecycleCardAnimation by remember { mutableStateOf(false) }
    val lifecycleAnimationScope = rememberCoroutineScope()
    val lifecycleOwner = LocalLifecycleOwner.current
    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_PAUSE -> backgroundTimestamp = System.currentTimeMillis()
                Lifecycle.Event.ON_RESUME -> {
                    if (backgroundTimestamp > 0L) {
                        skipLifecycleCardAnimation = true
                        lifecycleAnimationScope.launch {
                            delay(SkyPulseDesignSystem.Motion.lifecycleSkipMillis)
                            skipLifecycleCardAnimation = false
                        }
                        viewModel.onResume()
                        backgroundTimestamp = 0L
                    }
                }
                else -> {}
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    LaunchedEffect(onboardingReady, allPermissionsHandled) {
        if (!onboardingReady || homeBootstrapStarted) return@LaunchedEffect
        if (showOnboarding) {
            if (!allPermissionsHandled) return@LaunchedEffect
            viewModel.completeOnboarding()
        }
        homeBootstrapStarted = true
        viewModel.ensureCurrentLocationCitySync()
        viewModel.fetchWeather()
    }

    val realSkycon = when (val s = uiState) {
        is WeatherUiState.Success -> s.weather.result?.realtime?.skycon
        else -> null
    }
    val daily = when (val s = uiState) {
        is WeatherUiState.Success -> s.weather.result?.daily
        else -> null
    }
    // 开发者选项 - 天气背景调试：仅在开发者选项开启且选中预设时，
    // 强制覆盖当前展示城市的主题/天气/配色
    val debugPreset = if (settings.developerModeEnabled) settings.debugWeatherPreset else null
    val skycon = debugPreset?.skycon ?: realSkycon
    // 昼夜相位：调试预设显式指定（清晨/傍晚）或按预设昼夜推导（正午=DAY/夜晚=NIGHT）；
    // 否则按真实日出日落时刻计算，晴天/多云在日出日落 ±1h 自动切清晨/傍晚主题
    val phase = debugPreset?.let { it.phase ?: (if (it.isDay) DayPhase.DAY else DayPhase.NIGHT) }
        ?: WeatherUtils.getDayPhase(daily)
    // 实时风数据（驱动粒子动画：雨丝倾斜、云层漂移方向）
    val wind = when (val s = uiState) {
        is WeatherUiState.Success -> s.weather.result?.realtime?.wind?.let { w ->
            val speed = w.speed
            val direction = w.direction
            if (speed != null && direction != null) {
                WindInfo(speedKmh = speed.toFloat(), directionDeg = direction.toFloat())
            } else {
                null
            }
        }
        else -> null
    }
    val isDay = phase != DayPhase.NIGHT
    val weatherTheme = remember(skycon, isDay, phase) {
        WeatherUtils.getWeatherTheme(skycon, isDay, phase)
    }

    BackHandler(enabled = currentScreen != AppScreen.CityDetail) {
        searchViewModel.clearSearchResults()
        viewModel.navigateBack()
    }

    // 主页沉浸天空恒用浅色图标；次级页面跟随深浅色主题（浅色主题深色图标，深色主题浅色图标）
    val isSystemDark = isSystemInDarkTheme()
    val resolvedDark = when (settings.themeMode) {
        ThemeMode.DARK -> true
        ThemeMode.LIGHT -> false
        ThemeMode.SYSTEM -> isSystemDark
    }
    SetLightStatusBarEffect(lightStatusBar = currentScreen != AppScreen.CityDetail && !resolvedDark)

    if (!onboardingReady) {
        LoadingShimmer(
            modifier = Modifier.fillMaxSize().statusBarsPadding()
        )
        return
    }

    if (showOnboarding && !allPermissionsHandled) {
        val context = LocalContext.current
        PermissionOnboardingScreen(
            onFinished = { allPermissionsHandled = true },
            onPermissionDenied = {
                (context as? Activity)?.finish()
            }
        )
        return
    }

    // 次级页面（城市管理/预警详情/设置）深浅色配色，主页与小组件不受影响
    val secondaryPageColors = if (resolvedDark) SecondaryPageDarkColors else SecondaryPageLightColors

    CompositionLocalProvider(
        LocalWeatherTheme provides weatherTheme,
        LocalSecondaryPageTheme provides secondaryPageColors
    ) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(currentScreen.screenBackgroundBrush(weatherTheme, secondaryPageColors.background))
        ) {
            AnimatedContent(
                targetState = currentScreen,
                modifier = Modifier.fillMaxSize(),
                transitionSpec = { skyPulseScreenTransition() },
                label = "screen_transition"
            ) { targetScreen ->
                when (targetScreen) {
            AppScreen.CityList -> {
                CityListScreen(
                    cities = savedCities,
                    cityWeatherMap = cityWeatherMap,
                    searchResults = searchResults,
                    isSearching = isSearching,
                    isSearchActive = isSearchActive,
                    onCityClick = { cityId -> viewModel.navigateToCityDetail(cityId) },
                    onAddCity = { result -> viewModel.addCity(result.name, result.longitude, result.latitude) },
                    onRemoveCity = { cityId -> viewModel.removeCity(cityId) },
                    onSearch = { query -> searchViewModel.searchCities(query) },
                    onClearSearch = { searchViewModel.clearSearchResults() },
                    onBack = {
                        searchViewModel.clearSearchResults()
                        viewModel.navigateBack()
                    }
                )
            }

            AppScreen.CityDetail -> {
                if (showMembershipDialog) {
                    MembershipDialog(
                        onDismiss = { showMembershipDialog = false },
                        onActivate = { code -> settingsViewModel.activateCode(code) },
                        deviceId = settingsViewModel.getDeviceId()
                    )
                }
                WeatherBackground(
                    skycon = skycon,
                    daily = daily,
                    wind = wind,
                    phase = phase
                ) {
                    Box(modifier = Modifier.fillMaxSize()) {
                        when (val state = uiState) {
                            is WeatherUiState.Loading -> {
                                var loadingTooLong by remember { mutableStateOf(false) }
                                LaunchedEffect(Unit) {
                                    kotlinx.coroutines.delay(10_000)
                                    loadingTooLong = true
                                }
                                if (!loadingTooLong) {
                                    LoadingShimmer(
                                        modifier = Modifier.fillMaxSize().statusBarsPadding()
                                    )
                                } else {
                                    Column(
                                        modifier = Modifier
                                            .fillMaxSize()
                                            .statusBarsPadding()
                                            .padding(24.dp),
                                        horizontalAlignment = Alignment.CenterHorizontally,
                                        verticalArrangement = Arrangement.Center
                                    ) {
                                        LocationHeader(
                                            locationName = "还没拿到天气",
                                            isLocating = false,
                                            refreshPhase = RefreshPhase.Idle,
                                            onListClick = { viewModel.navigateToCityList() },
                                            onSettingsClick = { viewModel.navigateToSettings() }
                                        )
                                        Spacer(modifier = Modifier.weight(1f))
                                        Text(
                                            text = "请点右上角设置 → 数据源 → 彩云天气 Token 填入你的 Token，并允许定位，然后点重试。",
                                            style = MaterialTheme.typography.bodyLarge,
                                            color = TextPrimary,
                                            textAlign = TextAlign.Center
                                        )
                                        Spacer(modifier = Modifier.height(16.dp))
                                        Button(
                                            onClick = {
                                                loadingTooLong = false
                                                viewModel.fetchWeather()
                                            },
                                            shape = RoundedCornerShape(12.dp)
                                        ) {
                                            Text("重试")
                                        }
                                        Spacer(modifier = Modifier.weight(1f))
                                    }
                                }
                            }
                            is WeatherUiState.Success -> {
                                val pagerState = rememberPagerState(
                                    initialPage = currentCityIndex,
                                    pageCount = { effectiveCities.size }
                                )

                                // Sync from ViewModel selection to PagerState
                                LaunchedEffect(selectedCityId, effectiveCities) {
                                    val targetIndex = effectiveCities.indexOfFirst { it.id == selectedCityId }
                                    if (targetIndex >= 0 && targetIndex != pagerState.currentPage) {
                                        pagerState.scrollToPage(targetIndex)
                                    }
                                }

                                // Sync from PagerState swiping to ViewModel
                                LaunchedEffect(pagerState.currentPage) {
                                    if (pagerState.currentPage < effectiveCities.size) {
                                        val targetCity = effectiveCities[pagerState.currentPage]
                                        if (targetCity.id != selectedCityId) {
                                            viewModel.navigateToCityDetail(targetCity.id)
                                        }
                                    }
                                }

                                val scrollStates = remember { mutableStateMapOf<String, ScrollState>() }
                                val activeCityId = effectiveCities.getOrNull(pagerState.currentPage)?.id ?: "current_location"
                                val activeScrollState = scrollStates[activeCityId]
                                val isScrolled by remember(activeScrollState) {
                                    derivedStateOf { (activeScrollState?.value ?: 0) > 0 }
                                }
                                var cityPagerScrollEnabled by remember { mutableStateOf(true) }
                                val setCityPagerScrollEnabled = remember {
                                    { enabled: Boolean -> cityPagerScrollEnabled = enabled }
                                }

                                // 全屏天气场景铺在最外层：含状态栏与标题区，整页一个连续场景，
                                // 不再在标题区下方出现分界横带（用户 2026-12-09：顶部改回老版统一颜色）
                                val sceneCtx = LocalContext.current
                                val sceneFxDemo = remember(sceneCtx) {
                                    runCatching { sceneCtx.getSharedPreferences("fx_demo", Context.MODE_PRIVATE) }.getOrNull()
                                }
                                val outerSceneSkycon = debugPreset?.skycon ?: sceneFxDemo?.getString("skycon", null) ?: state.weather.result?.realtime?.skycon
                                Box(modifier = Modifier.fillMaxSize()) {
                                    WeatherSceneFx(
                                        mode = sceneFxMode(outerSceneSkycon),
                                        level = sceneFxLevel(outerSceneSkycon),
                                        modifier = Modifier.matchParentSize()
                                    )

                                Column(
                                    modifier = Modifier
                                        .fillMaxSize()
                                        .statusBarsPadding()
                                ) {
                                    Spacer(modifier = Modifier.height(12.dp))

                                    LocationHeader(
                                        locationName = effectiveLocationName,
                                        isLocating = isLocating,
                                        refreshPhase = refreshPhase,
                                        onListClick = if (isPremium) {
                                            { viewModel.navigateToCityList() }
                                        } else {
                                            null
                                        },
                                        onSettingsClick = { viewModel.navigateToSettings() }
                                    )

                                    CityDotBar(
                                        cityCount = effectiveCities.size,
                                        currentIndex = pagerState.currentPage,
                                        isScrolled = isScrolled
                                    )

                                    CompositionLocalProvider(
                                        LocalCityPagerScrollEnabled provides setCityPagerScrollEnabled,
                                        LocalSkipCardAnimation provides (
                                            pagerState.isScrollInProgress ||
                                                justEnteredCityDetail.value ||
                                                skipLifecycleCardAnimation
                                            )
                                    ) {
                                        Box(modifier = Modifier.fillMaxSize()) {
                                        HorizontalPager(
                                            state = pagerState,
                                            modifier = Modifier.fillMaxSize(),
                                            userScrollEnabled = cityPagerScrollEnabled && isPremium,
                                            key = { page -> effectiveCities.getOrNull(page)?.id ?: page.toString() }
                                        ) { page ->
                                            val city = effectiveCities.getOrNull(page)
                                            val contentState = remember(city, cityWeatherMap, effectiveLocationName) {
                                                val weather = city?.let { cityWeatherMap[it.id]?.weather }
                                                if (city != null && weather != null) {
                                                    WeatherUiState.Success(
                                                        weather = weather,
                                                        locationName = if (city.isCurrentLocation) effectiveLocationName else city.name
                                                    )
                                                } else {
                                                    null
                                                }
                                            }
                                            // 收藏状态：定位城市看是否已收藏，克隆城市看是否接近定位城市
                                            val isBookmarked = remember(city, savedCities) {
                                                if (city?.isCurrentLocation == true) {
                                                    viewModel.isCurrentLocationBookmarked
                                                } else if (city != null) {
                                                    viewModel.isBookmarkedCity(city)
                                                } else {
                                                    false
                                                }
                                            }
                                            val showBookmarkBtn = remember(city, isPremium, isBookmarked) {
                                                isPremium && (
                                                    (city?.isCurrentLocation == true && !isBookmarked) ||
                                                    (city?.isCurrentLocation != true && isBookmarked)
                                                )
                                            }
                                            val pageScrollState = scrollStates.getOrPut(city?.id ?: "current_location") { ScrollState(0) }
                                            if (contentState != null) {
                                                WeatherContentBody(
                                                    state = contentState,
                                                    scrollState = pageScrollState,
                                                    settings = settings,
                                                    isPremium = isPremium,
                                                    debugSkycon = debugPreset?.skycon,
                                                    onRefresh = { viewModel.refresh() },
                                                    onAlertClick = { viewModel.navigateToAlertDetail(0) },
                                                    showBookmark = showBookmarkBtn,
                                                    isBookmarked = isBookmarked,
                                                    onBookmarkClick = {
                                                        if (isPremium) {
                                                            if (city?.isCurrentLocation == true) {
                                                                viewModel.bookmarkCurrentLocation()
                                                            } else if (city != null) {
                                                                // 取消收藏：先回到定位城市，再删除
                                                                val currentLocCity = savedCities.firstOrNull { it.isCurrentLocation }
                                                                if (currentLocCity != null) {
                                                                    viewModel.navigateToCityDetail(currentLocCity.id)
                                                                }
                                                                viewModel.removeCity(city.id)
                                                            }
                                                        } else {
                                                            showMembershipDialog = true
                                                        }
                                                    },
                                                    onRadarClick = { viewModel.navigateToRadarMap() }
                                                )
                                            } else {
                                                LoadingShimmer(modifier = Modifier.fillMaxSize())
                                            }
                                        }
                                        }
                                    }
                                }
                                }
                            }
                            is WeatherUiState.Error -> {
                                Column(
                                    modifier = Modifier
                                        .fillMaxSize()
                                        .statusBarsPadding()
                                        .padding(24.dp),
                                    horizontalAlignment = Alignment.CenterHorizontally,
                                    verticalArrangement = Arrangement.Center
                                ) {
                                    LocationHeader(
                                        locationName = "加载失败",
                                        isLocating = false,
                                        refreshPhase = RefreshPhase.Idle,
                                        onListClick = { viewModel.navigateToCityList() },
                                        onSettingsClick = { viewModel.navigateToSettings() }
                                    )
                                    Spacer(modifier = Modifier.weight(1f))
                                    Text(
                                        text = state.message,
                                        style = MaterialTheme.typography.bodyLarge,
                                        color = TextPrimary,
                                        textAlign = TextAlign.Center
                                    )
                                    Spacer(modifier = Modifier.height(16.dp))
                                    Button(
                                        onClick = { viewModel.fetchWeather() },
                                        shape = RoundedCornerShape(12.dp)
                                    ) {
                                        Text("重试定位")
                                    }
                                    Spacer(modifier = Modifier.weight(1f))
                                }
                            }
                        }
                    }
                }
            }

            AppScreen.Settings -> {
                SettingsScreen(
                    onBack = { viewModel.navigateBack() },
                    onCheckUpdate = { viewModel.checkForUpdates() },
                    updateState = updateState,
                    onClearUpdateState = { viewModel.clearUpdateState() },
                    settings = settings,
                    onRainAlertChange = { settingsViewModel.setRainAlert(it) },
                    onWarningAlertChange = { settingsViewModel.setWarningAlert(it) },
                    onTempChangeAlertChange = { settingsViewModel.setTempChangeAlert(it) },
                    onWindAlertChange = { settingsViewModel.setWindAlert(it) },
                    onTyphoonAlertChange = { settingsViewModel.setTyphoonAlert(it) },
                    onShowHourlyAqiChange = { settingsViewModel.setShowHourlyAqi(it) },
                    onShowHourlyUvChange = { settingsViewModel.setShowHourlyUv(it) },
                    onShowHourlyWindChange = { settingsViewModel.setShowHourlyWind(it) },
                    onShowHourlyWindGustChange = { settingsViewModel.setShowHourlyWindGust(it) },
                    onShowCardDetailChange = { settingsViewModel.setShowCardDetail(it) },
                    onShowCardSunriseSunsetChange = { settingsViewModel.setShowCardSunriseSunset(it) },
                    onShowCardMinutelyChange = { settingsViewModel.setShowCardMinutely(it) },
                    onShowCardTyphoonChange = { settingsViewModel.setShowCardTyphoon(it) },
                    onThemeModeChange = { settingsViewModel.setThemeMode(it) },
                    onCapsuleEnabledChange = { settingsViewModel.setCapsuleEnabled(it) },
                    onWindCapsuleEnabledChange = { settingsViewModel.setWindCapsuleEnabled(it) },
                    onWindCapsuleMinLevelChange = { settingsViewModel.setWindCapsuleMinLevel(it) },
                    onVersionDoubleTap = { settingsViewModel.onVersionDoubleTap() },
                    onDeveloperModeToggle = { settingsViewModel.setDeveloperModeEnabled(it) },
                    onDebugWeatherPresetChange = { settingsViewModel.setDebugWeatherPreset(it) },
                    isPremium = isPremium,
                    activatedAt = settingsViewModel.getActivatedAt(),
                    deviceId = settingsViewModel.getDeviceId(),
                    onActivateCode = { code -> settingsViewModel.activateCode(code) }
                )
            }

            AppScreen.AlertDetail -> {
                val contents = when (val s = uiState) {
                    is WeatherUiState.Success -> s.weather.result?.alert?.content.orEmpty().sortedByPublishTimeDescending()
                    else -> emptyList()
                }
                AlertDetailScreen(
                    alerts = contents,
                    initialSelectedIndex = selectedAlertIndex,
                    onBack = { viewModel.navigateBack() }
                )
            }

            AppScreen.RadarMap -> {
                val currentCity = remember {
                    savedCities.find { it.id == selectedCityId }
                        ?: savedCities.firstOrNull { it.isCurrentLocation }
                        ?: savedCities.firstOrNull()
                }
                RadarMapScreen(
                    latitude = currentCity?.latitude,
                    longitude = currentCity?.longitude,
                    locationName = effectiveLocationName,
                    onBack = { viewModel.navigateBack() }
                )
            }
        }
        }
        }
    }
}

private fun dampedPullOffsetPx(
    progress: Float,
    maxOffsetPx: Float
): Float {
    val clampedProgress = progress.coerceAtLeast(0f)
    if (clampedProgress <= 1f) {
        return maxOffsetPx * 0.72f * clampedProgress
    }

    val extraProgress = (clampedProgress - 1f).coerceAtMost(2f)
    val dampedExtra = 1f - kotlin.math.exp(-extraProgress * 1.35f)
    return (maxOffsetPx * 0.72f + maxOffsetPx * 0.28f * dampedExtra)
        .coerceAtMost(maxOffsetPx)
}

private fun AnimatedContentTransitionScope<AppScreen>.skyPulseScreenTransition(): ContentTransform {
    // 台风路径是持续重绘的 WebView 全屏地图：过渡动画中的缩放/位移会强制 WebView
    // 走分层合成，且动画期间页面仍在重绘，极易掉帧。这里仅用淡入淡出，接近浏览器体验。
    if (initialState == AppScreen.RadarMap || targetState == AppScreen.RadarMap) {
        return (fadeIn(animationSpec = tween(durationMillis = 250, easing = FastOutSlowInEasing)) togetherWith
            fadeOut(animationSpec = tween(durationMillis = 200, easing = FastOutSlowInEasing))) using
            SizeTransform(clip = false)
    }
    val direction = if (targetState.screenOrder >= initialState.screenOrder) 1 else -1
    val enterSpec = tween<IntOffset>(durationMillis = 300, easing = FastOutSlowInEasing)
    val exitSpec = tween<IntOffset>(durationMillis = 260, easing = FastOutSlowInEasing)
    val fadeInSpec = tween<Float>(durationMillis = 220, delayMillis = 40, easing = FastOutSlowInEasing)
    val fadeOutSpec = tween<Float>(durationMillis = 140, easing = FastOutSlowInEasing)
    val scaleSpec = tween<Float>(durationMillis = 300, easing = FastOutSlowInEasing)

    return (slideInHorizontally(animationSpec = enterSpec) { width -> direction * width / 8 } +
        fadeIn(animationSpec = fadeInSpec) +
        scaleIn(initialScale = 0.985f, animationSpec = scaleSpec)) togetherWith
        (slideOutHorizontally(animationSpec = exitSpec) { width -> -direction * width / 16 } +
            fadeOut(animationSpec = fadeOutSpec) +
            scaleOut(targetScale = 0.995f, animationSpec = scaleSpec)) using
        SizeTransform(clip = true)
}

private fun AppScreen.screenBackgroundBrush(weatherTheme: WeatherTheme, secondaryBackground: Color): Brush {
    return when (this) {
        AppScreen.CityDetail -> Brush.verticalGradient(colorStops = *skyGradientColorStops(weatherTheme.backgroundGradient))
        AppScreen.CityList,
        AppScreen.Settings,
        AppScreen.AlertDetail,
        AppScreen.RadarMap -> Brush.verticalGradient(listOf(secondaryBackground, secondaryBackground))
    }
}

private val AppScreen.screenOrder: Int
    get() = when (this) {
        AppScreen.CityList -> -1
        AppScreen.CityDetail -> 0
        AppScreen.Settings -> 1
        AppScreen.AlertDetail -> 1
        AppScreen.RadarMap -> 1
    }

// ==================== Helper Composables ====================

@Composable
private fun CityDotBar(
    cityCount: Int,
    currentIndex: Int,
    isScrolled: Boolean = false,
    modifier: Modifier = Modifier
) {
    val dotsAlpha = animateFloatAsState(
        targetValue = if (isScrolled) 0f else 1f,
        animationSpec = tween(durationMillis = 200),
        label = "dotsAlpha"
    )
    Box(
        modifier = modifier
            .fillMaxWidth()
            .height(8.dp)
    ) {
        if (cityCount > 1) {
            val dotColor = TextPrimary.copy(alpha = 0.5f)
            val activeDotColor = TextPrimary
            val dotRadius = 2.5.dp
            Row(
                modifier = Modifier
                    .align(Alignment.BottomStart)
                    .padding(start = 26.dp)
                    .alpha(dotsAlpha.value),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                for (i in 0 until cityCount) {
                    val isActive = i == currentIndex
                    Canvas(
                        modifier = Modifier
                            .size(dotRadius * 2)
                            .alpha(if (isActive) 1f else 0.5f)
                    ) {
                        drawCircle(
                            color = if (isActive) activeDotColor else dotColor,
                            radius = dotRadius.toPx()
                        )
                    }
                }
            }
        }
    }
}

@Composable
@OptIn(ExperimentalMaterialApi::class)
private fun WeatherContentBody(
    state: WeatherUiState.Success,
    scrollState: ScrollState,
    settings: WeatherSettings,
    isPremium: Boolean = true,
    debugSkycon: String? = null,
    onRefresh: () -> Unit = {},
    onAlertClick: (Int) -> Unit = {},
    showBookmark: Boolean = false,
    isBookmarked: Boolean = false,
    onBookmarkClick: () -> Unit = {},
    onRadarClick: () -> Unit = {}
) {
    val result = state.weather.result
    val realtime = result?.realtime
    val todayTemp = WeatherUtils.todayTemperature(result?.daily)
    val alertContents = remember(result?.alert?.content) {
        result?.alert?.content.orEmpty().sortedByPublishTimeDescending()
    }
    val alerts = alertContents.mapNotNull { content ->
        val title = content.title
            ?.replace(Regex("\\[.*?\\]"), "")
            ?.replace(Regex("^.*(?:\u53D1\u5E03|\u53D8\u66F4|\u89E3\u9664|\u7EE7\u7EED|\u66F4\u65B0)"), "")
            ?.replace(Regex("\u9884\u8B66.*$"), "\u9884\u8B66")
            ?.trim()
        if (!title.isNullOrBlank()) AlertItem(title, content.level) else null
    }

    // 短时降水提醒卡：未来 2 小时有降水时在信息流里显示一张卡（不弹窗）。
    // 优先用分钟级数据；该通道无数据时用逐小时数据兜底。
    val rainTip = remember(result?.minutely, result?.hourly, realtime?.skycon) {
        RainTipPolicy.evaluate(result?.minutely, realtime?.skycon)
            ?: RainTipPolicy.evaluateFallback(result?.hourly, result?.minutely?.description, realtime?.skycon)
    }
    var minutelyCardOffsetY by remember { mutableStateOf(0) }
    var rainTipCardOffsetY by remember { mutableStateOf(0) }
    var capsuleOffset by remember { mutableStateOf(IntOffset.Zero) }
    var capsuleBoxSize by remember { mutableStateOf(IntSize.Zero) }
    var capsuleSize by remember { mutableStateOf(IntSize.Zero) }
    val capsuleScope = rememberCoroutineScope()
    // 照参考视频：下滑超过一小段后胶囊收缩成图标小药丸，滑回顶部重新展开
    val capsuleCollapsed by remember { derivedStateOf { scrollState.value > 140 } }
    // 特效演示开关（仅 CI 截图用）：fx_demo 偏好可强制指定 skycon / 结冰霜效；
    // 平时该偏好不存在，对正常使用没有任何影响
    val bodyCtx = LocalContext.current
    val fxDemo = remember(bodyCtx) {
        runCatching { bodyCtx.getSharedPreferences("fx_demo", Context.MODE_PRIVATE) }.getOrNull()
    }
    val demoSkycon = fxDemo?.getString("skycon", null)
    val demoIce = fxDemo?.getBoolean("ice", false) == true
    val fxSkycon = debugSkycon ?: demoSkycon ?: realtime?.skycon

    // 积雪/冰冻特效（用户 2026-12-13 定）：当前或短时预报有雪就显示，
    // 像短时降水弹窗那样——不必正在下雪；预报没雪不显示。
    fun snowLevelOf(sc: String?): Int = when {
        sc?.contains("HEAVY_SNOW") == true || sc?.contains("STORM_SNOW") == true -> 3
        sc?.contains("MODERATE_SNOW") == true -> 2
        sc?.contains("LIGHT_SNOW") == true -> 1
        sc?.contains("SNOW") == true -> 2
        sc?.contains("SLEET") == true -> 1
        else -> 0
    }
    // 短时预报有雪：短时降水提醒文案带雪，或未来 6 小时逐小时预报有雪/雨夹雪
    val forecastSnowLevel = maxOf(
        if (rainTip?.message?.contains("雪") == true) 1 else 0,
        result?.hourly?.skycon.orEmpty().take(6).maxOfOrNull { snowLevelOf(it.value) } ?: 0
    )
    val snowCapLevel = maxOf(snowLevelOf(fxSkycon), forecastSnowLevel)

    // 防风提醒并入同一个悬浮胶囊（不再单独浮一个，避免两个胶囊重叠）
    val windTip = remember(result?.hourly, settings.capsuleEnabled, settings.windCapsuleEnabled, settings.windCapsuleMinLevel) {
        if (settings.capsuleEnabled && settings.windCapsuleEnabled) WindTipPolicy.evaluate(result?.hourly, settings.windCapsuleMinLevel) else null
    }
    var showWindDetail by remember { mutableStateOf(false) }

    // 悬浮胶囊：降水/预警(可多条)/防风合并成一个，轮换显示
    val capsulePrecipNow = realtime?.skycon?.let { sc ->
        sc.contains("RAIN") || sc.contains("SNOW") || sc.contains("SLEET") || sc.contains("HAIL")
    } == true || (realtime?.precipitation?.local?.intensity ?: 0.0) > 0.0
    data class CapsuleItem(val text: String, val iconType: String?, val tone: CapsuleTone, val kind: String, val alertIndex: Int = -1)
    val capsuleItems = if (!settings.capsuleEnabled) emptyList() else buildList {
        if (capsulePrecipNow) {
            add(CapsuleItem(
                text = when {
                    realtime?.skycon?.contains("SNOW") == true -> "正在降雪"
                    realtime?.skycon?.contains("SLEET") == true -> "正在下雨夹雪"
                    realtime?.skycon?.contains("HAIL") == true -> "正在下冰雹"
                    else -> "正在下雨"
                },
                iconType = WeatherUtils.getWeatherInfo(realtime?.skycon, java.time.LocalTime.now().hour).icon,
                tone = when {
                    realtime?.skycon?.contains("SNOW") == true -> CapsuleTone.SNOW
                    realtime?.skycon?.contains("SLEET") == true -> CapsuleTone.SLEET
                    realtime?.skycon?.contains("HAIL") == true -> CapsuleTone.SLEET
                    else -> CapsuleTone.RAIN
                },
                kind = "precip"
            ))
        } else if (rainTip != null) {
            add(CapsuleItem(
                text = when {
                    rainTip.message.contains("雨夹雪") -> "即将下雨夹雪"
                    rainTip.message.contains("雪") -> "即将降雪"
                    else -> "即将下雨"
                },
                iconType = WeatherUtils.getWeatherInfo(
                    when {
                        rainTip.message.contains("雨夹雪") -> "SLEET"
                        rainTip.message.contains("雪") -> "LIGHT_SNOW"
                        else -> "LIGHT_RAIN"
                    },
                    java.time.LocalTime.now().hour
                ).icon,
                tone = when {
                    rainTip.message.contains("雨夹雪") -> CapsuleTone.SLEET
                    rainTip.message.contains("雪") -> CapsuleTone.SNOW
                    else -> CapsuleTone.RAIN
                },
                kind = "rain"
            ))
        }
        alerts.forEachIndexed { index, alert ->
            add(CapsuleItem(
                text = alert.title,
                iconType = null,
                tone = when {
                    alert.title.contains("红色") || alert.level?.contains("红") == true -> CapsuleTone.ALERT_RED
                    alert.title.contains("橙色") || alert.level?.contains("橙") == true -> CapsuleTone.ALERT_ORANGE
                    alert.title.contains("黄色") || alert.level?.contains("黄") == true -> CapsuleTone.ALERT_YELLOW
                    alert.title.contains("蓝色") || alert.level?.contains("蓝") == true -> CapsuleTone.ALERT_BLUE
                    else -> CapsuleTone.ALERT
                },
                kind = "alert",
                alertIndex = index
            ))
        }
        if (windTip != null) {
            add(CapsuleItem(text = windTip.short, iconType = "wind", tone = CapsuleTone.WIND, kind = "wind"))
        }
    }
    var capsuleIndex by remember(capsuleItems.map { it.text }) { mutableStateOf(0) }
    LaunchedEffect(capsuleItems.size) {
        while (capsuleItems.size > 1) {
            kotlinx.coroutines.delay(4000)
            capsuleIndex = (capsuleIndex + 1) % capsuleItems.size
        }
    }
    val capsuleItem = capsuleItems.getOrNull(capsuleIndex % maxOf(1, capsuleItems.size))
    // 冰冻霜效与积雪统一：当前或短时预报有雪才出现，预报没雪不显示；
    // 结冰预警本身不再触发。demoIce 仅 CI 截图演示。
    // 用户 2026-12-13 定滚动行为：向上滑动离开第一屏（顶部）特效消失，
    // 回到顶部恢复（与胶囊收缩同一阈值）。
    val effectsVisible = !capsuleCollapsed
    val frostOn = (snowCapLevel > 0 || demoIce) && effectsVisible
    val visibleSnowCapLevel = if (effectsVisible) snowCapLevel else 0

    val haptic = LocalHapticFeedback.current
    val pullRefreshState = rememberPullRefreshState(
        refreshing = false,
        onRefresh = onRefresh
    )
    val maxPullOffsetPx = with(LocalDensity.current) { 40.dp.toPx() }
    val pullOffsetPx = dampedPullOffsetPx(
        progress = pullRefreshState.progress,
        maxOffsetPx = maxPullOffsetPx
    )
    val displayedPullOffsetPx = remember { Animatable(0f) }

    LaunchedEffect(pullOffsetPx) {
        val currentOffset = displayedPullOffsetPx.value
        if (pullOffsetPx >= currentOffset) {
            displayedPullOffsetPx.snapTo(pullOffsetPx)
        } else {
            displayedPullOffsetPx.animateTo(
                targetValue = pullOffsetPx,
                animationSpec = tween(
                    durationMillis = 260,
                    easing = LinearOutSlowInEasing
                )
            )
        }
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .pullRefresh(pullRefreshState)
    ) {
        // 天气场景已移到最外层铺满整屏（见 CityDetail 分支），这里不再重复绘制
        CompositionLocalProvider(LocalSnowCap provides visibleSnowCapLevel) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .navigationBarsPadding()
                .verticalScroll(scrollState)
                .graphicsLayer { translationY = displayedPullOffsetPx.value }
        ) {
            // 原版预警条已去掉：预警统一走悬浮胶囊（点胶囊打开详情）。
            // 这一行只保留收藏按钮（需要时才出现）。
            if (showBookmark) {
                Row(
                    modifier = Modifier.fillMaxWidth().height(36.dp),
                    horizontalArrangement = Arrangement.End,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    BookmarkBanner(isBookmarked = isBookmarked, onClick = onBookmarkClick)
                }
            }

            CurrentWeather(
                realtime = realtime,
                todayHigh = todayTemp?.max,
                todayLow = todayTemp?.min,
                skyconOverride = fxSkycon
            )

            Spacer(modifier = Modifier.height(32.dp))

            val minutelyData = result?.minutely?.precipitation_2h
            val showMinutely = !minutelyData.isNullOrEmpty() && minutelyData.any { it != 0.0 }

            if (rainTip != null && settings.showCardMinutely) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = SkyPulseDesignSystem.Spacing.screenHorizontal)
                ) {
                    RainTipCard(
                        info = rainTip,
                        frost = frostOn,
                        modifier = Modifier
                            .fillMaxWidth()
                            .onGloballyPositioned {
                                val parentCoords = it.parentLayoutCoordinates
                                if (parentCoords != null) {
                                    rainTipCardOffsetY = parentCoords.localPositionOf(it, Offset.Zero).y.toInt()
                                }
                            }
                    )
                }
                Spacer(modifier = Modifier.height(SkyPulseDesignSystem.Spacing.sectionGap))
            }

            if (isPremium && settings.showCardMinutely && showMinutely) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = SkyPulseDesignSystem.Spacing.screenHorizontal)
                ) {
                    MinutelyPrecipitationCard(
                        minutely = result?.minutely,
                        frost = frostOn,
                        modifier = Modifier
                            .fillMaxWidth()
                            .onGloballyPositioned {
                            // Compose UI 1.7 没有 positionInParent()（1.8 才加），用 parentLayoutCoordinates + localPositionOf 等价实现
                            val parentCoords = it.parentLayoutCoordinates
                            if (parentCoords != null) {
                                minutelyCardOffsetY = parentCoords.localPositionOf(it, Offset.Zero).y.toInt()
                            }
                        }
                    )
                }
                Spacer(modifier = Modifier.height(SkyPulseDesignSystem.Spacing.sectionGap))
            }

            // 天气要点（如「小雪，今天凌晨…雪停」）放在短时降水卡下面
            result?.forecastKeypoint?.let { keypoint ->
                GlassCard(modifier = Modifier.padding(horizontal = SkyPulseDesignSystem.Spacing.screenHorizontal), frost = frostOn) {
                    Text(
                        text = keypoint,
                        style = MaterialTheme.typography.bodyMedium,
                        color = TextSecondary,
                        modifier = Modifier.padding(16.dp)
                    )
                }
                Spacer(modifier = Modifier.height(SkyPulseDesignSystem.Spacing.sectionGap))
            }

            HourlyForecastCard(
                hourly = result?.hourly,
                frost = frostOn,
                showAqi = isPremium && settings.showHourlyAqi,
                showUv = isPremium && settings.showHourlyUv,
                showWind = isPremium && settings.showHourlyWind,
                showWindGust = isPremium && settings.showHourlyWindGust,
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = SkyPulseDesignSystem.Spacing.screenHorizontal)
            )

            Spacer(modifier = Modifier.height(SkyPulseDesignSystem.Spacing.sectionGap))

            DailyForecastCard(
                daily = result?.daily,
                isPremium = isPremium,
                hourlyGust = result?.hourly?.gust,
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = SkyPulseDesignSystem.Spacing.screenHorizontal)
            )

            Spacer(modifier = Modifier.height(SkyPulseDesignSystem.Spacing.sectionGap))

            if (isPremium && settings.showCardDetail) {
                WeatherDetailCards(
                    realtime = realtime,
                    modifier = Modifier.fillMaxWidth()
                )
                Spacer(modifier = Modifier.height(SkyPulseDesignSystem.Spacing.sectionGap))
            }

            if (isPremium && settings.showCardSunriseSunset) {
                SunriseSunsetCard(
                    astro = result?.daily?.astro,
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = SkyPulseDesignSystem.Spacing.screenHorizontal)
                )
                Spacer(modifier = Modifier.height(SkyPulseDesignSystem.Spacing.sectionGap))
            }

            // 台风雷达图预览卡片（免费用户和会员均解锁）
            if (settings.showCardTyphoon) {
                RadarMapCard(
                    onClick = onRadarClick,
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = SkyPulseDesignSystem.Spacing.screenHorizontal)
                )
            }

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 22.dp, bottom = 22.dp),
                horizontalArrangement = Arrangement.Center,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "\u6c14\u8c61\u6570\u636e\u6765\u81ea",
                    style = MaterialTheme.typography.bodySmall,
                    color = TextSecondary.copy(alpha = 0.4f)
                )
                Spacer(modifier = Modifier.width(4.dp))
                val ctx = LocalContext.current
                val logoBitmap = remember(ctx) {
                    val bmp = android.graphics.BitmapFactory.decodeResource(
                        ctx.resources, com.skypulse.weather.R.drawable.ic_caiyun_logo
                    )
                    bmp?.asImageBitmap()
                }
                logoBitmap?.let { bitmap ->
                    Image(
                        bitmap = bitmap,
                        contentDescription = null,
                        contentScale = ContentScale.Fit,
                        modifier = Modifier.height(10.dp)
                    )
                }
            }
            Spacer(modifier = Modifier.height(SkyPulseDesignSystem.Spacing.sectionGap))
        }
        }

        // 下滑隐藏固定为默认行为（设置项已移除）：只有风力胶囊时下滑隐藏
        val capsuleHiddenByScroll = capsuleItem?.kind == "wind" && capsuleItems.size == 1 &&
            capsuleCollapsed
        if (capsuleItem != null && !capsuleHiddenByScroll) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .onSizeChanged { capsuleBoxSize = it }
            ) {
                StatusCapsule(
                    iconType = capsuleItem.iconType,
                    text = capsuleItem.text,
                    showAlert = capsuleItem.kind == "alert",
                    tone = capsuleItem.tone,
                    collapsed = capsuleCollapsed,
                    effect = if (frostOn) CapsuleEffect.ICE else CapsuleEffect.NONE,
                    snowLevel = visibleSnowCapLevel,
                    modifier = Modifier
                        .align(Alignment.TopCenter)
                        .padding(top = 10.dp)
                        .onSizeChanged { capsuleSize = it }
                        .offset { capsuleOffset }
                        .pointerInput(Unit) {
                            detectDragGestures { change, dragAmount ->
                                change.consume()
                                val maxX = ((capsuleBoxSize.width - capsuleSize.width) / 2).coerceAtLeast(0)
                                val maxY = (capsuleBoxSize.height - capsuleSize.height - 20).coerceAtLeast(0)
                                capsuleOffset = IntOffset(
                                    (capsuleOffset.x + dragAmount.x.roundToInt()).coerceIn(-maxX, maxX),
                                    (capsuleOffset.y + dragAmount.y.roundToInt()).coerceIn(0, maxY)
                                )
                            }
                        }
                        .clickable {
                            when (capsuleItem.kind) {
                                "alert" -> onAlertClick(capsuleItem.alertIndex)
                                "rain" -> capsuleScope.launch { scrollState.animateScrollTo(rainTipCardOffsetY) }
                                "wind" -> showWindDetail = true
                            }
                        }
                )
            }
        }
        if (showWindDetail && windTip != null) {
            WindTipDialog(info = windTip, onDismiss = { showWindDetail = false })
        }
    }
}
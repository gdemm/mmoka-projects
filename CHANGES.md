# 变更说明

## 功能 1：15 天预报每日风力 / 阵风行

- 新增 `util/WindText.kt`
  - 按任务约定实现 km/h → 风级（0–12 级）换算。
  - 风向复用 `WeatherUtils.formatWindDirection` 的 8 方位（带「风」字）。
  - 提供 `dailyWind(DailyWind?)`（风向取 `avg.direction`，风级取 `max.speed`，无则 `avg.speed`）和 `gust(Double?)`（无数据显示「—」）。
- 修改 `data/remote/WeatherRemoteDataSource.kt`
  - `hourlySteps` 从 24/72 统一改为 360（彩云上限），用 `HOURLY_STEPS` 常量集中管理。
  - 不改动 `includeYesterday` 等其他请求参数。
- 修改 `ui/components/DailyForecast.kt`
  - `DailyForecastCard` 新增可选参数 `hourlyGust: List<HourlyValue>? = null`。
  - 将逐小时 gust 按 datetime 前 10 位日期分组，取每天最大值。
  - `DailyColumn` 底部新增两行：风向 + 风级（正常色小号）、阵风风级（灰色更小）；无阵风数据显示「—」。
- 修改 `ui/screen/WeatherScreen.kt`
  - 调用 `DailyForecastCard` 时传入 `result?.hourly?.gust`。

## 功能 2：首页「明天注意防风」卡

- 新增 `util/WindTipPolicy.kt`
  - 取明天（本地日期 +1）逐小时 gust 与 wind.speed 的最大值，峰值 ≥ 39 km/h（6 级）才产生提醒。
  - 峰值时段：06–17 白天、18–23 夜间、00–05 凌晨。
  - 阵风峰值 ≥ 持续风峰值时文案为「阵风可达 N 级」，否则为「风力可达 N 级」。
- 新增 `ui/components/WindTipCard.kt`
  - 浅绿色圆角卡片，左侧 `lucide/wind` 图标，中间标题与提醒文案，右侧绿色胶囊「详情」按钮。
  - 点击卡片或「详情」弹出 `AlertDialog`，展示明天阵风最大值、出现时间及峰值风级。
- 修改 `ui/screen/WeatherScreen.kt`
  - 在 15 天预报卡之后按需渲染 `WindTipCard`；无提醒时不显示。

## 逐小时数据长度核对

已 grep 全部 `hourly` 使用处：

- `ui/components/HourlyForecast.kt`：仍 `take(24)`，未受影响。
- `widget/WeatherWidgetUpdater.kt`：按 datetime 查找当前/未来小时，不依赖总条数。
- `notification/WeatherNotificationWorker.kt`：仅取 gust 首个有效值，仍为当前小时。
- `sync/WeatherSyncManager.kt`：仅检查 hourly 非空。
- `repository/WeatherRepository.kt`：仅按当前小时过滤，未改变原有窗口逻辑。
- `ui/screen/WeatherScreen.kt`：仅把 `hourly` 传给逐小时卡及新增 gust 行。

## 不确定 / 未验证项

- 本环境无 Android SDK / Java，无法实际编译；已人工检查 import、类型与括号配对。
- 彩云接口 `hourlysteps=360` 为任务说明中的上限，未在真机/真实网络验证返回结构与长度。
- 逐小时 gust 的日期分组使用 datetime 前 10 位，与现有 `WeatherUtils.isTomorrow` 的本地日期判断保持一致；若设备时区与数据时区不一致，边界日期可能偏差。
- 「详情」未找到项目内现成的风详情入口，按任务允许方案使用简单 `AlertDialog` 展示明天阵风最大值时刻与风速。

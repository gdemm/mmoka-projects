## 3.5.60 (1071) - 2026-12-07
功能：
13. 卡片积雪特效（借鉴彩云天气）：正在下雪时，首页所有玻璃卡片顶部出现一层积雪——上沿一条渐隐雪带加大小不一的柔白雪点，像雪落在卡片顶上；雪量分级：小雪 1 层薄积雪、中雪 2 层、大雪/暴雪 3 层，雪越大积雪越厚、雪点越大越密、层数向上叠加；带动画：卡片出现时雪点逐个落下积起，之后持续轻微闪烁；不下雪时自动消失。

## 3.5.59 (1070) - 2026-12-07
功能：
12. 去掉首页原版预警条：预警统一走悬浮胶囊（胶囊显示预警标题/三角标，点击打开预警详情）；顶部一行仅保留收藏按钮（需要时才出现），防风胶囊不再为预警行让位。

## 3.5.58 (1069) - 2026-12-07
功能：
11. 原版预警条改版协调化：改成与玻璃卡同材质的圆角胶囊条（白 20% 玻璃底），三角标按预警等级着色（红/橙/黄/蓝），文字改白色中等粗细、单行省略；去掉原来的错位偏移。多条预警轮播与点击打开详情不变。

## 3.5.57 (1068) - 2026-12-07
功能：
10. 悬浮胶囊加动画（照参考视频）：出现时淡入放大；页面下滑时文字淡出、胶囊平滑收缩成只剩图标的小药丸，滑回顶部重新展开；底色随天气变化时渐变过渡。

## 3.5.56 (1067) - 2026-12-07
功能：
9. 悬浮胶囊底色随天气变化：下雨深蓝、下雪蓝灰、雨夹雪/冰雹青灰、仅预警时深橙红；均为深色底 + 白字粗体，保证可读性。

## 3.5.55 (1066) - 2026-12-07
功能：
8. 悬浮胶囊改深色底白字粗体（原浅色底在亮色背景上看不清字）；有生效预警时点击胶囊直接打开预警详情，无预警时仍滚动到短时降水卡片。

## 3.5.54 (1065) - 2026-12-07
功能：
7. 新增悬浮状态胶囊：首页顶部悬浮一颗白色小药丸，正在降水时显示天气图标 +「正在降雪/正在下雨」，降水将至时显示「即将降雪/即将下雨」，有生效预警时带橙色三角标（无降水时直接显示预警标题）；胶囊可手指拖动移位，点击可滚动到短时降水卡片。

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

## 功能 3：首页短时降雨弹窗（3.5.50）

参照彩云天气 App 的分钟级降水提醒弹窗：白色圆角弹窗，顶部喇叭图标 + 一句话提醒，中间未来 2 小时降水曲线，底部「查看降水图」按钮。

- 新增 `util/RainTipPolicy.kt`
  - 输入彩云 `minutely.precipitation_2h`（逐分钟 120 个点，缺失时回退 `precipitation`），全部为 0 时不弹。
  - 文案按数据生成：下到 2 小时末尾为「一直在下X，出门记得带伞哦」；中途停且 ≤60 分钟为「X快停了，大约 N 分钟后停」，更久为「还在下X，大约 N 分钟后停，出门记得带伞哦」；未开始为「大约 N 分钟后开始下X，出门记得带伞哦」。X 的强度词按峰值强度划分（<2.5 小雨、2.5–8 中雨、8–16 大雨、≥16 暴雨，口径与分钟级降水卡一致），雪天换雪名并改保暖提醒，雨夹雪单独处理。
  - 正在下但中间有 ≥20 分钟长间断时，优先用彩云自带 `minutely.description` 拼接提醒尾巴。
  - 曲线数据为 5 分钟一格取平均 ×25（与 `MinutelyPrecipitationCard` 同口径），共 24 格；峰值标注取最高格，离它 ≥30 分钟且不低于其一半的次高峰再标一个，标注值为该格 5 分钟降水量（mm）。
  - 去重键为 `description + precipitation_2h 内容哈希`，同一份数据只弹一次。
- 新增 `ui/components/RainTipDialog.kt`
  - `Dialog` + 白色圆角卡（`IosCardBg`、24dp 圆角），点弹窗外或右上角 × 关闭。
  - 曲线用 Compose `Canvas` 自绘平滑曲线（中点二次贝塞尔）+ 渐变填充、虚线网格、左侧三档水滴轴、峰值毫米标注、时间轴「现在 / 1小时 / 2小时」。
  - 「查看降水图」关闭弹窗并滚动到首页已有的分钟级降水卡（卡片未渲染时回退滚到顶部）。App 内没有现成分享工具，按约定省略「分享降水曲线」按钮。
- 新增图标 `app/src/main/assets/lucide/volume-2.svg`（喇叭，与现有 lucide 资源同格式）。
- 修改 `ui/screen/WeatherScreen.kt`
  - `WeatherContentBody` 中按 `RainTipPolicy` 结果渲染弹窗，关闭状态用 `rememberSaveable` 按数据键保存；分钟级降水卡位置用 `onGloballyPositioned` 记录，供弹窗按钮滚动定位。
- 版本号：3.5.49 (1060) → 3.5.50 (1061)。

未验证项（功能 3）：

- 本环境无 Android SDK / Java，无法本地编译，已人工检查 import、类型与括号配对，以 GitHub CI 的 assembleDebug 结果为准。
- 弹窗真机视觉效果（曲线平滑度、峰值标注位置）未在真机验证。
- 降水强度 ×25 换算沿用首页分钟级降水卡的既有口径，未另行核对彩云原始单位。

## 功能 4：降雨弹窗关闭状态改为会话级（3.5.51）

- 现象：3.5.50 真机在小雪天气下不弹窗（首页分钟级降水卡曲线正常、数据有降水）。
- 原因：关闭状态用 `rememberSaveable` 保存，会跨进程重启和应用升级保留；雪天彩云分钟级数据长时间不变、去重键不变，弹窗被永久压住。
- 修改 `ui/screen/WeatherScreen.kt`：`rainTipDismissedKey` 改用普通 `remember`，关闭只在本次会话内有效，冷启动后有降水会重新弹。
- 版本号：3.5.50 (1061) → 3.5.51 (1062)。

## 功能 5：降雨弹窗增加逐小时数据兜底触发（3.5.52）

- 背景：3.5.50/3.5.51 在真机上始终不弹窗。代码复查确认触发逻辑、接线、弹窗组件均无误；弹窗唯一数据源为彩云 minutely.precipitation_2h，而本机数据走 wrapper 接口 + 用户自填 Token，该通道下分钟级数组疑似不返回（此前误把彩云官方 App 的分钟卡截图当作本应用的卡，证据链断裂）。
- 修改 `util/RainTipPolicy.kt`：新增 `evaluateFallback`——分钟级数组无数据时，改用逐小时 skycon + 降水量/概率判断未来 2 小时降水并生成弹窗（文案优先用 minutely.description，曲线由逐小时降水量铺格，无量时按现象等级估算）。
- 修改 `ui/screen/WeatherScreen.kt`：`rainTip` 改为先走分钟级评估、无结果再走逐小时兜底。
- 版本号：3.5.51 (1062) → 3.5.52 (1063)。

## 功能 6：降水提醒由弹窗改为信息流卡片（3.5.53）

- 用户要求：提醒做成彩云那种嵌在页面里的卡片、跟其他界面一致，不需要弹到软件上层。
- 新增 `ui/components/RainTipCard.kt`：GlassCard 样式，一句话提醒 + 2 小时降水曲线（曲线绘制自原弹窗组件迁入）。
- 删除 `ui/components/RainTipDialog.kt`（弹窗实现下线）。
- 修改 `ui/screen/WeatherScreen.kt`：移除 Dialog 渲染与关闭状态，在首页信息流逐小时卡之前按 `settings.showCardMinutely` 渲染 RainTipCard（不再要求会员）。
- 版本号：3.5.52 (1063) → 3.5.53 (1064)。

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

# 变更说明

## 功能 1：多日预报每天底部增加风力 / 阵风行

- `app/src/main/java/com/example/weatherapp/WindText.kt`（新增）
  - 统一提供风向角度转中文八方位（北风～西北风）、km/h 转中国气象标准蒲福风级（0～12 级）。
  - 输出「东北风3级」「阵风5级」，缺数据返回「—」。
- `app/src/main/java/com/example/weatherapp/DailyTrendView.kt`
  - `setData(...)` 增加可选参数 `winds: List<String?> = emptyList()`、`gusts: List<String?> = emptyList()`，不影响原有调用。
  - `onDraw` 在每个日期列最底部新增两行：风向风级（白色 12sp）与阵风（#99FFFFFF 11sp），居中并与列对齐；过去日期沿用半透明淡化。
  - `onMeasure` 无高度时的默认高度从 230dp 调整为 276dp。
- `app/src/main/res/layout/fragment_weather.xml`
  - `dailyChart` 高度由 230dp 调整为 276dp，容纳新增两行。
- `app/src/main/java/com/example/weatherapp/WeatherFragment.kt`
  - 新增缓存字段 `caiyunDailyWindByDate`、`caiyunHourlyGust`。
  - `showHourly` 保存彩云 `hourly.gust`；`showDaily` 保存彩云 `daily.wind`。
  - `renderDaily` 按 `dailyDisplayedDates` 顺序组装 winds/gusts：风级优先 `max.speed`，缺失时用 `avg.speed`；风向优先 `avg.direction`；阵风按 datetime 前 10 位日期分组取当天最大值；传给 `dailyChart.setData(...)`。
  - 清空 / 切换和风数据源时清空上述彩云字段，非彩云源显示「—」，不会串数据。

## 功能 2：首页「明天注意防风」提醒卡

- `app/src/main/java/com/example/weatherapp/WindTipPolicy.kt`（新增）
  - 输入彩云 `Hourly`，取明天（本地日期 +1）逐小时阵风与持续风的最大值。
  - 最大值 ≥ 39 km/h（6 级）时生成提醒；时段按最大值小时划分：06–18 白天、18–24 夜间、00–06 凌晨。
  - 阵风占优时文案为「明天{时段}阵风可达{N}级，外出着装注意防风」；持续风严格更大时改为「风力可达{N}级」。
- `app/src/main/res/drawable/ic_wind_tip.xml`（新增）
  - 三条弧线的绿色（#3DAA78）风向图标。
- `app/src/main/res/drawable/bg_wind_tip_button.xml`（新增）
  - 绿色胶囊「详情」按钮背景。
- `app/src/main/res/layout/fragment_weather.xml`
  - 在多日预报卡之后新增 `windTipCard`（BlurCardView，默认 `gone`）：左侧风图标、中间粗体标题与灰色说明、右侧绿色胶囊「详情」。
- `app/src/main/java/com/example/weatherapp/WeatherFragment.kt`
  - 绑定 `windTipCard` 及标题、说明、详情按钮；点击卡片或「详情」调用现有 `openMetricDetail(MetricKind.WIND, ...)` 打开风力详情。
  - 将 `windTipCard` 注册进毛玻璃卡片列表，但排除在天气动态底色之外，固定浅绿色强调色。
  - `showHourly` 中计算并渲染提醒；清空状态、和风 / 缓存和风降级路径隐藏提醒。
  - 新增 `renderWindTip(...)` 统一控制显示与隐藏。

## 不确定 / 说明

- 本地无 Android SDK，未执行编译；已用 grep 核对新增 id、函数、导入与 XML 结构。
- 「今天剩余时段」的可选提醒未实现，仅按任务主需求实现明天提醒。
- 彩云逐小时时间字符串按前 10 位作为日期分组，与项目现有 `datetime.take(10)` 用法一致。
- 阵风与持续风数值相同时按「阵风」文案描述；仅持续风严格更大时使用「风力可达」。

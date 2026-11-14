# CHANGES2.md — 统计页月历视图

## 概述

为统计页（#view-stats）增加了「月历」视图模式，与原有「列表」表格视图并列，支持切换显示。

## 具体改动

### HTML 结构（#view-stats）

- 月份切换 `.month-row` 下方新增分段切换器 `.seg#statViewSeg`，包含「列表」和「月历」两个按钮
- 原「仅显示有记录的天」复选框和表格包裹在 `<div id="statListView">` 中
- 新增 `<div id="statCalendarView" class="hidden">` 用于渲染月历网格

### CSS 样式（`<style>`）

新增以下类样式：

- `.calendar-grid` — 7 列网格布局，gap 6px
- `.calendar-header` — 表头，一二三四五六日
- `.calendar-cell` — 单日格子，支持类型背景色（`.t-workday` / `.t-restday` / `.t-holiday`）
- `.calendar-cell.today` — 今天高亮边框 + 主色背景
- `.cal-day` — 日期数字
- `.cal-info` — 工时信息（如 `9.5h`）
- `.cal-wage` — 工资信息（`¥12.00`）
- 360px 以下响应式缩小间距和字号

### JavaScript

#### state

- 新增 `state.statsView`，值为 `'list'` 或 `'calendar'`，默认 `'list'`

#### normalizeSettings()

- 新增 `statsView` 字段读取，旧数据无此字段时默认 `'list'`

#### init()

- 从 `state.settings.statsView` 初始化 `state.statsView`

#### renderStats()

- 根据 `state.statsView` 更新分段按钮激活状态
- 切换 `#statListView` / `#statCalendarView` 的 hidden 类
- 列表视图逻辑不变
- 月历视图：计算月首星期偏移，插入空白格子，按周一开头排布；每格显示日期+工时+工资，有记录的格子高亮，有记录的日期显示 `.has-entry` 类
- 汇总卡片 `#statSummary` 两种视图都保留渲染

#### bindEvents()

- `$('statViewSeg')` 点击事件：切换 `state.statsView`，同步到 `state.settings.statsView`，调用 `saveSettingsSoon()` 持久化，调用 `renderStats()`
- `$('statCalendarView')` 点击事件（事件委托）：点击有 `data-date` 属性的格子时，跳转到「记录」页并加载该天记录（复用 `switchView('records')` + `loadRecordForDate()`）

### 未改动

- `calcDay()` 及所有计算逻辑保持不变
- 其他页面（记录页、设置页）未改动

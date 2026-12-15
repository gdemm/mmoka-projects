# 天气

当前版本：**3.5.87 (1098)**

Android 天气应用，Kotlin + Jetpack Compose。全屏沉浸式天气场景，彩云天气数据源。

<img src="screenshot.png" width="320" alt="主页截图">

## 功能

- 实时天气、逐小时预报、15 天预报（彩云 3 天 + Open-Meteo 补齐）
- 短临降水、气象预警、大风提醒，单胶囊轮换显示
- 多城市管理、桌面小组件、启动图标随天气变化
- 下雪时卡片霜冻特效
- 应用内检查更新

## 天气 API

- **彩云天气**：主数据源，实时天气、短临降水、逐小时预报、3 天逐日预报、气象预警。需自备彩云 API Token，在 App 设置里填入。
- **Open-Meteo**：免费补充源，把逐日预报从 3 天补齐到 15 天，无需 Token。

## 下载

最新版 APK：https://xibu.mokaa.ccwu.cc/tianqi/v1/latest

## 技术

- Kotlin、Jetpack Compose、Material 3
- minSdk 26
- 数据源：彩云天气、Open-Meteo

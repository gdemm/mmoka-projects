# 改动说明 3

## 新增字段

- `settings.extraRestDays`：日期字符串数组（YYYY-MM-DD），存储手动设置的休息日
- 在 `normalizeSettings` 中规范化，默认值 `[]`
- 随设置持久化和 JSON 导入/导出

## determineDayType 优先级调整

1. `holidays` → `'holiday'`
2. `makeupWorkdays` → `'workday'`
3. `extraRestDays` → `'restday'`
4. 按星期 `restDays` → `'restday'`
5. 否则 → `'workday'`

## 月历格子操作菜单

点统计页月历格子（`statCalendarView`）弹出底部操作菜单（action sheet），不再直接跳转。

### 菜单内容
- 标题：显示日期和星期
- 若当天记录有 `typeOverride`（手动指定类型），提示一行「该天记录已手动指定类型，以记录为准」
- 选项（当前类型标为已选/禁用）：
  - 记录这天 → 跳转记录页
  - 设为休息日：从 `holidays`、`makeupWorkdays` 移除；若按星期本就是休息日则不加入 `extraRestDays`，否则加入
  - 设为上班日：从 `holidays`、`extraRestDays` 移除；若按星期是休息日则加入 `makeupWorkdays`，否则不加
  - 设为法定节假日：从 `makeupWorkdays`、`extraRestDays` 移除，加入 `holidays`
  - 恢复默认：从三个列表都移除
- 改动后调用 `saveSettingsSoon()`、`renderStats()`、`renderSettings()`
- Toast 提示操作结果

### UI 样式
- 遮罩层（半透明黑色）点击关闭
- 底部面板（最多 720px 宽），安全区域适配
- 移动端友好，375px 宽不溢出

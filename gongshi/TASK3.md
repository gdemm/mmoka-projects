# 任务：月历点某天弹出操作菜单，可把这天改成休息/上班/节假日（只改 deploy/public/index.html）

现状：统计页月历 #statCalendarView 点格子会直接跳记录页（bindEvents 里 statCalendarView 的 click 监听）。日类型由 determineDayType(dateStr, settings) 决定：holidays > makeupWorkdays > restDays(按星期)。

要求：
1. 新增设置字段 settings.extraRestDays（日期字符串数组，YYYY-MM-DD），在 normalizeSettings 中规范化（旧数据缺省为 []），随设置持久化与导入导出 JSON。
2. determineDayType 改为：holidays → 'holiday'；makeupWorkdays → 'workday'；extraRestDays → 'restday'；然后按星期 restDays；否则 workday。
3. 点月历格子不再直接跳转，改为弹出底部操作菜单（手机样式 action sheet，遮罩点击关闭），标题显示日期和当前类型，选项：
   - 记录这天（保留原跳转逻辑：设置 recDate、loadRecordForDate、switchView('records')）
   - 设为休息日：从 holidays、makeupWorkdays 移除该日；若按星期本就是休息日则不加入 extraRestDays，否则加入 extraRestDays
   - 设为上班日：从 holidays、extraRestDays 移除；若按星期是休息日则加入 makeupWorkdays，否则不加
   - 设为法定节假日：从 makeupWorkdays、extraRestDays 移除，加入 holidays
   - 恢复默认：从三个列表都移除
   当前类型对应的选项标为已选/禁用。改完调用 saveSettingsSoon() 和 renderStats()（以及设置页节假日列表的渲染函数，如 renderHolidayLists / renderSettings，保证设置页同步）。toast 提示。
4. 若该天记录里有 typeOverride（手动指定类型），菜单里提示一行"该天记录已手动指定类型，以记录为准"。
5. 不改计算逻辑其他部分，不动其他页面布局。375px 宽不溢出。
6. 写 CHANGES3.md 简述改动。

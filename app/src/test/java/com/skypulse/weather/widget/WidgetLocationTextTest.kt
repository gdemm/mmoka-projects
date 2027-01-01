package com.skypulse.weather.widget

import org.junit.Assert.assertEquals
import org.junit.Test

class WidgetLocationTextTest {
    @Test
    fun `street office name is never truncated mid suffix`() {
        // bf 手机实测：旧逻辑硬截 4 字显示「珠江路街」
        assertEquals("珠江路街道", WidgetLocationText.shorten("珠江路街道"))
        assertEquals("涧西区 · 珠江路街道", WidgetLocationText.shorten("涧西区 珠江路街道"))
        assertEquals(
            "涧西区 · 珠江路街道",
            WidgetLocationText.shorten("河南省洛阳市涧西区珠江路街道")
        )
    }

    @Test
    fun `district plus road drops house number`() {
        assertEquals("涧西区 · 珠江路", WidgetLocationText.shorten("涧西区 珠江路123号"))
        assertEquals("朝阳区 · 建国路", WidgetLocationText.shorten("北京市朝阳区建国路88号"))
        assertEquals("浦东新区 · 世纪大道", WidgetLocationText.shorten("浦东新区世纪大道100号"))
    }

    @Test
    fun `plain names stay intact`() {
        assertEquals("涧西区", WidgetLocationText.shorten("涧西区"))
        assertEquals("洛阳市", WidgetLocationText.shorten("洛阳市"))
        assertEquals("洛阳", WidgetLocationText.shorten("洛阳"))
        assertEquals("苏州工业园区", WidgetLocationText.shorten("苏州工业园区"))
        assertEquals("中关村南四区", WidgetLocationText.shorten("中关村南四区"))
        assertEquals("定位中...", WidgetLocationText.shorten("定位中..."))
        assertEquals("--", WidgetLocationText.shorten(""))
    }

    @Test
    fun `township and poi detail`() {
        assertEquals("洛宁县 · 城关镇", WidgetLocationText.shorten("洛宁县城关镇"))
        assertEquals("涧西区 · 万达广场", WidgetLocationText.shorten("涧西区 万达广场"))
    }
}

package com.skypulse.weather.widget

import org.junit.Assert.assertEquals
import org.junit.Test

class WidgetLocationTextTest {
    @Test
    fun `district only when district present`() {
        // bf 2027-01-01 定：小部件地址只显示区
        assertEquals("涧西区", WidgetLocationText.shorten("涧西区 珠江路街道"))
        assertEquals("涧西区", WidgetLocationText.shorten("河南省洛阳市涧西区珠江路街道"))
        assertEquals("涧西区", WidgetLocationText.shorten("涧西区 珠江路123号"))
        assertEquals("朝阳区", WidgetLocationText.shorten("北京市朝阳区建国路88号"))
        assertEquals("浦东新区", WidgetLocationText.shorten("浦东新区世纪大道100号"))
        assertEquals("洛宁县", WidgetLocationText.shorten("洛宁县城关镇"))
        assertEquals("涧西区", WidgetLocationText.shorten("涧西区 万达广场"))
        assertEquals("涧西区", WidgetLocationText.shorten("洛阳 涧西区 珠江路"))
    }

    @Test
    fun `plain names stay intact without district`() {
        assertEquals("涧西区", WidgetLocationText.shorten("涧西区"))
        assertEquals("洛阳市", WidgetLocationText.shorten("洛阳市"))
        assertEquals("洛阳", WidgetLocationText.shorten("洛阳"))
        assertEquals("苏州工业园区", WidgetLocationText.shorten("苏州工业园区"))
        assertEquals("中关村南四区", WidgetLocationText.shorten("中关村南四区"))
        assertEquals("珠江路街道", WidgetLocationText.shorten("珠江路街道"))
        assertEquals("定位中...", WidgetLocationText.shorten("定位中..."))
        assertEquals("--", WidgetLocationText.shorten(""))
    }
}

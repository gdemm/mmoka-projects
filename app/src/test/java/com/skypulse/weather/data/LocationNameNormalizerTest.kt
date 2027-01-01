package com.skypulse.weather.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class LocationNameNormalizerTest {
    @Test
    fun `admin part rejects generic zone fragments`() {
        assertNull(LocationNameNormalizer.normalizeAdminPart("四区"))
        assertNull(LocationNameNormalizer.normalizeAdminPart("A区"))
        assertNull(LocationNameNormalizer.normalizeAdminPart("东区"))
    }

    @Test
    fun `address detail does not collapse administrative text to generic zone`() {
        assertNull(LocationNameNormalizer.normalizeAddressDetail("北京市朝阳区四区"))
        assertEquals("中关村南四区", LocationNameNormalizer.normalizeAddressDetail("北京市海淀区中关村南四区附近"))
    }

    @Test
    fun `address detail preserves non administrative zone suffixes`() {
        assertEquals("苏州工业园区", LocationNameNormalizer.normalizeAddressDetail("江苏省苏州市苏州工业园区"))
        assertEquals("科技园区", LocationNameNormalizer.normalizeAddressDetail("广东省深圳市南山区科技园区"))
    }

    @Test
    fun `address detail keeps road and landmark detail from full address`() {
        assertEquals("高新南四区腾讯大厦", LocationNameNormalizer.normalizeAddressDetail("广东省深圳市南山区高新南四区腾讯大厦"))
        assertEquals("世纪大道100号环球金融中心", LocationNameNormalizer.normalizeAddressDetail("上海市浦东新区世纪大道100号环球金融中心"))
        assertEquals("高新南路TCL大厦", LocationNameNormalizer.normalizeAddressDetail("广东省深圳市南山区高新南路TCL大厦"))
    }

    @Test
    fun `poi part keeps structured names without administrative stripping`() {
        assertEquals("高新南四区", LocationNameNormalizer.normalizePoiPart("高新南四区"))
        assertEquals("张江路", LocationNameNormalizer.normalizePoiPart("张江路"))
        assertEquals("腾讯大厦", LocationNameNormalizer.normalizePoiPart("腾讯大厦"))
    }

    @Test
    fun `main address keeps district plus street detail`() {
        // bf 2027-01-01 定：主界面地址退回上一版详细地址，小部件才只显区
        assertEquals(
            "涧西区珠江路街道",
            LocationNameNormalizer.normalizeMainAddress("河南省洛阳市涧西区珠江路街道")
        )
        assertEquals(
            "涧西区 珠江路街道",
            LocationNameNormalizer.normalizeMainAddress("涧西区 珠江路街道")
        )
        assertEquals(
            "朝阳区建国路88号",
            LocationNameNormalizer.normalizeMainAddress("北京市朝阳区建国路88号")
        )
        assertEquals("洛阳市", LocationNameNormalizer.normalizeMainAddress("洛阳市"))
        assertEquals("苏州工业园区", LocationNameNormalizer.normalizeMainAddress("江苏省苏州市苏州工业园区"))
    }

    @Test
    fun `coarse admin name detection`() {
        // bf 2027-01-01 主界面地址没变：旧缓存只有区名
        org.junit.Assert.assertTrue(LocationNameNormalizer.isCoarseAdminName("涧西区"))
        org.junit.Assert.assertTrue(LocationNameNormalizer.isCoarseAdminName("洛阳市"))
        org.junit.Assert.assertTrue(LocationNameNormalizer.isCoarseAdminName("洛宁县"))
        org.junit.Assert.assertFalse(LocationNameNormalizer.isCoarseAdminName("涧西区 珠江路街道"))
        org.junit.Assert.assertFalse(LocationNameNormalizer.isCoarseAdminName("涧西区珠江路街道"))
        org.junit.Assert.assertFalse(LocationNameNormalizer.isCoarseAdminName(null))
    }

    @Test
    fun `prefer more detailed same district name`() {
        // 新详细名覆盖旧粗名缓存
        assertEquals(
            "涧西区 珠江路街道",
            LocationNameNormalizer.preferMoreDetailed("涧西区 珠江路街道", "涧西区")
        )
        // 本次只有区名时不降级已缓存的详细名
        assertEquals(
            "涧西区 珠江路街道",
            LocationNameNormalizer.preferMoreDetailed("涧西区", "涧西区 珠江路街道")
        )
        // 换了区以新定位为准
        assertEquals(
            "西工区",
            LocationNameNormalizer.preferMoreDetailed("西工区", "涧西区 珠江路街道")
        )
        assertEquals(
            "西工区 王城大道",
            LocationNameNormalizer.preferMoreDetailed("西工区 王城大道", "涧西区")
        )
    }

    @Test
    fun `address detail drops pure number addresses`() {
        assertNull(LocationNameNormalizer.normalizeAddressDetail("88号"))
        assertNull(LocationNameNormalizer.normalizePoiPart("12栋"))
    }
}

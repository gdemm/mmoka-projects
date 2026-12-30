// Open-Meteo 补全代理：手机直连 api.open-meteo.com 在国内常超时，
// 走自有域名中转（只允许 lat/lon 两个参数，其余参数固定写死）。
// 逐日（阵风/温度/UV）+ 实况（气压/体感/湿度）+ 逐小时（能见度/UV/气压/阵风），
// 供各数据源补齐缺失字段。
export default {
  async fetch(req, env, ctx) {
    const u = new URL(req.url);
    const lat = parseFloat(u.searchParams.get('lat'));
    const lon = parseFloat(u.searchParams.get('lon'));
    if (!isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
      return new Response('bad lat/lon', { status: 400 });
    }
    const target = 'https://api.open-meteo.com/v1/forecast?latitude=' + lat.toFixed(4)
      + '&longitude=' + lon.toFixed(4)
      + '&timezone=Asia%2FShanghai&forecast_days=16&wind_speed_unit=kmh'
      + '&current=temperature_2m,relative_humidity_2m,apparent_temperature,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m'
      + '&hourly=visibility,uv_index,pressure_msl,wind_gusts_10m'
      + '&daily=weather_code,temperature_2m_max,temperature_2m_min,'
      + 'precipitation_sum,precipitation_probability_max,wind_speed_10m_max,wind_speed_10m_mean,'
      + 'wind_gusts_10m_max,wind_direction_10m_dominant,sunrise,sunset,relative_humidity_2m_mean,uv_index_max';
    const cache = caches.default;
    const cacheKey = new Request(target);
    let resp = await cache.match(cacheKey);
    if (!resp) {
      resp = await fetch(target, { cf: { cacheTtl: 1800 } });
      if (resp.ok) ctx.waitUntil(cache.put(cacheKey, resp.clone()));
    }
    return new Response(resp.body, {
      status: resp.status,
      headers: { 'content-type': 'application/json' }
    });
  }
};

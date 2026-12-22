import { storage } from '#imports'

export type TemperatureUnit = 'celsius' | 'fahrenheit'

export interface WeatherPlace {
  /** Open-Meteo geocoding id，null 表示默认城市 */
  id: number | null
  name: string
  /** 省 / 州 */
  admin: string
  lat: number
  lon: number
}

export interface WeatherSettings {
  enabled: boolean
  unit: TemperatureUnit
  place: WeatherPlace
  showForecast: boolean
}

export interface WeatherNow {
  temperature: number
  apparent: number
  humidity: number
  /** m/s */
  windSpeed: number
  /** 风向角度 */
  windDirection: number
  code: number
  isDay: boolean
}

export interface WeatherDay {
  /** YYYY-MM-DD，本地时区 */
  date: string
  code: number
  min: number
  max: number
}

export interface WeatherSnapshot {
  placeName: string
  fetchedAt: number
  unit: TemperatureUnit
  now: WeatherNow
  days: WeatherDay[]
}

export type WeatherKind = 'clear' | 'partly' | 'overcast' | 'fog' | 'rain' | 'snow' | 'thunder'

export const DEFAULT_WEATHER_PLACE: WeatherPlace = {
  id: null,
  name: '北京',
  admin: '北京市',
  lat: 39.9042,
  lon: 116.4074,
}

export const DEFAULT_WEATHER_SETTINGS: WeatherSettings = {
  enabled: true,
  unit: 'celsius',
  place: DEFAULT_WEATHER_PLACE,
  showForecast: true,
}

/** 中国主要城市，离线可用的一键切换列表 */
export const WEATHER_CITY_PRESETS: WeatherPlace[] = [
  { id: null, name: '北京', admin: '北京市', lat: 39.9042, lon: 116.4074 },
  { id: null, name: '上海', admin: '上海市', lat: 31.2304, lon: 121.4737 },
  { id: null, name: '广州', admin: '广东省', lat: 23.1291, lon: 113.2644 },
  { id: null, name: '深圳', admin: '广东省', lat: 22.5431, lon: 114.0579 },
  { id: null, name: '杭州', admin: '浙江省', lat: 30.2741, lon: 120.1551 },
  { id: null, name: '成都', admin: '四川省', lat: 30.5728, lon: 104.0668 },
  { id: null, name: '武汉', admin: '湖北省', lat: 30.5928, lon: 114.3055 },
  { id: null, name: '西安', admin: '陕西省', lat: 34.3416, lon: 108.9398 },
  { id: null, name: '南京', admin: '江苏省', lat: 32.0603, lon: 118.7969 },
  { id: null, name: '重庆', admin: '重庆市', lat: 29.563, lon: 106.5516 },
  { id: null, name: '天津', admin: '天津市', lat: 39.3434, lon: 117.3616 },
  { id: null, name: '长沙', admin: '湖南省', lat: 28.2282, lon: 112.9388 },
  { id: null, name: '郑州', admin: '河南省', lat: 34.7466, lon: 113.6254 },
  { id: null, name: '沈阳', admin: '辽宁省', lat: 41.8057, lon: 123.4315 },
  { id: null, name: '哈尔滨', admin: '黑龙江省', lat: 45.8038, lon: 126.535 },
  { id: null, name: '昆明', admin: '云南省', lat: 25.0389, lon: 102.7183 },
  { id: null, name: '福州', admin: '福建省', lat: 26.0745, lon: 119.2965 },
  { id: null, name: '南宁', admin: '广西壮族自治区', lat: 22.817, lon: 108.3665 },
  { id: null, name: '香港', admin: '香港特别行政区', lat: 22.3193, lon: 114.1694 },
  { id: null, name: '台北', admin: '台湾省', lat: 25.033, lon: 121.5654 },
]

const settingsStorage = storage.defineItem<WeatherSettings | null>('local:weatherSettings', {
  fallback: null,
})

const snapshotStorage = storage.defineItem<{ key: string; snapshot: WeatherSnapshot } | null>(
  'local:weatherSnapshot',
  { fallback: null },
)

/** 实况数据缓存时长 */
export const WEATHER_CACHE_TTL = 10 * 60 * 1000

export async function getWeatherSettings(): Promise<WeatherSettings> {
  const raw = await settingsStorage.getValue()
  return {
    ...DEFAULT_WEATHER_SETTINGS,
    ...raw,
    place: { ...DEFAULT_WEATHER_PLACE, ...raw?.place },
  }
}

export async function saveWeatherSettings(patch: Partial<WeatherSettings>): Promise<void> {
  const current = await getWeatherSettings()
  await settingsStorage.setValue({
    ...current,
    ...patch,
    place: { ...current.place, ...patch.place },
  })
}

/** 监听天气设置变化（弹窗保存后卡片可即时刷新） */
export function watchWeatherSettings(callback: (settings: WeatherSettings) => void) {
  return settingsStorage.watch((value) =>
    callback({
      ...DEFAULT_WEATHER_SETTINGS,
      ...value,
      place: { ...DEFAULT_WEATHER_PLACE, ...value?.place },
    }),
  )
}

export function weatherKind(code: number): WeatherKind {
  if (code === 0) return 'clear'
  if (code === 1 || code === 2) return 'partly'
  if (code === 3) return 'overcast'
  if (code === 45 || code === 48) return 'fog'
  if (code >= 51 && code <= 57) return 'rain'
  if (code >= 61 && code <= 67) return 'rain'
  if (code >= 71 && code <= 77) return 'snow'
  if (code >= 80 && code <= 82) return 'rain'
  if (code === 85 || code === 86) return 'snow'
  if (code >= 95) return 'thunder'
  return 'overcast'
}

export function weatherCacheKey(place: WeatherPlace, unit: TemperatureUnit) {
  return `${place.lat.toFixed(3)},${place.lon.toFixed(3)},${unit}`
}

/** 读取缓存；allowStale 时忽略 TTL（请求失败兜底） */
export async function readCachedWeather(
  place: WeatherPlace,
  unit: TemperatureUnit,
  allowStale = false,
): Promise<WeatherSnapshot | null> {
  const cached = await snapshotStorage.getValue()
  if (!cached || cached.key !== weatherCacheKey(place, unit)) return null
  if (!allowStale && Date.now() - cached.snapshot.fetchedAt > WEATHER_CACHE_TTL) return null
  return cached.snapshot
}

interface ForecastResponse {
  current?: {
    temperature_2m?: number
    relative_humidity_2m?: number
    apparent_temperature?: number
    weather_code?: number
    wind_speed_10m?: number
    wind_direction_10m?: number
    is_day?: number
  }
  daily?: {
    time?: string[]
    weather_code?: number[]
    temperature_2m_max?: number[]
    temperature_2m_min?: number[]
  }
}

export async function fetchWeather(
  place: WeatherPlace,
  unit: TemperatureUnit,
): Promise<WeatherSnapshot> {
  const url = new URL('https://api.open-meteo.com/v1/forecast')
  url.searchParams.set('latitude', place.lat.toFixed(4))
  url.searchParams.set('longitude', place.lon.toFixed(4))
  url.searchParams.set(
    'current',
    'temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,wind_direction_10m,is_day',
  )
  url.searchParams.set('daily', 'weather_code,temperature_2m_max,temperature_2m_min')
  url.searchParams.set('timezone', 'auto')
  url.searchParams.set('forecast_days', '5')
  url.searchParams.set('wind_speed_unit', 'ms')
  if (unit === 'fahrenheit') url.searchParams.set('temperature_unit', 'fahrenheit')

  const response = await fetch(url, { cache: 'no-store' })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  const data = (await response.json()) as ForecastResponse
  const current = data.current
  if (!current || typeof current.temperature_2m !== 'number') {
    throw new Error('天气数据缺失')
  }

  const daily = data.daily
  const days: WeatherDay[] = (daily?.time ?? []).map((date, index) => ({
    date,
    code: daily?.weather_code?.[index] ?? 0,
    min: Math.round(daily?.temperature_2m_min?.[index] ?? 0),
    max: Math.round(daily?.temperature_2m_max?.[index] ?? 0),
  }))

  const snapshot: WeatherSnapshot = {
    placeName: place.name,
    fetchedAt: Date.now(),
    unit,
    now: {
      temperature: Math.round(current.temperature_2m),
      apparent: Math.round(current.apparent_temperature ?? current.temperature_2m),
      humidity: Math.round(current.relative_humidity_2m ?? 0),
      windSpeed: Math.round((current.wind_speed_10m ?? 0) * 10) / 10,
      windDirection: Math.round(current.wind_direction_10m ?? 0),
      code: current.weather_code ?? 0,
      isDay: current.is_day !== 0,
    },
    days,
  }

  await snapshotStorage.setValue({ key: weatherCacheKey(place, unit), snapshot })
  return snapshot
}

/** 先读缓存，缓存缺失或过期才请求 */
export async function loadWeather(
  place: WeatherPlace,
  unit: TemperatureUnit,
  options: { force?: boolean } = {},
): Promise<WeatherSnapshot> {
  if (!options.force) {
    const cached = await readCachedWeather(place, unit)
    if (cached) return cached
  }
  try {
    return await fetchWeather(place, unit)
  } catch (error) {
    const stale = await readCachedWeather(place, unit, true)
    if (stale) return stale
    throw error
  }
}

interface GeocodingResponse {
  results?: {
    id?: number
    name?: string
    admin1?: string
    latitude?: number
    longitude?: number
    country_code?: string
  }[]
}

export async function searchWeatherCities(query: string): Promise<WeatherPlace[]> {
  const keyword = query.trim()
  if (!keyword) return []
  const url = new URL('https://geocoding-api.open-meteo.com/v1/search')
  url.searchParams.set('name', keyword)
  url.searchParams.set('count', '8')
  url.searchParams.set('language', 'zh')
  url.searchParams.set('format', 'json')

  const response = await fetch(url)
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  const data = (await response.json()) as GeocodingResponse
  return (data.results ?? [])
    .filter((item) => typeof item.latitude === 'number' && typeof item.longitude === 'number')
    .map((item) => ({
      id: item.id ?? null,
      name: item.name ?? keyword,
      admin: item.admin1 ?? item.country_code ?? '',
      lat: item.latitude as number,
      lon: item.longitude as number,
    }))
}

export function windDirectionLabel(degree: number, labels: string[]) {
  const index = Math.round(((degree % 360) + 360) % 360 / 45) % 8
  return labels[index] ?? labels[0] ?? ''
}
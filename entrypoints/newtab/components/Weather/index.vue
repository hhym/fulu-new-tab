<script setup lang="ts">
import '@newtab/styles/weather.scss'
import { useDocumentVisibility } from '@vueuse/core'

import { useTranslation } from 'i18next-vue'

import { useAppDialogs } from '@newtab/composables/appDialogs'
import {
  DEFAULT_WEATHER_SETTINGS,
  getWeatherSettings,
  loadWeather,
  watchWeatherSettings,
  weatherKind,
  type WeatherSettings,
  type WeatherSnapshot,
} from '@newtab/shared/weather'

import WeatherIcon from './WeatherIcon.vue'

const { t } = useTranslation('newtab')
const dialogs = useAppDialogs()
const documentVisibility = useDocumentVisibility()

const settings = ref<WeatherSettings>({ ...DEFAULT_WEATHER_SETTINGS })
const snapshot = ref<WeatherSnapshot | null>(null)
const loading = ref(true)
const failed = ref(false)

let refreshTimer: ReturnType<typeof setTimeout> | undefined
let stopWatching: (() => void) | undefined

const unitSuffix = computed(() => (settings.value.unit === 'fahrenheit' ? '°F' : '°C'))
const kind = computed(() => (snapshot.value ? weatherKind(snapshot.value.now.code) : 'clear'))
const description = computed(() => (snapshot.value ? t(`weather.desc.${kind.value}`) : ''))

const forecastDays = computed(() => {
  const days = snapshot.value?.days ?? []
  return days.slice(1, 4).map((day, index) => ({
    ...day,
    label: index === 0 ? t('weather.tomorrow') : index === 1 ? t('weather.dayAfter') : day.date.slice(5).replace('-', '/'),
  }))
})

const showForecast = computed(
  () => settings.value.showForecast && forecastDays.value.length > 0 && !failed.value,
)

function scheduleRefresh(delay = 15 * 60 * 1000) {
  if (refreshTimer) clearTimeout(refreshTimer)
  refreshTimer = setTimeout(async () => {
    if (documentVisibility.value === 'visible') await refresh(true)
    scheduleRefresh()
  }, delay)
}

async function refresh(force = false) {
  if (!settings.value.enabled) return
  if (!snapshot.value) loading.value = true
  try {
    snapshot.value = await loadWeather(settings.value.place, settings.value.unit, { force })
    failed.value = false
  } catch (error) {
    console.error('[weather] 获取天气失败：', error)
    if (!snapshot.value) failed.value = true
  } finally {
    loading.value = false
  }
}

async function hydrate() {
  settings.value = await getWeatherSettings()
  if (!settings.value.enabled) {
    snapshot.value = null
    return
  }
  await refresh(snapshot.value?.placeName !== settings.value.place.name)
}

function openSettings() {
  dialogs.open('weather')
}

onMounted(async () => {
  await hydrate()
  stopWatching = watchWeatherSettings(() => {
    void hydrate()
  })
  scheduleRefresh()
})

onUnmounted(() => {
  if (refreshTimer) clearTimeout(refreshTimer)
  stopWatching?.()
})
</script>

<template>
  <section
    v-if="settings.enabled"
    class="weather"
    role="button"
    tabindex="0"
    :aria-label="t('weather.openSettings')"
    @click="openSettings"
    @keydown.enter.prevent="openSettings"
    @keydown.space.prevent="openSettings"
  >
    <weather-icon
      v-if="snapshot"
      class="weather__icon"
      :code="snapshot.now.code"
      :is-day="snapshot.now.isDay"
      :size="34"
    />
    <div v-if="snapshot" class="weather__now">
      <span class="weather__temp">{{ snapshot.now.temperature }}<small>{{ unitSuffix }}</small></span>
      <span class="weather__city">{{ snapshot.placeName }}</span>
      <span class="weather__desc">{{ description }}</span>
    </div>
    <div v-else class="weather__now">
      <span class="weather__temp weather__temp--placeholder">--</span>
      <span class="weather__city">{{ settings.place.name }}</span>
      <span class="weather__desc">
        {{ failed ? t('weather.failed') : t('weather.loading') }}
      </span>
    </div>

    <ul v-if="showForecast" class="weather__days">
      <li v-for="day in forecastDays" :key="day.date" class="weather__day">
        <span class="weather__day-label">{{ day.label }}</span>
        <weather-icon :code="day.code" :size="18" />
        <span class="weather__day-range">{{ day.min }}° / {{ day.max }}°</span>
      </li>
    </ul>
  </section>
</template>
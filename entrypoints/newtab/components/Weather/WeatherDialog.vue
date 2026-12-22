<script setup lang="ts">
import { useDebounceFn } from '@vueuse/core'

import { ElMessage } from 'element-plus'
import { useTranslation } from 'i18next-vue'
import SearchRound from '~icons/ic/round-search'

import BaseDialog from '../BaseDialog.vue'
import WeatherIcon from './WeatherIcon.vue'
import {
  DEFAULT_WEATHER_SETTINGS,
  getWeatherSettings,
  loadWeather,
  saveWeatherSettings,
  searchWeatherCities,
  weatherKind,
  WEATHER_CITY_PRESETS,
  windDirectionLabel,
  type TemperatureUnit,
  type WeatherPlace,
  type WeatherSettings,
  type WeatherSnapshot,
} from '@newtab/shared/weather'

const opened = defineModel<boolean>({ required: true })
const { t } = useTranslation('newtab')

const DIRECTION_KEYS = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw']

const settings = ref<WeatherSettings>({ ...DEFAULT_WEATHER_SETTINGS })
const snapshot = ref<WeatherSnapshot | null>(null)
const refreshing = ref(false)
const query = ref('')
const searching = ref(false)
const results = ref<WeatherPlace[]>([])

const unitOptions: { label: string; value: TemperatureUnit }[] = [
  { label: t('weather.unitCelsius'), value: 'celsius' },
  { label: t('weather.unitFahrenheit'), value: 'fahrenheit' },
]

const isCurrent = (place: WeatherPlace) =>
  Math.abs(place.lat - settings.value.place.lat) < 0.001 &&
  Math.abs(place.lon - settings.value.place.lon) < 0.001

const description = computed(() =>
  snapshot.value ? t(`weather.desc.${weatherKind(snapshot.value.now.code)}`) : '',
)
const wind = computed(() => {
  const now = snapshot.value?.now
  if (!now) return ''
  const direction = windDirectionLabel(
    now.windDirection,
    DIRECTION_KEYS.map((key) => t(`weather.dir.${key}`)),
  )
  return `${direction} ${now.windSpeed} m/s`
})
const updatedAt = computed(() => {
  if (!snapshot.value) return ''
  return new Date(snapshot.value.fetchedAt).toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  })
})

async function loadDetail(force = false) {
  if (!settings.value.enabled) return
  refreshing.value = true
  try {
    snapshot.value = await loadWeather(settings.value.place, settings.value.unit, { force })
  } catch (error) {
    console.error('[weather] 获取天气失败：', error)
    ElMessage.error(t('weather.failed'))
  } finally {
    refreshing.value = false
  }
}

const runSearch = useDebounceFn(async () => {
  const keyword = query.value.trim()
  if (keyword.length < 1) {
    results.value = []
    return
  }
  searching.value = true
  try {
    results.value = await searchWeatherCities(keyword)
  } catch (error) {
    console.error('[weather] 城市搜索失败：', error)
    results.value = []
  } finally {
    searching.value = false
  }
}, 350)

watch(query, () => {
  void runSearch()
})

async function selectPlace(place: WeatherPlace) {
  await saveWeatherSettings({ place })
  settings.value = { ...settings.value, place }
  query.value = ''
  results.value = []
  await loadDetail(true)
}

async function updateUnit(unit: TemperatureUnit) {
  await saveWeatherSettings({ unit })
  settings.value = { ...settings.value, unit }
  await loadDetail(true)
}

async function updateShowForecast(value: boolean) {
  await saveWeatherSettings({ showForecast: value })
  settings.value = { ...settings.value, showForecast: value }
}

async function updateEnabled(value: boolean) {
  await saveWeatherSettings({ enabled: value })
  settings.value = { ...settings.value, enabled: value }
  if (value) await loadDetail()
}

watch(
  opened,
  async (visible) => {
    if (!visible) return
    settings.value = await getWeatherSettings()
    await loadDetail()
  },
  { immediate: true },
)
</script>

<template>
  <base-dialog
    v-model="opened"
    :title="t('weather.settingsTitle')"
    width="440px"
    container-class="weather-dialog"
  >
    <div class="weather-dialog__hero">
      <weather-icon
        v-if="snapshot"
        :code="snapshot.now.code"
        :is-day="snapshot.now.isDay"
        :size="46"
      />
      <div class="weather-dialog__hero-main">
        <strong class="weather-dialog__temp">
          {{ snapshot ? `${snapshot.now.temperature}°` : '--' }}
        </strong>
        <span class="weather-dialog__place">
          {{ settings.place.name }}
          <template v-if="settings.place.admin"> · {{ settings.place.admin }}</template>
        </span>
        <span class="weather-dialog__desc">{{ description || t('weather.loading') }}</span>
      </div>
      <el-button
        text
        :loading="refreshing"
        :aria-label="t('weather.refresh')"
        @click="loadDetail(true)"
      >
        {{ t('weather.refresh') }}
      </el-button>
    </div>

    <dl v-if="snapshot" class="weather-dialog__facts">
      <div>
        <dt>{{ t('weather.feelsLike') }}</dt>
        <dd>{{ snapshot.now.apparent }}°</dd>
      </div>
      <div>
        <dt>{{ t('weather.humidity') }}</dt>
        <dd>{{ snapshot.now.humidity }}%</dd>
      </div>
      <div>
        <dt>{{ t('weather.wind') }}</dt>
        <dd>{{ wind }}</dd>
      </div>
      <div>
        <dt>{{ t('weather.updatedAt') }}</dt>
        <dd>{{ updatedAt }}</dd>
      </div>
    </dl>

    <el-divider />

    <div class="weather-dialog__field">
      <label class="weather-dialog__label" for="weather-city-search">
        {{ t('weather.city') }}
      </label>
      <el-input
        id="weather-city-search"
        v-model="query"
        clearable
        :placeholder="t('weather.cityPlaceholder')"
      >
        <template #prefix>
          <el-icon><search-round /></el-icon>
        </template>
      </el-input>
    </div>

    <ul v-if="results.length" class="weather-dialog__list">
      <li v-for="place in results" :key="`${place.name}-${place.lat}-${place.lon}`">
        <button type="button" :class="{ 'is-current': isCurrent(place) }" @click="selectPlace(place)">
          <span>{{ place.name }}</span>
          <small>{{ place.admin }}</small>
        </button>
      </li>
    </ul>
    <p v-else-if="query && !searching" class="weather-dialog__note">{{ t('weather.noResult') }}</p>
    <p v-else-if="searching" class="weather-dialog__note">{{ t('weather.searching') }}</p>

    <div v-else class="weather-dialog__presets">
      <button
        v-for="place in WEATHER_CITY_PRESETS"
        :key="place.name"
        type="button"
        :class="{ 'is-current': isCurrent(place) }"
        @click="selectPlace(place)"
      >
        {{ place.name }}
      </button>
    </div>

    <el-divider />

    <div class="weather-dialog__row">
      <span class="weather-dialog__label">{{ t('weather.unit') }}</span>
      <el-radio-group
        :model-value="settings.unit"
        size="small"
        @update:model-value="updateUnit($event as TemperatureUnit)"
      >
        <el-radio-button v-for="option in unitOptions" :key="option.value" :value="option.value">
          {{ option.label }}
        </el-radio-button>
      </el-radio-group>
    </div>
    <div class="weather-dialog__row">
      <span class="weather-dialog__label">{{ t('weather.showForecast') }}</span>
      <el-switch :model-value="settings.showForecast" @change="updateShowForecast($event === true)" />
    </div>
    <div class="weather-dialog__row">
      <span class="weather-dialog__label">{{ t('weather.enabled') }}</span>
      <el-switch :model-value="settings.enabled" @change="updateEnabled($event === true)" />
    </div>
    <p class="weather-dialog__note">{{ t('weather.sourceNote') }}</p>
  </base-dialog>
</template>

<style lang="scss">
.weather-dialog {
  &__hero {
    display: flex;
    gap: 14px;
    align-items: center;
  }

  &__hero-main {
    display: grid;
    flex: 1;
    gap: 2px;
  }

  &__temp {
    font-size: 26px;
    font-variant-numeric: tabular-nums;
    line-height: 1.1;
  }

  &__place {
    font-size: 13px;
    font-weight: 600;
    color: var(--el-text-color-regular);
  }

  &__desc {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  &__facts {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 10px 16px;
    margin: 16px 0 0;

    div {
      padding: 8px 12px;
      background: var(--el-fill-color-light);
      border-radius: 8px;
    }

    dt {
      font-size: 11px;
      color: var(--el-text-color-secondary);
    }

    dd {
      margin: 2px 0 0;
      font-size: 14px;
      font-weight: 600;
    }
  }

  &__field {
    display: grid;
    gap: 8px;
  }

  &__label {
    font-size: 13px;
    font-weight: 600;
  }

  &__list {
    display: grid;
    gap: 6px;
    padding: 0;
    margin: 10px 0 0;
    list-style: none;

    button {
      display: flex;
      gap: 8px;
      align-items: baseline;
      justify-content: space-between;
      width: 100%;
      padding: 8px 12px;
      font-size: 13px;
      color: inherit;
      text-align: left;
      cursor: pointer;
      background: var(--el-fill-color-light);
      border: none;
      border-radius: 8px;

      &:hover {
        background: var(--el-color-primary-light-9);
      }

      small {
        color: var(--el-text-color-secondary);
      }
    }
  }

  &__presets {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 10px;

    button {
      padding: 5px 12px;
      font-size: 12px;
      color: inherit;
      cursor: pointer;
      background: var(--el-fill-color-light);
      border: none;
      border-radius: 999px;

      &:hover,
      &.is-current {
        background: var(--el-color-primary-light-8);
      }
    }
  }

  &__row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 6px 0;
  }

  &__note {
    margin: 8px 0 0;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  .is-current {
    outline: 1px solid var(--el-color-primary);
  }
}
</style>
<script setup lang="ts">
import { useTranslation } from 'i18next-vue'

import { useAppDialogs } from '@newtab/composables/appDialogs'
import {
  DEFAULT_WEATHER_SETTINGS,
  getWeatherSettings,
  saveWeatherSettings,
  watchWeatherSettings,
  type TemperatureUnit,
  type WeatherSettings,
} from '@newtab/shared/weather'

import SettingsSection from './SettingsSection.vue'
import SettingsSwitch from './SettingsSwitch.vue'

const { t } = useTranslation('settings')
const dialogs = useAppDialogs()

const settings = ref<WeatherSettings>({ ...DEFAULT_WEATHER_SETTINGS })

const unitOptions: { label: string; value: TemperatureUnit }[] = [
  { label: t('newtab:weather.unitCelsius'), value: 'celsius' },
  { label: t('newtab:weather.unitFahrenheit'), value: 'fahrenheit' },
]

const placeLabel = computed(() => {
  const { name, admin } = settings.value.place
  return admin && admin !== name ? `${name} · ${admin}` : name
})

function apply(patch: Partial<WeatherSettings>) {
  settings.value = { ...settings.value, ...patch }
  void saveWeatherSettings(patch)
}

getWeatherSettings().then((value) => {
  settings.value = value
})
onMounted(() =>
  watchWeatherSettings((value) => {
    settings.value = value
  }),
)
</script>

<template>
  <div class="settings-page-grid">
    <SettingsSection section="general" grid mobile-open>
      <SettingsSwitch
        class="settings-control-wide"
        :model-value="settings.enabled"
        :label="t('newtab:weather.enabled')"
        :note="t('weather.description')"
        @update:model-value="apply({ enabled: $event })"
      />
    </SettingsSection>

    <SettingsSection v-if="settings.enabled" section="display">
      <div class="settings__item settings__item--horizontal">
        <div class="settings__label">{{ t('weather.currentCity') }}</div>
        <span class="weather-settings__value">{{ placeLabel }}</span>
        <el-button size="small" plain @click="dialogs.open('weather')">
          {{ t('weather.changeCity') }}
        </el-button>
      </div>
      <div class="settings__item settings__item--horizontal">
        <div class="settings__label">{{ t('weather.unit') }}</div>
        <el-radio-group
          :model-value="settings.unit"
          size="small"
          @update:model-value="apply({ unit: $event as TemperatureUnit })"
        >
          <el-radio-button v-for="option in unitOptions" :key="option.value" :value="option.value">
            {{ option.label }}
          </el-radio-button>
        </el-radio-group>
      </div>
      <SettingsSwitch
        :model-value="settings.showForecast"
        :label="t('weather.showForecast')"
        @update:model-value="apply({ showForecast: $event })"
      />
    </SettingsSection>

    <SettingsSection v-if="settings.enabled" section="source">
      <div class="settings__item">
        <div class="settings__label">{{ t('weather.provider') }}</div>
        <p class="settings__item-note">{{ t('weather.providerName') }}</p>
      </div>
    </SettingsSection>
  </div>
</template>

<style lang="scss">
.weather-settings__value {
  font-size: 13px;
  color: var(--el-text-color-regular);
}
</style>
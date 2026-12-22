<script setup lang="ts">
import Cloudy from '~icons/fluent/weather-cloudy-24-filled'
import Fog from '~icons/fluent/weather-fog-24-filled'
import Moon from '~icons/fluent/weather-moon-24-filled'
import PartlyCloudyDay from '~icons/fluent/weather-partly-cloudy-day-24-filled'
import PartlyCloudyNight from '~icons/fluent/weather-partly-cloudy-night-24-filled'
import Rain from '~icons/fluent/weather-rain-24-filled'
import Snow from '~icons/fluent/weather-snow-24-filled'
import Sunny from '~icons/fluent/weather-sunny-24-filled'
import Thunderstorm from '~icons/fluent/weather-thunderstorm-24-filled'

import { weatherKind } from '@newtab/shared/weather'

const props = withDefaults(defineProps<{ code: number; isDay?: boolean; size?: number }>(), {
  isDay: true,
  size: 24,
})

const icon = computed(() => {
  const kind = weatherKind(props.code)
  if (kind === 'clear') return props.isDay ? Sunny : Moon
  if (kind === 'partly') return props.isDay ? PartlyCloudyDay : PartlyCloudyNight
  if (kind === 'fog') return Fog
  if (kind === 'rain') return Rain
  if (kind === 'snow') return Snow
  if (kind === 'thunder') return Thunderstorm
  return Cloudy
})
</script>

<template>
  <component
    :is="icon"
    class="weather-icon"
    :style="{ width: `${size}px`, height: `${size}px` }"
    aria-hidden="true"
  />
</template>

<style lang="scss">
.weather-icon {
  display: block;
  flex-shrink: 0;
  filter: drop-shadow(0 2px 6px rgb(0 0 0 / 35%));
}
</style>
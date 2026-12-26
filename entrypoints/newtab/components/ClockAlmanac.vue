<script lang="ts" setup>
import '@newtab/styles/clock-almanac.scss'

import type { AlmanacInfo } from '@newtab/shared/almanac'

import { getAlmanac, getAlmanacSync, isAlmanacLibReady } from '@newtab/shared/almanac'

const props = defineProps<{
  /** 当前时间 */
  now: Date
  hour: string
  minute: string
  second: string
  meridiem: string
  /** 已本地化的星期，如「星期六」 */
  weekday: string
  /** 主字号（沿用时钟字号设置） */
  size: number
  /** 日期字号（沿用时钟日期字号设置） */
  dateSize: number
  showSeconds: boolean
  showMeridiem: boolean
}>()

const info = shallowRef<AlmanacInfo>()
const ready = ref(isAlmanacLibReady())

function refresh(now: Date) {
  const hit = getAlmanacSync(now)
  if (hit) {
    info.value = hit
    ready.value = true
    return
  }
  void getAlmanac(now)
    .then((res) => {
      info.value = res
      ready.value = true
    })
    .catch((error: unknown) => {
      console.error('[almanac] Failed to load almanac data:', error)
    })
}

// 只在「日期」或「时辰」变化时重算，秒级走动不触发
watch(
  () => [props.now.getFullYear(), props.now.getMonth(), props.now.getDate(), props.now.getHours()],
  () => refresh(props.now),
  { immediate: true },
)

const dayNumber = computed(() => props.now.getDate())
// 老黄历概念本身是中文的，星期固定用中文，不随界面语言变化
const weekdayCn = computed(() => `星期${'日一二三四五六'[props.now.getDay()]}`)
const luckText = computed(() =>
  info.value?.tianShenLuck === '吉' ? '黄道吉日' : info.value ? '黑道凶日' : '',
)
const ornaments = computed(() => {
  const list: string[] = []
  if (info.value?.jieQi) list.push(`节气 ${info.value.jieQi}`)
  if (info.value?.festivals?.length) list.push(info.value.festivals.join(' · '))
  return list
})
</script>

<template>
  <div class="almanac noselect">
    <div class="almanac__top">
      <span class="almanac__tag">老黄历</span>
      <template v-if="info">
        <span class="almanac__ganzhi">{{ info.yearGz }}年 · {{ info.zodiac }}</span>
        <span class="almanac__huangdi">{{ info.huangdi }}</span>
      </template>
    </div>

    <div class="almanac__body">
      <div class="almanac__main">
        <div class="almanac__clock">
          <span class="almanac__time" :style="{ fontSize: `${size}px` }">
            <span>{{ hour }}</span>
            <span class="almanac__colon">:</span>
            <span>{{ minute }}</span>
            <span v-if="showSeconds" class="almanac__second">:{{ second }}</span>
          </span>
          <span v-if="showMeridiem" class="almanac__meridiem">{{ meridiem }}</span>
        </div>
        <div class="almanac__lunar" :style="{ fontSize: `${dateSize}px` }">
          <span v-if="info">农历{{ info.lunarMonthDay }}</span>
          <span class="almanac__week">{{ weekdayCn }}</span>
        </div>
        <div v-if="info" class="almanac__pillars">
          年 {{ info.yearGz }} · 月 {{ info.monthGz }} · 日 {{ info.dayGz }} · {{ info.naYin }}
        </div>
      </div>
      <div class="almanac__seal" :class="{ 'almanac__seal--bad': info?.tianShenLuck !== '吉' }">
        <span class="almanac__seal-day">{{ dayNumber }}</span>
        <span class="almanac__seal-luck">{{ luckText }}</span>
      </div>
    </div>

    <div v-if="info" class="almanac__yiji">
      <div class="almanac__row">
        <b class="almanac__key almanac__key--yi">宜</b>
        <span class="almanac__value">{{ info.yi.join(' ') || '无' }}</span>
      </div>
      <div class="almanac__row">
        <b class="almanac__key almanac__key--ji">忌</b>
        <span class="almanac__value">{{ info.ji.join(' ') || '无' }}</span>
      </div>
    </div>

    <div v-if="info" class="almanac__meta">
      值神 {{ info.tianShen }}（{{ info.tianShenLuck }}） · 建除 {{ info.zhiXing }} · 星宿
      {{ info.xiu }} · 冲{{ info.chong }}煞{{ info.sha }}
    </div>
    <div v-if="info" class="almanac__meta">
      财神{{ info.caiPos }} · 喜神{{ info.xiPos }} · 福神{{ info.fuPos }}
    </div>
    <div v-if="info" class="almanac__meta almanac__meta--dim">
      彭祖百忌　{{ info.pengZuGan }} · {{ info.pengZuZhi }}
    </div>

    <div v-if="info" class="almanac__foot">
      <span class="almanac__shichen">
        {{ info.timeZhi }}时 · {{ info.timeGz }} · {{ info.timeTianShen }}（{{
          info.timeTianShenLuck
        }}）
      </span>
      <span v-for="item in ornaments" :key="item" class="almanac__ornament">{{ item }}</span>
      <span v-if="!ready" class="almanac__ornament">历法载入中…</span>
    </div>
  </div>
</template>
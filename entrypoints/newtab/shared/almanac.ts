/**
 * 老黄历数据（农历 + 择日）
 *
 * 与「福禄老黄历」桌面版同源：桌面版用 lunar_rust（6tail/lunar 的 Rust 移植），
 * 这里用同一套算法的 JS 版 lunar-javascript，字段名一一对应，宜忌/值神/彭祖百忌等结果一致。
 * 体积较大（压缩后约 60 KB），只在钟面皮肤切到「老黄历」时才动态载入。
 */

export interface AlmanacInfo {
  /** 农历月日，如「冬月十八」 */
  lunarMonthDay: string
  lunarYearCn: string
  /** 「丙午」 */
  yearGz: string
  monthGz: string
  dayGz: string
  /** 「马」 */
  zodiac: string
  /** 黄帝纪年，如「黄帝4723年」 */
  huangdi: string
  yi: string[]
  ji: string[]
  /** 「天刑」 */
  tianShen: string
  /** 「吉」/「凶」 */
  tianShenLuck: string
  /** 建除十二神，如「开」 */
  zhiXing: string
  /** 二十八宿，如「胃」 */
  xiu: string
  /** 纳音，如「山头火」 */
  naYin: string
  /** 冲煞，如「(戊辰)龙」 */
  chong: string
  /** 煞方，如「北」 */
  sha: string
  caiPos: string
  xiPos: string
  fuPos: string
  pengZuGan: string
  pengZuZhi: string
  jieQi: string
  festivals: string[]
  /** 时辰，如「亥」 */
  timeZhi: string
  /** 时干支，如「乙亥」 */
  timeGz: string
  timeTianShen: string
  timeTianShenLuck: string
}

type LunarLib = typeof import('@newtab/vendor/lunar-javascript.js')

let libTask: Promise<LunarLib> | undefined
const cache = new Map<string, AlmanacInfo>()
let cachedLib: LunarLib | undefined

/** 只在启用老黄历钟面时调用一次，避免把 400 KB 的历法表塞进主包 */
export function ensureAlmanacLib(): Promise<LunarLib> {
  libTask ??= import('@newtab/vendor/lunar-javascript.js')
    .then((lib) => {
      cachedLib = lib
      return lib
    })
    .catch((error) => {
      libTask = undefined
      throw error
    })
  return libTask
}

export function isAlmanacLibReady() {
  return Boolean(cachedLib)
}

const CN_DIGIT = ['〇', '一', '二', '三', '四', '五', '六', '七', '八', '九']

function cnYear(year: number) {
  return String(year)
    .split('')
    .map((d) => CN_DIGIT[Number(d)] ?? d)
    .join('')
}

const CN_MONTH: Record<number, string> = {
  1: '正',
  2: '二',
  3: '三',
  4: '四',
  5: '五',
  6: '六',
  7: '七',
  8: '八',
  9: '九',
  10: '十',
  11: '冬',
  12: '腊',
}

function cacheKey(date: Date) {
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}-${date.getHours()}`
}

function build(lib: LunarLib, date: Date): AlmanacInfo {
  const lunar = lib.Solar.fromYmdHms(
    date.getFullYear(),
    date.getMonth() + 1,
    date.getDate(),
    date.getHours(),
    date.getMinutes(),
    date.getSeconds(),
  ).getLunar()

  // lunar-javascript 的 getMonth 是闰月取负数的形式，取绝对值后查中文月名
  const month = Math.abs(lunar.getMonth())
  const lunarMonth = CN_MONTH[month] ?? `${month}`

  return {
    lunarMonthDay: `${lunarMonth}月${lunar.getDayInChinese()}`,
    lunarYearCn: `${cnYear(lunar.getYear())}年`,
    yearGz: lunar.getYearInGanZhi(),
    monthGz: lunar.getMonthInGanZhi(),
    dayGz: lunar.getDayInGanZhi(),
    zodiac: lunar.getYearShengXiao(),
    huangdi: `黄帝${lunar.getYear() + 2697}年`,
    yi: lunar.getDayYi(),
    ji: lunar.getDayJi(),
    tianShen: lunar.getDayTianShen(),
    tianShenLuck: lunar.getDayTianShenLuck(),
    zhiXing: lunar.getZhiXing(),
    xiu: lunar.getXiu(),
    naYin: lunar.getDayNaYin(),
    chong: lunar.getDayChongDesc(),
    sha: lunar.getDaySha(),
    caiPos: lunar.getDayPositionCaiDesc(),
    xiPos: lunar.getDayPositionXiDesc(),
    fuPos: lunar.getDayPositionFuDesc(),
    pengZuGan: lunar.getPengZuGan(),
    pengZuZhi: lunar.getPengZuZhi(),
    jieQi: lunar.getJieQi(),
    festivals: lunar.getFestivals(),
    timeZhi: lunar.getTimeZhi(),
    timeGz: lunar.getTimeInGanZhi(),
    timeTianShen: lunar.getTimeTianShen(),
    timeTianShenLuck: lunar.getTimeTianShenLuck(),
  }
}

/** 同步取（库已载入时）；未载入返回 undefined，由调用方负责 ensure */
export function getAlmanacSync(date: Date): AlmanacInfo | undefined {
  if (!cachedLib) return undefined
  const key = cacheKey(date)
  const hit = cache.get(key)
  if (hit) return hit
  const info = build(cachedLib, date)
  cache.set(key, info)
  // 只留最近两天，避免常开标签页无限增长
  if (cache.size > 48) {
    const first = cache.keys().next().value
    if (first) cache.delete(first)
  }
  return info
}

export async function getAlmanac(date: Date): Promise<AlmanacInfo> {
  const lib = await ensureAlmanacLib()
  cachedLib = lib
  const key = cacheKey(date)
  const hit = cache.get(key)
  if (hit) return hit
  const info = build(lib, date)
  cache.set(key, info)
  return info
}
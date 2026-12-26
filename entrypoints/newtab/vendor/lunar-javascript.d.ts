// lunar-javascript 的本地收录版（见 lunar-javascript.js），只声明本项目用到的部分
export interface LunarDate {
  getYear(): number
  getMonth(): number
  getDay(): number
  getMonthInChinese(): string
  getDayInChinese(): string
  getYearInGanZhi(): string
  getMonthInGanZhi(): string
  getDayInGanZhi(): string
  getYearShengXiao(): string
  getDayYi(): string[]
  getDayJi(): string[]
  getDayTianShen(): string
  getDayTianShenLuck(): string
  getZhiXing(): string
  getXiu(): string
  getDayNaYin(): string
  getDayChongDesc(): string
  getDaySha(): string
  getPengZuGan(): string
  getPengZuZhi(): string
  getDayPositionCaiDesc(): string
  getDayPositionXiDesc(): string
  getDayPositionFuDesc(): string
  getJieQi(): string
  getFestivals(): string[]
  getTimeZhi(): string
  getTimeInGanZhi(): string
  getTimeTianShen(): string
  getTimeTianShenLuck(): string
}

export interface SolarDate {
  getLunar(): LunarDate
}

export interface LunarExports {
  Solar: {
    fromYmdHms(
      year: number,
      month: number,
      day: number,
      hour: number,
      minute: number,
      second: number,
    ): SolarDate
    fromDate(date: Date): SolarDate
  }
}

export const Solar: LunarExports['Solar']
declare const lunar: LunarExports
export default lunar
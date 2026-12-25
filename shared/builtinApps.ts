import { browser, type PublicPath } from 'wxt/browser'

import noteIconUrl from '@newtab/assets/note.svg?url&no-inline'
import recorderIconUrl from '@newtab/assets/recorder.svg?url&no-inline'
import lingqianIconUrl from '@newtab/assets/lingqian.svg?url&no-inline'
import guanyinIconUrl from '@newtab/assets/guanyin.svg?url&no-inline'
import jinqianIconUrl from '@newtab/assets/jinqian.svg?url&no-inline'

export const BUILT_IN_APP_URL_PREFIX = 'lemon-new-tab://app/'

export const builtInApps = {
  note: {
    id: 'note',
    titleKey: 'builtinApps.note',
    iconUrl: noteIconUrl,
  },
  recorder: {
    id: 'recorder',
    titleKey: 'builtinApps.recorder',
    iconUrl: recorderIconUrl,
    /** 页面型应用：以扩展内页面在新标签页中打开，不走对话框 */
    page: '/apps/recorder.html' as PublicPath,
  },
  lingqian: {
    id: 'lingqian',
    titleKey: 'builtinApps.lingqian',
    iconUrl: lingqianIconUrl,
    /** 页面型应用：灵签 · 卡片抽签 */
    page: '/apps/lingqian.html' as PublicPath,
  },
  guanyin: {
    id: 'guanyin',
    titleKey: 'builtinApps.guanyin',
    iconUrl: guanyinIconUrl,
    /** 页面型应用：观音灵课 · 五钱掷卦 */
    page: '/apps/guanyin.html' as PublicPath,
  },
  jinqian: {
    id: 'jinqian',
    titleKey: 'builtinApps.jinqian',
    iconUrl: jinqianIconUrl,
    /** 页面型应用：金钱卦 · 六十四卦金钱课 */
    page: '/apps/jinqian.html' as PublicPath,
  },
} as const

export type BuiltInAppId = keyof typeof builtInApps
/** 以对话框形态打开的内置应用，需要同时在 appDialogs 中注册同名对话框 */
export type DialogBuiltInAppId = 'note'

export function builtInAppUrl(id: BuiltInAppId): string {
  return `${BUILT_IN_APP_URL_PREFIX}${id}`
}

export function isBuiltInAppId(value: unknown): value is BuiltInAppId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(builtInApps, value)
}

export function isDialogBuiltInApp(id: BuiltInAppId): id is DialogBuiltInAppId {
  return builtInAppPage(id) === null
}

/** 取页面型应用的扩展内页面路径，对话框型应用返回 null */
export function builtInAppPage(id: BuiltInAppId): PublicPath | null {
  return (builtInApps[id] as { page?: PublicPath }).page ?? null
}

/** 在新标签页中打开页面型内置应用；非页面型返回 false */
export function openBuiltInAppPage(id: BuiltInAppId): boolean {
  const page = builtInAppPage(id)
  if (!page) return false
  void browser.tabs.create({ url: browser.runtime.getURL(page) })
  return true
}

export function getBuiltInAppId(url: string): BuiltInAppId | null {
  if (!url.startsWith(BUILT_IN_APP_URL_PREFIX)) return null
  const id = url.slice(BUILT_IN_APP_URL_PREFIX.length)
  return isBuiltInAppId(id) ? id : null
}

export function resolveBuiltInAppId(value: { appId?: unknown; url: string }): BuiltInAppId | null {
  if (isBuiltInAppId(value.appId)) return value.appId
  return getBuiltInAppId(value.url)
}
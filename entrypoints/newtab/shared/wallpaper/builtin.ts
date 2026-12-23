import dashengUrl from '@newtab/assets/wallpapers/builtin-dasheng.gif?url&no-inline'
import farewellDinnerUrl from '@newtab/assets/wallpapers/builtin-farewell-dinner.jpg?url&no-inline'
import jinguangUrl from '@newtab/assets/wallpapers/builtin-jinguang.jpg?url&no-inline'
import wukongUrl from '@newtab/assets/wallpapers/builtin-wukong.jpg?url&no-inline'

import { BgType } from '@/shared/enums'
import { sha256Hex } from '@/shared/json'
import { useSettingsStore } from '@/shared/settings'
import { idbGet, idbSet } from '@/shared/storage/idb'
import { prepareWallpaperImport, readWallpaperLibrary } from '@/shared/wallpaperLibrary'

import { readWallpaperMetadata } from './thumbnail'

interface BuiltinWallpaper {
  id: string
  url: string
  mimeType: string
  mediaType: 'image' | 'video'
}

/** 随扩展内置的壁纸，首次启动时导入本地壁纸库。 */
export const builtinWallpapers: readonly BuiltinWallpaper[] = [
  { id: 'builtin-dasheng', url: dashengUrl, mimeType: 'image/gif', mediaType: 'image' },
  {
    id: 'builtin-farewell-dinner',
    url: farewellDinnerUrl,
    mimeType: 'image/jpeg',
    mediaType: 'image',
  },
  { id: 'builtin-jinguang', url: jinguangUrl, mimeType: 'image/jpeg', mediaType: 'image' },
  { id: 'builtin-wukong', url: wukongUrl, mimeType: 'image/jpeg', mediaType: 'image' },
]

/** 播种标记，避免用户删除内置壁纸后又被重新导入。 */
const SEED_FLAG = 'builtinWallpapers:v1'

let seeding: Promise<void> | null = null

async function importBuiltinWallpaper(item: BuiltinWallpaper): Promise<boolean> {
  const res = await fetch(item.url)
  if (!res.ok) throw new Error(`Failed to load builtin wallpaper: ${item.id}`)
  const blob = new Blob([await res.blob()], { type: item.mimeType })
  const sha256 = await sha256Hex(await blob.arrayBuffer())
  const commit = await prepareWallpaperImport(
    'light',
    { id: item.id, mediaType: item.mediaType, mimeType: item.mimeType, sha256 },
    blob,
    () => readWallpaperMetadata(blob).catch(() => ({ metadata: { metadataFailed: true } })),
  )
  const id = await commit()
  return id === item.id
}

/**
 * 把内置壁纸导入本地壁纸库。
 * 只在首次成功导入时切换到本地壁纸，之后尊重用户的设置与删除操作。
 */
export async function seedBuiltinWallpapers(): Promise<void> {
  if (seeding) return seeding
  seeding = (async () => {
    try {
      if (await idbGet('wallpaperLibrary', SEED_FLAG)) return
      const before = await readWallpaperLibrary()
      const hadWallpapers = before.light.items.length > 0 || before.dark.items.length > 0

      const imported: string[] = []
      for (const item of builtinWallpapers) {
        try {
          if (await importBuiltinWallpaper(item)) imported.push(item.id)
        } catch (error) {
          console.warn('[wallpaper] Builtin wallpaper import failed:', item.id, error)
        }
      }
      if (!imported.length) return
      await idbSet('wallpaperLibrary', SEED_FLAG, true)

      const settings = useSettingsStore()
      // 用户已有自己的壁纸或背景时只补充图库，不擅自切换背景。
      if (hadWallpapers || settings.background.bgType === BgType.Local) return
      settings.background.bgType = BgType.Local
      settings.background.rotation.enabled = true
      settings.background.rotation.order = 'random'
      await settings.save()
    } catch (error) {
      console.warn('[wallpaper] Builtin wallpaper seeding failed:', error)
    } finally {
      seeding = null
    }
  })()
  return seeding
}
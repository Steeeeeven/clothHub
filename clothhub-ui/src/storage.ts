import type { Avatar, ClothingItem, Outfit } from './types'
import type { CanvasDraft } from './types'

const CLOTHES_KEY = 'clothhub_clothes'
const OUTFITS_KEY = 'clothhub_outfits'
const AVATARS_KEY = 'clothhub_avatars'
const CANVAS_DRAFT_KEY = 'clothhub_outfit_canvas_draft'

export interface PersistedState {
  clothes: ClothingItem[]
  outfits: Outfit[]
  // avatars 单独通过 AVATARS_KEY 管理，这里暂不使用
}

function readArray<T>(key: string): T[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed as T[]
  } catch {
    return []
  }
}

function writeArray<T>(key: string, value: T[]): void {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(key, JSON.stringify(value))
}

export function loadClothes(): ClothingItem[] {
  return readArray<ClothingItem>(CLOTHES_KEY)
}

export function saveClothes(items: ClothingItem[]): void {
  writeArray(CLOTHES_KEY, items)
}

export function loadOutfits(): Outfit[] {
  return readArray<Outfit>(OUTFITS_KEY)
}

export function saveOutfits(items: Outfit[]): void {
  writeArray(OUTFITS_KEY, items)
}

export function loadAvatars(): Avatar[] {
  return readArray<Avatar>(AVATARS_KEY)
}

export function saveAvatars(items: Avatar[]): void {
  writeArray(AVATARS_KEY, items)
}

function readJson<T>(key: string): T | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return null
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}

function writeJson(key: string, value: unknown): void {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(key, JSON.stringify(value))
}

export function loadCanvasDraft(): CanvasDraft | null {
  return readJson<CanvasDraft>(CANVAS_DRAFT_KEY)
}

export function saveCanvasDraft(draft: CanvasDraft): void {
  writeJson(CANVAS_DRAFT_KEY, draft)
}



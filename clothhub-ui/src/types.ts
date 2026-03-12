export type ClothingCategory = 'TOP' | 'BOTTOM' | 'SHOES' | 'HAT'

export type Season = 'SPRING' | 'SUMMER' | 'AUTUMN' | 'WINTER'

export interface ClothingItem {
  id: string
  name: string
  category: ClothingCategory
  color?: string
  seasons: Season[]
  styleTags: string[]
  imageUrl?: string
  notes?: string
  createdAt: string
  updatedAt: string
}

export interface OutfitItemPlacement {
  clothingItemId: string
  x: number
  y: number
  scale: number
  rotation: number
  zIndex: number
}

export interface Outfit {
  id: string
  name: string
  description?: string
  thumbnailUrl?: string
  avatarId?: string
  createdAt: string
  updatedAt: string
  items: OutfitItemPlacement[]
}

export interface Avatar {
  id: string
  name?: string
  imageUrl: string
  createdAt: string
  updatedAt: string
}

/** 画布草稿：未保存的当前穿搭状态，用于刷新后恢复 */
export interface CanvasDraft {
  currentAvatarId: string | null
  currentOutfitId: string | null
  currentOutfitItems: OutfitItemPlacement[]
}



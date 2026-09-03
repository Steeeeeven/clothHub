import type { ClothingCategory, Season } from './types'

export const categoryLabels: Record<ClothingCategory, string> = {
  TOP: '上衣',
  BOTTOM: '裤子',
  SHOES: '鞋子',
  HAT: '帽子',
}

export const seasonLabels: Record<Season, string> = {
  SPRING: '春',
  SUMMER: '夏',
  AUTUMN: '秋',
  WINTER: '冬',
}

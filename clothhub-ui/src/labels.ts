import type { ClothingCategory, ClothingStorageStatus, Season } from './types'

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

export const storageStatusLabels: Record<ClothingStorageStatus, string> = {
  ACTIVE: '可穿',
  STORED: '换季收纳',
  LAUNDRY: '待清洗',
  REPAIR: '待维修',
  RETIRED: '已淘汰',
  DONATED: '已捐赠',
}

import type { Avatar, ClothingItem, OutfitItemPlacement } from './types'
import { imageUrlFor } from './api'

const CANVAS_WIDTH = 800
const CANVAS_HEIGHT = 1333

function loadImage(source: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('无法加载图片'))
    image.src = source
  })
}

function defaultWidth(item: ClothingItem) {
  if (item.category === 'TOP') return 300
  if (item.category === 'BOTTOM') return 250
  if (item.category === 'SHOES') return 190
  return 170
}

export async function renderOutfitImage(
  avatar: Avatar | undefined,
  placements: OutfitItemPlacement[],
  clothes: ClothingItem[],
) {
  const canvas = document.createElement('canvas')
  canvas.width = CANVAS_WIDTH
  canvas.height = CANVAS_HEIGHT
  const context = canvas.getContext('2d')
  if (!context) throw new Error('浏览器不支持图片导出')

  context.fillStyle = '#f8fafc'
  context.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT)
  context.fillStyle = '#94a3b8'
  context.font = '24px system-ui'
  context.textAlign = 'center'

  if (avatar?.imageUrl) {
    try {
      const image = await loadImage(imageUrlFor(avatar.imageUrl))
      const width = 208
      const height = Math.min(300, (image.naturalHeight / image.naturalWidth) * width)
      context.drawImage(image, (CANVAS_WIDTH - width) / 2, 80, width, height)
    } catch {
      context.fillText('人物头像', CANVAS_WIDTH / 2, 170)
    }
  } else {
    context.fillText('人物头像', CANVAS_WIDTH / 2, 170)
  }

  const byId = new Map(clothes.map((item) => [item.id, item]))
  for (const placement of [...placements].sort((a, b) => a.zIndex - b.zIndex)) {
    const item = byId.get(placement.clothingItemId)
    if (!item?.imageUrl) continue
    try {
      const image = await loadImage(imageUrlFor(item.imageUrl))
      const width = defaultWidth(item) * placement.scale
      const height = (image.naturalHeight / image.naturalWidth) * width
      context.save()
      context.translate(placement.x * CANVAS_WIDTH, placement.y * CANVAS_HEIGHT)
      context.rotate((placement.rotation * Math.PI) / 180)
      context.drawImage(image, -width / 2, -height / 2, width, height)
      context.restore()
    } catch {
      // A deleted image should not prevent the rest of the outfit from exporting.
    }
  }
  return canvas.toDataURL('image/jpeg', 0.86)
}

export function downloadDataUrl(dataUrl: string, fileName: string) {
  const link = document.createElement('a')
  link.href = dataUrl
  link.download = fileName
  link.click()
}

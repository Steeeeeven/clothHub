import crypto from 'crypto'
import { Router, type Request, type Response } from 'express'
import { getDb } from '../db'
import { errorResponse, HttpError } from '../errors'
import { deleteImage, saveImage, stageImageDeletion, type StagedImageDeletion } from '../image-storage'
import type { ClothingCategory, ClothingItem, ClothingStorageStatus, Season } from '../models'
import { clothingInputSchema } from '../validation'

const router = Router()

function toClothing(row: Record<string, unknown>): ClothingItem {
  return {
    id: row.id as string,
    name: row.name as string,
    category: row.category as ClothingCategory,
    color: (row.color as string) || undefined,
    seasons: JSON.parse((row.seasons as string) || '[]') as Season[],
    styleTags: JSON.parse((row.styleTags as string) || '[]') as string[],
    imageUrl: (row.imageUrl as string) || undefined,
    notes: (row.notes as string) || undefined,
    memberId: (row.memberId as string) || undefined,
    storageStatus: ((row.storageStatus as ClothingStorageStatus) || 'ACTIVE'),
    storageLocation: (row.storageLocation as string) || undefined,
    wearCount: Number(row.wearCount ?? 0),
    lastWornAt: (row.lastWornAt as string) || undefined,
    createdAt: row.createdAt as string,
    updatedAt: row.updatedAt as string,
  }
}

async function resolveImage(imageUrl: string | undefined): Promise<{ imageUrl?: string; savedUrl?: string }> {
  if (!imageUrl) return {}
  if (imageUrl.startsWith('data:')) {
    const savedUrl = await saveImage('clothes', imageUrl)
    return { imageUrl: savedUrl, savedUrl }
  }
  if (/^\/uploads\/clothes\/[A-Za-z0-9-]+\.(?:png|jpg|webp)$/.test(imageUrl)) return { imageUrl }
  throw new HttpError(400, '衣物图片必须是新上传的图片或本衣物已有的图片地址')
}

router.get('/', async (_req: Request, res: Response) => {
  try {
    const db = await getDb()
    const rows = await db.all('SELECT * FROM clothes ORDER BY createdAt DESC') as Record<string, unknown>[]
    res.json(rows.map(toClothing))
  } catch (error) {
    console.error(error)
    const response = errorResponse(error)
    res.status(response.status).json(response.body)
  }
})

router.get('/:id/impact', async (req: Request, res: Response) => {
  try {
    const db = await getDb()
    const clothing = await db.get('SELECT id FROM clothes WHERE id = ?', req.params.id)
    if (!clothing) throw new HttpError(404, '衣物不存在')
    const result = await db.get(
      'SELECT COUNT(DISTINCT outfitId) AS count FROM outfit_items WHERE clothingItemId = ?',
      req.params.id,
    ) as { count: number }
    res.json({ affectedOutfitCount: result.count })
  } catch (error) {
    console.error(error)
    const response = errorResponse(error)
    res.status(response.status).json(response.body)
  }
})

router.post('/', async (req: Request, res: Response) => {
  let savedImageUrl: string | undefined
  let persisted = false
  try {
    const body = clothingInputSchema.parse(req.body)
    const id = body.id ?? crypto.randomUUID()
    const image = await resolveImage(body.imageUrl)
    savedImageUrl = image.savedUrl
    const now = new Date().toISOString()
    const db = await getDb()
    await db.run(
      `INSERT INTO clothes (id, name, category, color, seasons, styleTags, imageUrl, notes, memberId, storageStatus, storageLocation, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      body.name,
      body.category,
      body.color ?? null,
      JSON.stringify(body.seasons),
      JSON.stringify(body.styleTags),
      image.imageUrl ?? null,
      body.notes ?? null,
      body.memberId ?? null,
      body.storageStatus,
      body.storageLocation ?? null,
      now,
      now,
    )
    persisted = true
    const row = await db.get('SELECT * FROM clothes WHERE id = ?', id) as Record<string, unknown>
    res.status(201).json(toClothing(row))
  } catch (error) {
    if (savedImageUrl && !persisted) await deleteImage(savedImageUrl)
    console.error(error)
    const response = errorResponse(error)
    res.status(response.status).json(response.body)
  }
})

router.put('/:id', async (req: Request, res: Response) => {
  let savedImageUrl: string | undefined
  let persisted = false
  let stagedOldImage: StagedImageDeletion | undefined
  try {
    const body = clothingInputSchema.omit({ id: true }).parse(req.body)
    const db = await getDb()
    const existing = await db.get('SELECT imageUrl FROM clothes WHERE id = ?', req.params.id) as { imageUrl: string | null } | undefined
    if (!existing) throw new HttpError(404, '衣物不存在')
    const image = await resolveImage(body.imageUrl)
    savedImageUrl = image.savedUrl
    const finalImageUrl = image.imageUrl ?? existing.imageUrl
    if (savedImageUrl && existing.imageUrl !== savedImageUrl) {
      stagedOldImage = await stageImageDeletion(existing.imageUrl)
    }
    const now = new Date().toISOString()
    await db.run(
      `UPDATE clothes SET name = ?, category = ?, color = ?, seasons = ?, styleTags = ?, imageUrl = ?, notes = ?, memberId = ?, storageStatus = ?, storageLocation = ?, updatedAt = ?
       WHERE id = ?`,
      body.name,
      body.category,
      body.color ?? null,
      JSON.stringify(body.seasons),
      JSON.stringify(body.styleTags),
      finalImageUrl ?? null,
      body.notes ?? null,
      body.memberId ?? null,
      body.storageStatus,
      body.storageLocation ?? null,
      now,
      req.params.id,
    )
    persisted = true
    if (stagedOldImage) await stagedOldImage.cleanup().catch((error: unknown) => console.error('Failed to remove replaced image', error))
    const row = await db.get('SELECT * FROM clothes WHERE id = ?', req.params.id) as Record<string, unknown>
    res.json(toClothing(row))
  } catch (error) {
    if (stagedOldImage && !persisted) await stagedOldImage.restore()
    if (savedImageUrl && !persisted) await deleteImage(savedImageUrl)
    console.error(error)
    const response = errorResponse(error)
    res.status(response.status).json(response.body)
  }
})

router.post('/:id/wear', async (req: Request, res: Response) => {
  try {
    const db = await getDb()
    const now = new Date().toISOString()
    const result = await db.run(
      "UPDATE clothes SET wearCount = wearCount + 1, lastWornAt = ? WHERE id = ? AND storageStatus = 'ACTIVE'",
      now,
      req.params.id,
    )
    if ((result as { changes: number }).changes === 0) {
      const existing = await db.get('SELECT id FROM clothes WHERE id = ?', req.params.id)
      if (!existing) throw new HttpError(404, '衣物不存在')
      throw new HttpError(409, '只有状态为“可穿”的衣物可以记录穿着')
    }
    const row = await db.get('SELECT * FROM clothes WHERE id = ?', req.params.id) as Record<string, unknown>
    res.json(toClothing(row))
  } catch (error) {
    console.error(error)
    const response = errorResponse(error)
    res.status(response.status).json(response.body)
  }
})

router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const db = await getDb()
    const row = await db.get('SELECT imageUrl FROM clothes WHERE id = ?', req.params.id) as { imageUrl: string | null } | undefined
    if (!row) throw new HttpError(404, '衣物不存在')
    const impact = await db.get(
      'SELECT COUNT(DISTINCT outfitId) AS count FROM outfit_items WHERE clothingItemId = ?',
      req.params.id,
    ) as { count: number }
    if (impact.count > 0 && req.query.confirmOutfitImpact !== 'true') {
      throw new HttpError(409, '该衣物已被套装使用，请确认后再删除', { affectedOutfitCount: impact.count })
    }
    const stagedImage = await stageImageDeletion(row.imageUrl)
    try {
      await db.run('DELETE FROM clothes WHERE id = ?', req.params.id)
    } catch (error) {
      await stagedImage.restore()
      throw error
    }
    await stagedImage.cleanup().catch((error: unknown) => console.error('Failed to remove deleted image', error))
    res.status(204).send()
  } catch (error) {
    console.error(error)
    const response = errorResponse(error)
    res.status(response.status).json(response.body)
  }
})

export default router

import crypto from 'crypto'
import { Router, type Request, type Response } from 'express'
import { getDb, type ClothHubDatabase } from '../db'
import { errorResponse, HttpError } from '../errors'
import type { Outfit, OutfitItemPlacement } from '../models'
import { outfitInputSchema, outfitUpdateSchema } from '../validation'

const router = Router()

function toPlacement(row: Record<string, unknown>): OutfitItemPlacement {
  return {
    clothingItemId: row.clothingItemId as string,
    x: row.x as number,
    y: row.y as number,
    scale: row.scale as number,
    rotation: row.rotation as number,
    zIndex: row.zIndex as number,
  }
}

function toOutfit(row: Record<string, unknown>, items: OutfitItemPlacement[]): Outfit {
  return {
    id: row.id as string,
    name: row.name as string,
    description: (row.description as string) || undefined,
    thumbnailUrl: (row.thumbnailUrl as string) || undefined,
    tags: JSON.parse((row.tags as string) || '[]') as string[],
    avatarId: (row.avatarId as string) || undefined,
    memberId: (row.memberId as string) || undefined,
    createdAt: row.createdAt as string,
    updatedAt: row.updatedAt as string,
    items,
  }
}

async function getOutfitWithItems(db: ClothHubDatabase, id: string): Promise<Outfit | null> {
  const row = await db.get('SELECT * FROM outfits WHERE id = ?', id) as Record<string, unknown> | undefined
  if (!row) return null
  const itemRows = await db.all('SELECT * FROM outfit_items WHERE outfitId = ? ORDER BY zIndex', id) as Record<string, unknown>[]
  return toOutfit(row, itemRows.map(toPlacement))
}

async function writeItems(db: ClothHubDatabase, outfitId: string, items: OutfitItemPlacement[]) {
  for (const item of items) {
    await db.run(
      'INSERT INTO outfit_items (outfitId, clothingItemId, x, y, scale, rotation, zIndex) VALUES (?, ?, ?, ?, ?, ?, ?)',
      outfitId,
      item.clothingItemId,
      item.x,
      item.y,
      item.scale,
      item.rotation,
      item.zIndex,
    )
  }
}

async function transaction<T>(db: ClothHubDatabase, work: () => Promise<T>) {
  await db.exec('BEGIN IMMEDIATE')
  try {
    const result = await work()
    await db.exec('COMMIT')
    return result
  } catch (error) {
    await db.exec('ROLLBACK').catch(() => undefined)
    throw error
  }
}

router.get('/', async (_req: Request, res: Response) => {
  try {
    const db = await getDb()
    const [outfitRows, itemRows] = await Promise.all([
      db.all('SELECT * FROM outfits ORDER BY updatedAt DESC') as Promise<Record<string, unknown>[]>,
      db.all('SELECT * FROM outfit_items ORDER BY zIndex') as Promise<Record<string, unknown>[]>,
    ])
    const itemsByOutfit = new Map<string, OutfitItemPlacement[]>()
    for (const row of itemRows) {
      const outfitId = row.outfitId as string
      const placements = itemsByOutfit.get(outfitId) ?? []
      placements.push(toPlacement(row))
      itemsByOutfit.set(outfitId, placements)
    }
    res.json(outfitRows.map((row) => toOutfit(row, itemsByOutfit.get(row.id as string) ?? [])))
  } catch (error) {
    console.error(error)
    const response = errorResponse(error)
    res.status(response.status).json(response.body)
  }
})

router.get('/:id', async (req: Request, res: Response) => {
  try {
    const outfit = await getOutfitWithItems(await getDb(), req.params.id)
    if (!outfit) throw new HttpError(404, '套装不存在')
    res.json(outfit)
  } catch (error) {
    console.error(error)
    const response = errorResponse(error)
    res.status(response.status).json(response.body)
  }
})

router.post('/', async (req: Request, res: Response) => {
  try {
    const body = outfitInputSchema.parse(req.body)
    const id = body.id ?? crypto.randomUUID()
    const now = new Date().toISOString()
    const db = await getDb()
    await transaction(db, async () => {
      await db.run(
        `INSERT INTO outfits (id, name, description, thumbnailUrl, tags, avatarId, memberId, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        id,
        body.name,
        body.description ?? null,
        body.thumbnailUrl ?? null,
        JSON.stringify(body.tags),
        body.avatarId ?? null,
        body.memberId ?? null,
        now,
        now,
      )
      await writeItems(db, id, body.items)
    })
    const outfit = await getOutfitWithItems(db, id)
    res.status(201).json(outfit)
  } catch (error) {
    console.error(error)
    const response = errorResponse(error)
    res.status(response.status).json(response.body)
  }
})

router.put('/:id', async (req: Request, res: Response) => {
  try {
    const body = outfitUpdateSchema.parse(req.body)
    const db = await getDb()
    const existing = await db.get('SELECT id FROM outfits WHERE id = ?', req.params.id)
    if (!existing) throw new HttpError(404, '套装不存在')
    const now = new Date().toISOString()
    await transaction(db, async () => {
      await db.run(
        `UPDATE outfits SET name = ?, description = ?, thumbnailUrl = ?, tags = ?, avatarId = ?, memberId = ?, updatedAt = ? WHERE id = ?`,
        body.name,
        body.description ?? null,
        body.thumbnailUrl ?? null,
        JSON.stringify(body.tags),
        body.avatarId ?? null,
        body.memberId ?? null,
        now,
        req.params.id,
      )
      await db.run('DELETE FROM outfit_items WHERE outfitId = ?', req.params.id)
      await writeItems(db, req.params.id, body.items)
    })
    const outfit = await getOutfitWithItems(db, req.params.id)
    res.json(outfit)
  } catch (error) {
    console.error(error)
    const response = errorResponse(error)
    res.status(response.status).json(response.body)
  }
})

router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const db = await getDb()
    const result = await db.run('DELETE FROM outfits WHERE id = ?', req.params.id)
    if ((result as { changes: number }).changes === 0) throw new HttpError(404, '套装不存在')
    res.status(204).send()
  } catch (error) {
    console.error(error)
    const response = errorResponse(error)
    res.status(response.status).json(response.body)
  }
})

export default router

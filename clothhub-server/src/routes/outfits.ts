import { Router, Request, Response } from 'express'
import { getDb } from '../db'
import type { Outfit, OutfitItemPlacement } from '../models'

const router = Router()

function createId() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36)
}

async function getOutfitWithItems(db: Awaited<ReturnType<typeof getDb>>, id: string): Promise<Outfit | null> {
  const row = await db.get('SELECT * FROM outfits WHERE id = ?', id) as Record<string, unknown> | undefined
  if (!row) return null
  const itemRows = await db.all('SELECT * FROM outfit_items WHERE outfitId = ? ORDER BY zIndex', id) as Record<string, unknown>[]
  const items: OutfitItemPlacement[] = itemRows.map((r) => ({
    clothingItemId: r.clothingItemId as string,
    x: r.x as number,
    y: r.y as number,
    scale: r.scale as number,
    rotation: r.rotation as number,
    zIndex: r.zIndex as number,
  }))
  return {
    id: row.id as string,
    name: row.name as string,
    description: (row.description as string) || undefined,
    thumbnailUrl: (row.thumbnailUrl as string) || undefined,
    avatarId: (row.avatarId as string) || undefined,
    createdAt: row.createdAt as string,
    updatedAt: row.updatedAt as string,
    items,
  }
}

router.get('/', async (_req: Request, res: Response) => {
  try {
    const db = await getDb()
    const rows = await db.all('SELECT id FROM outfits ORDER BY updatedAt DESC')
    const list: Outfit[] = []
    for (const r of rows as { id: string }[]) {
      const o = await getOutfitWithItems(db, r.id)
      if (o) list.push(o)
    }
    res.json(list)
  } catch (e) {
    console.error(e)
    res.status(500).json({ error: 'Failed to load outfits' })
  }
})

router.post('/', async (req: Request, res: Response) => {
  try {
    const body = req.body as Record<string, unknown>
    const id = (body.id as string) || createId()
    const now = new Date().toISOString()
    const items = (body.items as OutfitItemPlacement[]) || []

    const db = await getDb()
    await db.run(
      `INSERT INTO outfits (id, name, description, thumbnailUrl, avatarId, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      id,
      body.name,
      body.description ?? null,
      body.thumbnailUrl ?? null,
      body.avatarId ?? null,
      now,
      now,
    )
    for (const it of items) {
      await db.run(
        'INSERT INTO outfit_items (outfitId, clothingItemId, x, y, scale, rotation, zIndex) VALUES (?, ?, ?, ?, ?, ?, ?)',
        id,
        it.clothingItemId,
        it.x,
        it.y,
        it.scale,
        it.rotation,
        it.zIndex,
      )
    }
    const outfit = await getOutfitWithItems(db, id)
    res.status(201).json(outfit)
  } catch (e) {
    console.error(e)
    res.status(500).json({ error: 'Failed to create outfit' })
  }
})

router.put('/:id', async (req: Request, res: Response) => {
  try {
    const id = req.params.id
    const body = req.body as Record<string, unknown>
    const now = new Date().toISOString()
    const items = (body.items as OutfitItemPlacement[]) ?? []

    const db = await getDb()
    const existing = await db.get('SELECT id FROM outfits WHERE id = ?', id)
    if (!existing) {
      res.status(404).json({ error: 'Outfit not found' })
      return
    }
    await db.run(
      `UPDATE outfits SET name = ?, description = ?, thumbnailUrl = ?, avatarId = ?, updatedAt = ? WHERE id = ?`,
      body.name,
      body.description ?? null,
      body.thumbnailUrl ?? null,
      body.avatarId ?? null,
      now,
      id,
    )
    await db.run('DELETE FROM outfit_items WHERE outfitId = ?', id)
    for (const it of items) {
      await db.run(
        'INSERT INTO outfit_items (outfitId, clothingItemId, x, y, scale, rotation, zIndex) VALUES (?, ?, ?, ?, ?, ?, ?)',
        id,
        it.clothingItemId,
        it.x,
        it.y,
        it.scale,
        it.rotation,
        it.zIndex,
      )
    }
    const outfit = await getOutfitWithItems(db, id)
    res.json(outfit)
  } catch (e) {
    console.error(e)
    res.status(500).json({ error: 'Failed to update outfit' })
  }
})

router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const id = req.params.id
    const db = await getDb()
    const result = await db.run('DELETE FROM outfits WHERE id = ?', id)
    if ((result as { changes: number }).changes === 0) {
      res.status(404).json({ error: 'Outfit not found' })
      return
    }
    res.status(204).send()
  } catch (e) {
    console.error(e)
    res.status(500).json({ error: 'Failed to delete outfit' })
  }
})

export default router

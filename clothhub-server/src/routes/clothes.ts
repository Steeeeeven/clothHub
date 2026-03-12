import path from 'path'
import fs from 'fs'
import { Router, Request, Response } from 'express'
import { getDb } from '../db'
import type { ClothingItem, ClothingCategory, Season } from '../models'

const router = Router()
const UPLOADS_CLOTHES = path.join(process.cwd(), 'data', 'uploads', 'clothes')

function createId() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36)
}

function parseBase64Image(dataUrl: string): { ext: string; buffer: Buffer } | null {
  const match = dataUrl.match(/^data:image\/(\w+);base64,(.+)$/)
  if (!match) return null
  const ext = match[1] === 'png' ? '.png' : match[1] === 'webp' ? '.webp' : '.jpg'
  const buffer = Buffer.from(match[2], 'base64')
  return { ext, buffer }
}

function saveImageFromBase64(id: string, imageUrl: string | undefined): string | null {
  if (!imageUrl || !imageUrl.startsWith('data:')) return null
  const parsed = parseBase64Image(imageUrl)
  if (!parsed) return null
  if (!fs.existsSync(UPLOADS_CLOTHES)) fs.mkdirSync(UPLOADS_CLOTHES, { recursive: true })
  const filePath = path.join(UPLOADS_CLOTHES, `${id}${parsed.ext}`)
  fs.writeFileSync(filePath, parsed.buffer)
  return `/uploads/clothes/${id}${parsed.ext}`
}

router.get('/', async (_req: Request, res: Response) => {
  try {
    const db = await getDb()
    const rows = await db.all('SELECT * FROM clothes ORDER BY createdAt DESC')
    const list: ClothingItem[] = rows.map((r: Record<string, unknown>) => ({
      id: r.id as string,
      name: r.name as string,
      category: r.category as ClothingCategory,
      color: (r.color as string) || undefined,
      seasons: JSON.parse((r.seasons as string) || '[]') as Season[],
      styleTags: JSON.parse((r.styleTags as string) || '[]') as string[],
      imageUrl: (r.imageUrl as string) || undefined,
      notes: (r.notes as string) || undefined,
      createdAt: r.createdAt as string,
      updatedAt: r.updatedAt as string,
    }))
    res.json(list)
  } catch (e) {
    console.error(e)
    res.status(500).json({ error: 'Failed to load clothes' })
  }
})

router.post('/', async (req: Request, res: Response) => {
  try {
    const body = req.body as Record<string, unknown>
    const id = (body.id as string) || createId()
    const now = new Date().toISOString()
    let imageUrl = (body.imageUrl as string) || undefined
    const savedPath = saveImageFromBase64(id, imageUrl)
    if (savedPath) imageUrl = savedPath

    const db = await getDb()
    await db.run(
      `INSERT INTO clothes (id, name, category, color, seasons, styleTags, imageUrl, notes, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      body.name,
      body.category,
      body.color ?? null,
      JSON.stringify(body.seasons ?? []),
      JSON.stringify(body.styleTags ?? []),
      imageUrl ?? null,
      body.notes ?? null,
      now,
      now,
    )
    const row = await db.get('SELECT * FROM clothes WHERE id = ?', id) as Record<string, unknown>
    const item: ClothingItem = {
      id: row.id as string,
      name: row.name as string,
      category: row.category as ClothingCategory,
      color: (row.color as string) || undefined,
      seasons: JSON.parse((row.seasons as string) || '[]') as Season[],
      styleTags: JSON.parse((row.styleTags as string) || '[]') as string[],
      imageUrl: (row.imageUrl as string) || undefined,
      notes: (row.notes as string) || undefined,
      createdAt: row.createdAt as string,
      updatedAt: row.updatedAt as string,
    }
    res.status(201).json(item)
  } catch (e) {
    console.error(e)
    res.status(500).json({ error: 'Failed to create clothing' })
  }
})

router.put('/:id', async (req: Request, res: Response) => {
  try {
    const id = req.params.id
    const body = req.body as Record<string, unknown>
    let imageUrl = (body.imageUrl as string) || undefined
    const savedPath = saveImageFromBase64(id, imageUrl)
    if (savedPath) imageUrl = savedPath

    const db = await getDb()
    const existing = await db.get('SELECT imageUrl FROM clothes WHERE id = ?', id) as { imageUrl: string } | undefined
    if (!existing) {
      res.status(404).json({ error: 'Clothing not found' })
      return
    }
    const finalImageUrl = imageUrl !== undefined ? imageUrl : existing.imageUrl
    const now = new Date().toISOString()
    await db.run(
      `UPDATE clothes SET name = ?, category = ?, color = ?, seasons = ?, styleTags = ?, imageUrl = ?, notes = ?, updatedAt = ?
       WHERE id = ?`,
      body.name,
      body.category,
      body.color ?? null,
      JSON.stringify(body.seasons ?? []),
      JSON.stringify(body.styleTags ?? []),
      finalImageUrl ?? null,
      body.notes ?? null,
      now,
      id,
    )
    const row = await db.get('SELECT * FROM clothes WHERE id = ?', id) as Record<string, unknown>
    const item: ClothingItem = {
      id: row.id as string,
      name: row.name as string,
      category: row.category as ClothingCategory,
      color: (row.color as string) || undefined,
      seasons: JSON.parse((row.seasons as string) || '[]') as Season[],
      styleTags: JSON.parse((row.styleTags as string) || '[]') as string[],
      imageUrl: (row.imageUrl as string) || undefined,
      notes: (row.notes as string) || undefined,
      createdAt: row.createdAt as string,
      updatedAt: row.updatedAt as string,
    }
    res.json(item)
  } catch (e) {
    console.error(e)
    res.status(500).json({ error: 'Failed to update clothing' })
  }
})

router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const id = req.params.id
    const db = await getDb()
    const row = await db.get('SELECT imageUrl FROM clothes WHERE id = ?', id) as { imageUrl: string } | undefined
    if (row?.imageUrl) {
      const filePath = path.join(process.cwd(), row.imageUrl)
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath)
    }
    const result = await db.run('DELETE FROM clothes WHERE id = ?', id)
    if ((result as { changes: number }).changes === 0) {
      res.status(404).json({ error: 'Clothing not found' })
      return
    }
    res.status(204).send()
  } catch (e) {
    console.error(e)
    res.status(500).json({ error: 'Failed to delete clothing' })
  }
})

export default router

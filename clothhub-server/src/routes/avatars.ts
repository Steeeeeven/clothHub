import path from 'path'
import fs from 'fs'
import { Router, Request, Response } from 'express'
import { getDb } from '../db'
import type { Avatar } from '../models'

const router = Router()
const UPLOADS_AVATARS = path.join(process.cwd(), 'data', 'uploads', 'avatars')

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

function saveAvatarImage(id: string, imageUrl: string): string | null {
  if (!imageUrl.startsWith('data:')) return null
  const parsed = parseBase64Image(imageUrl)
  if (!parsed) return null
  if (!fs.existsSync(UPLOADS_AVATARS)) fs.mkdirSync(UPLOADS_AVATARS, { recursive: true })
  const filePath = path.join(UPLOADS_AVATARS, `${id}${parsed.ext}`)
  fs.writeFileSync(filePath, parsed.buffer)
  return `/uploads/avatars/${id}${parsed.ext}`
}

router.get('/', async (_req: Request, res: Response) => {
  try {
    const db = await getDb()
    const rows = await db.all('SELECT * FROM avatars ORDER BY createdAt DESC')
    const list: Avatar[] = rows.map((r: Record<string, unknown>) => ({
      id: r.id as string,
      name: (r.name as string) || undefined,
      imageUrl: r.imageUrl as string,
      createdAt: r.createdAt as string,
      updatedAt: r.updatedAt as string,
    }))
    res.json(list)
  } catch (e) {
    console.error(e)
    res.status(500).json({ error: 'Failed to load avatars' })
  }
})

router.post('/', async (req: Request, res: Response) => {
  try {
    const body = req.body as Record<string, unknown>
    const id = (body.id as string) || createId()
    const imageUrlRaw = body.imageUrl as string
    if (!imageUrlRaw) {
      res.status(400).json({ error: 'imageUrl is required' })
      return
    }
    const imageUrl = saveAvatarImage(id, imageUrlRaw) || imageUrlRaw
    const now = new Date().toISOString()

    const db = await getDb()
    await db.run(
      'INSERT INTO avatars (id, name, imageUrl, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?)',
      id,
      body.name ?? null,
      imageUrl,
      now,
      now,
    )
    const row = await db.get('SELECT * FROM avatars WHERE id = ?', id) as Record<string, unknown>
    const avatar: Avatar = {
      id: row.id as string,
      name: (row.name as string) || undefined,
      imageUrl: row.imageUrl as string,
      createdAt: row.createdAt as string,
      updatedAt: row.updatedAt as string,
    }
    res.status(201).json(avatar)
  } catch (e) {
    console.error(e)
    res.status(500).json({ error: 'Failed to create avatar' })
  }
})

router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const id = req.params.id
    const db = await getDb()
    const row = await db.get('SELECT imageUrl FROM avatars WHERE id = ?', id) as { imageUrl: string } | undefined
    if (row?.imageUrl && !row.imageUrl.startsWith('data:')) {
      const filePath = path.join(process.cwd(), row.imageUrl)
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath)
    }
    const result = await db.run('DELETE FROM avatars WHERE id = ?', id)
    if ((result as { changes: number }).changes === 0) {
      res.status(404).json({ error: 'Avatar not found' })
      return
    }
    res.status(204).send()
  } catch (e) {
    console.error(e)
    res.status(500).json({ error: 'Failed to delete avatar' })
  }
})

export default router

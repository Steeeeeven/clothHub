import express from 'express'
import cors from 'cors'
import path from 'path'
import fs from 'fs'
import multer from 'multer'
import { getDb } from './db'
import type { Avatar, ClothingItem, Outfit, OutfitItemPlacement } from './models'

const app = express()

app.use(cors())
app.use(express.json({ limit: '10mb' }))

const UPLOAD_DIR = path.join(process.cwd(), 'data', 'uploads')

if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true })
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOAD_DIR)
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname) || '.png'
    const name = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2)
    cb(null, `${name}${ext}`)
  },
})

const upload = multer({ storage })

app.use('/uploads', express.static(UPLOAD_DIR))

function createId() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36)
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true })
})

app.get('/api/clothes', async (_req, res) => {
  const db = await getDb()
  const rows = await db.all('SELECT * FROM clothes ORDER BY createdAt DESC')
  const items: ClothingItem[] = rows.map((r: any) => ({
    ...r,
    seasons: JSON.parse(r.seasons),
    styleTags: JSON.parse(r.styleTags),
  }))
  res.json(items)
})

app.post('/api/clothes', async (req, res) => {
  const now = new Date().toISOString()
  const id = createId()
  const payload = req.body as Omit<ClothingItem, 'id' | 'createdAt' | 'updatedAt'>
  const item: ClothingItem = {
    id,
    createdAt: now,
    updatedAt: now,
    ...payload,
  }
  const db = await getDb()
  await db.run(
    `INSERT INTO clothes (id, name, category, color, seasons, styleTags, imageUrl, notes, createdAt, updatedAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    item.id,
    item.name,
    item.category,
    item.color ?? null,
    JSON.stringify(item.seasons ?? []),
    JSON.stringify(item.styleTags ?? []),
    item.imageUrl ?? null,
    item.notes ?? null,
    item.createdAt,
    item.updatedAt,
  )
  res.status(201).json(item)
})

app.put('/api/clothes/:id', async (req, res) => {
  const id = req.params.id
  const now = new Date().toISOString()
  const payload = req.body as Omit<ClothingItem, 'id' | 'createdAt' | 'updatedAt'>
  const db = await getDb()
  const existing = await db.get('SELECT * FROM clothes WHERE id = ?', id)
  if (!existing) {
    res.status(404).json({ error: 'Not found' })
    return
  }
  const item: ClothingItem = {
    id,
    createdAt: existing.createdAt,
    updatedAt: now,
    ...payload,
  }
  await db.run(
    `UPDATE clothes
     SET name = ?, category = ?, color = ?, seasons = ?, styleTags = ?, imageUrl = ?, notes = ?, updatedAt = ?
     WHERE id = ?`,
    item.name,
    item.category,
    item.color ?? null,
    JSON.stringify(item.seasons ?? []),
    JSON.stringify(item.styleTags ?? []),
    item.imageUrl ?? null,
    item.notes ?? null,
    item.updatedAt,
    id,
  )
  res.json(item)
})

app.delete('/api/clothes/:id', async (req, res) => {
  const id = req.params.id
  const db = await getDb()
  await db.run('DELETE FROM clothes WHERE id = ?', id)
  res.status(204).end()
})

app.get('/api/avatars', async (_req, res) => {
  const db = await getDb()
  const rows = await db.all('SELECT * FROM avatars ORDER BY createdAt DESC')
  res.json(rows as Avatar[])
})

app.post('/api/avatars', upload.single('file'), async (req, res) => {
  const file = req.file
  if (!file) {
    res.status(400).json({ error: 'file is required' })
    return
  }
  const now = new Date().toISOString()
  const id = createId()
  const name = (req.body && (req.body.name as string | undefined)) || undefined
  const imageUrl = `/uploads/${file.filename}`
  const avatar: Avatar = { id, name, imageUrl, createdAt: now, updatedAt: now }
  const db = await getDb()
  await db.run(
    `INSERT INTO avatars (id, name, imageUrl, createdAt, updatedAt)
     VALUES (?, ?, ?, ?, ?)`,
    avatar.id,
    avatar.name ?? null,
    avatar.imageUrl,
    avatar.createdAt,
    avatar.updatedAt,
  )
  res.status(201).json(avatar)
})

app.delete('/api/avatars/:id', async (req, res) => {
  const id = req.params.id
  const db = await getDb()
  const avatar = await db.get('SELECT * FROM avatars WHERE id = ?', id)
  if (!avatar) {
    res.status(404).json({ error: 'Not found' })
    return
  }
  if (avatar.imageUrl) {
    const filePath = path.join(process.cwd(), avatar.imageUrl.replace(/^\/+/, ''))
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath)
    }
  }
  await db.run('DELETE FROM avatars WHERE id = ?', id)
  res.status(204).end()
})

app.get('/api/outfits', async (_req, res) => {
  const db = await getDb()
  const outfits = await db.all('SELECT * FROM outfits ORDER BY createdAt DESC')
  const items = await db.all('SELECT * FROM outfit_items')
  const itemsByOutfit = new Map<string, OutfitItemPlacement[]>()
  for (const row of items as any[]) {
    const arr = itemsByOutfit.get(row.outfitId) ?? []
    arr.push({
      clothingItemId: row.clothingItemId,
      x: row.x,
      y: row.y,
      scale: row.scale,
      rotation: row.rotation,
      zIndex: row.zIndex,
    })
    itemsByOutfit.set(row.outfitId, arr)
  }
  const result: Outfit[] = (outfits as any[]).map((o) => ({
    ...o,
    items: itemsByOutfit.get(o.id) ?? [],
  }))
  res.json(result)
})

app.post('/api/outfits', async (req, res) => {
  const now = new Date().toISOString()
  const id = createId()
  const payload = req.body as Omit<Outfit, 'id' | 'createdAt' | 'updatedAt'>
  const outfit: Outfit = {
    id,
    createdAt: now,
    updatedAt: now,
    ...payload,
  }
  const db = await getDb()
  await db.run(
    `INSERT INTO outfits (id, name, description, thumbnailUrl, avatarId, createdAt, updatedAt)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    outfit.id,
    outfit.name,
    outfit.description ?? null,
    outfit.thumbnailUrl ?? null,
    outfit.avatarId ?? null,
    outfit.createdAt,
    outfit.updatedAt,
  )
  const stmt = await db.prepare(
    `INSERT INTO outfit_items
     (outfitId, clothingItemId, x, y, scale, rotation, zIndex)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  )
  try {
    for (const p of outfit.items) {
      await stmt.run(outfit.id, p.clothingItemId, p.x, p.y, p.scale, p.rotation, p.zIndex)
    }
  } finally {
    await stmt.finalize()
  }
  res.status(201).json(outfit)
})

app.put('/api/outfits/:id', async (req, res) => {
  const id = req.params.id
  const now = new Date().toISOString()
  const payload = req.body as Omit<Outfit, 'id' | 'createdAt' | 'updatedAt'>
  const db = await getDb()
  const existing = await db.get('SELECT * FROM outfits WHERE id = ?', id)
  if (!existing) {
    res.status(404).json({ error: 'Not found' })
    return
  }
  const outfit: Outfit = {
    id,
    createdAt: existing.createdAt,
    updatedAt: now,
    ...payload,
  }
  await db.run(
    `UPDATE outfits
     SET name = ?, description = ?, thumbnailUrl = ?, avatarId = ?, updatedAt = ?
     WHERE id = ?`,
    outfit.name,
    outfit.description ?? null,
    outfit.thumbnailUrl ?? null,
    outfit.avatarId ?? null,
    outfit.updatedAt,
    id,
  )
  await db.run('DELETE FROM outfit_items WHERE outfitId = ?', id)
  const stmt = await db.prepare(
    `INSERT INTO outfit_items
     (outfitId, clothingItemId, x, y, scale, rotation, zIndex)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  )
  try {
    for (const p of outfit.items) {
      await stmt.run(outfit.id, p.clothingItemId, p.x, p.y, p.scale, p.rotation, p.zIndex)
    }
  } finally {
    await stmt.finalize()
  }
  res.json(outfit)
})

app.delete('/api/outfits/:id', async (req, res) => {
  const id = req.params.id
  const db = await getDb()
  await db.run('DELETE FROM outfits WHERE id = ?', id)
  res.status(204).end()
})

export default app


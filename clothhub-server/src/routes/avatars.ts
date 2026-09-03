import crypto from 'crypto'
import { Router, type Request, type Response } from 'express'
import { getDb } from '../db'
import { errorResponse, HttpError } from '../errors'
import { deleteImage, saveImage, stageImageDeletion } from '../image-storage'
import type { Avatar } from '../models'
import { avatarInputSchema } from '../validation'

const router = Router()

function toAvatar(row: Record<string, unknown>): Avatar {
  return {
    id: row.id as string,
    name: (row.name as string) || undefined,
    imageUrl: row.imageUrl as string,
    createdAt: row.createdAt as string,
    updatedAt: row.updatedAt as string,
  }
}

router.get('/', async (_req: Request, res: Response) => {
  try {
    const db = await getDb()
    const rows = await db.all('SELECT * FROM avatars ORDER BY createdAt DESC') as Record<string, unknown>[]
    res.json(rows.map(toAvatar))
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
    const body = avatarInputSchema.parse(req.body)
    if (!body.imageUrl.startsWith('data:')) throw new HttpError(400, '头像必须通过上传图片创建')
    const id = body.id ?? crypto.randomUUID()
    savedImageUrl = await saveImage('avatars', body.imageUrl)
    const now = new Date().toISOString()
    const db = await getDb()
    await db.run(
      'INSERT INTO avatars (id, name, imageUrl, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?)',
      id,
      body.name ?? null,
      savedImageUrl,
      now,
      now,
    )
    persisted = true
    const row = await db.get('SELECT * FROM avatars WHERE id = ?', id) as Record<string, unknown>
    res.status(201).json(toAvatar(row))
  } catch (error) {
    if (savedImageUrl && !persisted) await deleteImage(savedImageUrl)
    console.error(error)
    const response = errorResponse(error)
    res.status(response.status).json(response.body)
  }
})

router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const db = await getDb()
    const row = await db.get('SELECT imageUrl FROM avatars WHERE id = ?', req.params.id) as { imageUrl: string } | undefined
    if (!row) throw new HttpError(404, '头像不存在')
    const stagedImage = await stageImageDeletion(row.imageUrl)
    try {
      await db.run('DELETE FROM avatars WHERE id = ?', req.params.id)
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

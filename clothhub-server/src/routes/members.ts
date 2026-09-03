import crypto from 'crypto'
import { Router, type Request, type Response } from 'express'
import { getDb } from '../db'
import { errorResponse, HttpError } from '../errors'
import type { FamilyMember } from '../models'
import { memberInputSchema } from '../validation'

const router = Router()

function toMember(row: Record<string, unknown>): FamilyMember {
  return {
    id: row.id as string,
    name: row.name as string,
    avatarId: (row.avatarId as string) || undefined,
    createdAt: row.createdAt as string,
    updatedAt: row.updatedAt as string,
  }
}

router.get('/', async (_req: Request, res: Response) => {
  try {
    const rows = await (await getDb()).all('SELECT * FROM members ORDER BY createdAt ASC') as Record<string, unknown>[]
    res.json(rows.map(toMember))
  } catch (error) {
    console.error(error)
    const response = errorResponse(error)
    res.status(response.status).json(response.body)
  }
})

router.post('/', async (req: Request, res: Response) => {
  try {
    const body = memberInputSchema.parse(req.body)
    const id = body.id ?? crypto.randomUUID()
    const now = new Date().toISOString()
    const db = await getDb()
    await db.run(
      'INSERT INTO members (id, name, avatarId, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?)',
      id,
      body.name,
      body.avatarId ?? null,
      now,
      now,
    )
    const row = await db.get('SELECT * FROM members WHERE id = ?', id) as Record<string, unknown>
    res.status(201).json(toMember(row))
  } catch (error) {
    console.error(error)
    const response = errorResponse(error)
    res.status(response.status).json(response.body)
  }
})

router.put('/:id', async (req: Request, res: Response) => {
  try {
    const body = memberInputSchema.omit({ id: true }).parse(req.body)
    const db = await getDb()
    const now = new Date().toISOString()
    const result = await db.run(
      'UPDATE members SET name = ?, avatarId = ?, updatedAt = ? WHERE id = ?',
      body.name,
      body.avatarId ?? null,
      now,
      req.params.id,
    )
    if ((result as { changes: number }).changes === 0) throw new HttpError(404, '家庭成员不存在')
    const row = await db.get('SELECT * FROM members WHERE id = ?', req.params.id) as Record<string, unknown>
    res.json(toMember(row))
  } catch (error) {
    console.error(error)
    const response = errorResponse(error)
    res.status(response.status).json(response.body)
  }
})

router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const db = await getDb()
    const member = await db.get('SELECT id FROM members WHERE id = ?', req.params.id)
    if (!member) throw new HttpError(404, '家庭成员不存在')
    await db.exec('BEGIN IMMEDIATE')
    try {
      await db.run('UPDATE clothes SET memberId = NULL WHERE memberId = ?', req.params.id)
      await db.run('UPDATE outfits SET memberId = NULL WHERE memberId = ?', req.params.id)
      await db.run('DELETE FROM members WHERE id = ?', req.params.id)
      await db.exec('COMMIT')
    } catch (error) {
      await db.exec('ROLLBACK').catch(() => undefined)
      throw error
    }
    res.status(204).send()
  } catch (error) {
    console.error(error)
    const response = errorResponse(error)
    res.status(response.status).json(response.body)
  }
})

export default router

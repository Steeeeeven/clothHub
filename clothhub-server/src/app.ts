import path from 'path'
import cors from 'cors'
import express from 'express'
import { getUploadsDir } from './upload'
import avatarsRouter from './routes/avatars'
import clothesRouter from './routes/clothes'
import outfitsRouter from './routes/outfits'
import membersRouter from './routes/members'

/**
 * Creates the HTTP application without binding a network port.
 * Keeping this separate from index.ts makes the API usable in integration tests
 * and by future process managers.
 */
export function createApp() {
  const app = express()

  app.use(cors({ origin: true }))
  app.use(express.json({ limit: '20mb' }))

  app.use('/uploads', express.static(getUploadsDir()))
  app.use('/api/clothes', clothesRouter)
  app.use('/api/avatars', avatarsRouter)
  app.use('/api/outfits', outfitsRouter)
  app.use('/api/members', membersRouter)

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true })
  })

  return app
}

export function getUploadsAbsolutePath() {
  return path.resolve(getUploadsDir())
}

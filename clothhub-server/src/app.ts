import path from 'path'
import fs from 'fs'
import cors from 'cors'
import express from 'express'
import { getUploadsDir } from './upload'
import avatarsRouter from './routes/avatars'
import clothesRouter from './routes/clothes'
import outfitsRouter from './routes/outfits'
import membersRouter from './routes/members'
import { basicAuthMiddleware, getStaticDir, isOriginAllowed } from './runtime-config'

/**
 * Creates the HTTP application without binding a network port.
 * Keeping this separate from index.ts makes the API usable in integration tests
 * and by future process managers.
 */
export function createApp() {
  const app = express()

  app.use(cors({
    origin(origin, callback) {
      callback(null, isOriginAllowed(origin))
    },
  }))
  app.use(basicAuthMiddleware)
  app.use(express.json({ limit: '20mb' }))

  app.use('/uploads', express.static(getUploadsDir()))
  app.use('/api/clothes', clothesRouter)
  app.use('/api/avatars', avatarsRouter)
  app.use('/api/outfits', outfitsRouter)
  app.use('/api/members', membersRouter)

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true })
  })

  const staticDir = getStaticDir()
  if (fs.existsSync(staticDir)) {
    app.use(express.static(staticDir))
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) return next()
      res.sendFile(path.join(staticDir, 'index.html'))
    })
  }

  return app
}

export function getUploadsAbsolutePath() {
  return path.resolve(getUploadsDir())
}

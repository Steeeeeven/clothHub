import path from 'path'
import express from 'express'
import cors from 'cors'
import { getUploadsDir } from './upload'
import clothesRouter from './routes/clothes'
import avatarsRouter from './routes/avatars'
import outfitsRouter from './routes/outfits'

const app = express()
const PORT = process.env.PORT != null ? Number(process.env.PORT) : 3001

app.use(cors({ origin: true }))
app.use(express.json({ limit: '20mb' }))

const uploadsDir = getUploadsDir()
app.use('/uploads', express.static(uploadsDir))

app.use('/api/clothes', clothesRouter)
app.use('/api/avatars', avatarsRouter)
app.use('/api/outfits', outfitsRouter)

app.get('/api/health', (_req, res) => {
  res.json({ ok: true })
})

app.listen(PORT, () => {
  console.log(`ClothHub server running at http://localhost:${PORT}`)
  console.log(`Uploads served from ${path.resolve(uploadsDir)}`)
})

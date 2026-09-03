import path from 'path'
import fs from 'fs'
import multer from 'multer'

const DATA_DIR = process.env.CLOTHHUB_DATA_DIR
  ? path.resolve(process.env.CLOTHHUB_DATA_DIR)
  : path.resolve(__dirname, '..', 'data')
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads')
const AVATARS_DIR = path.join(UPLOADS_DIR, 'avatars')
const CLOTHES_DIR = path.join(UPLOADS_DIR, 'clothes')

function ensureDirs() {
  for (const dir of [UPLOADS_DIR, AVATARS_DIR, CLOTHES_DIR]) {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
  }
}
ensureDirs()

const avatarStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    ensureDirs()
    cb(null, AVATARS_DIR)
  },
  filename: (_req, file, cb) => {
    const byMime = file.mimetype === 'image/png' ? '.png' : file.mimetype === 'image/webp' ? '.webp' : '.jpg'
    const ext = byMime !== '.jpg' ? byMime : (path.extname(file.originalname) || '.jpg')
    cb(null, `${Date.now()}-${Math.random().toString(36).slice(2)}${ext}`)
  },
})

const clothingStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    ensureDirs()
    cb(null, CLOTHES_DIR)
  },
  filename: (_req, file, cb) => {
    const byMime = file.mimetype === 'image/png' ? '.png' : file.mimetype === 'image/webp' ? '.webp' : '.jpg'
    const ext = byMime !== '.jpg' ? byMime : (path.extname(file.originalname) || '.jpg')
    cb(null, `${Date.now()}-${Math.random().toString(36).slice(2)}${ext}`)
  },
})

export const uploadAvatar = multer({ storage: avatarStorage })
export const uploadClothingImage = multer({ storage: clothingStorage })

export function getUploadsDir() {
  return UPLOADS_DIR
}

import crypto from 'crypto'
import fs from 'fs/promises'
import path from 'path'
import { HttpError } from './errors'
import { getDataDir } from './db'

const MAX_IMAGE_BYTES = 10 * 1024 * 1024
const MAX_IMAGE_PIXELS = 30_000_000
const MIME_EXTENSIONS: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
}

export type UploadKind = 'avatars' | 'clothes'

interface ParsedImage {
  buffer: Buffer
  extension: string
}

function imageDirectory(kind: UploadKind) {
  return path.join(getDataDir(), 'uploads', kind)
}

function assertImageSignature(mimeType: string, buffer: Buffer) {
  const isPng = buffer.length >= 24 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  const isJpeg = buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff
  const isWebp = buffer.length >= 16 && buffer.subarray(0, 4).toString() === 'RIFF' && buffer.subarray(8, 12).toString() === 'WEBP'
  if ((mimeType === 'image/png' && isPng) || (mimeType === 'image/jpeg' && isJpeg) || (mimeType === 'image/webp' && isWebp)) return
  throw new HttpError(400, '图片内容与声明格式不一致')
}

function imageDimensions(mimeType: string, buffer: Buffer): { width: number; height: number } {
  if (mimeType === 'image/png') return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) }
  if (mimeType === 'image/jpeg') {
    let offset = 2
    while (offset + 9 < buffer.length) {
      if (buffer[offset] !== 0xff) {
        offset += 1
        continue
      }
      const marker = buffer[offset + 1]
      const length = buffer.readUInt16BE(offset + 2)
      if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
        return { width: buffer.readUInt16BE(offset + 7), height: buffer.readUInt16BE(offset + 5) }
      }
      if (length < 2) break
      offset += length + 2
    }
  }
  if (mimeType === 'image/webp') {
    const chunk = buffer.subarray(12, 16).toString()
    if (chunk === 'VP8X' && buffer.length >= 30) {
      return {
        width: 1 + buffer.readUIntLE(24, 3),
        height: 1 + buffer.readUIntLE(27, 3),
      }
    }
    if (chunk === 'VP8 ' && buffer.length >= 30) {
      return {
        width: buffer.readUInt16LE(26) & 0x3fff,
        height: buffer.readUInt16LE(28) & 0x3fff,
      }
    }
    if (chunk === 'VP8L' && buffer.length >= 25 && buffer[20] === 0x2f) {
      const bits = buffer.readUInt32LE(21)
      return {
        width: 1 + (bits & 0x3fff),
        height: 1 + ((bits >> 14) & 0x3fff),
      }
    }
  }
  throw new HttpError(400, '无法读取图片尺寸')
}

export function parseImageDataUrl(dataUrl: string): ParsedImage {
  const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl)
  if (!match) throw new HttpError(400, '图片必须是 PNG、JPEG 或 WebP 格式的 data URL')
  const [, mimeType, encoded] = match
  if (encoded.length % 4 !== 0) throw new HttpError(400, '图片 Base64 编码无效')
  const buffer = Buffer.from(encoded, 'base64')
  if (buffer.length === 0 || buffer.length > MAX_IMAGE_BYTES) {
    throw new HttpError(400, `图片必须大于 0 且不超过 ${MAX_IMAGE_BYTES / 1024 / 1024} MB`)
  }
  assertImageSignature(mimeType, buffer)
  const { width, height } = imageDimensions(mimeType, buffer)
  if (width === 0 || height === 0 || width * height > MAX_IMAGE_PIXELS) {
    throw new HttpError(400, '图片尺寸无效或像素过大')
  }
  return { buffer, extension: MIME_EXTENSIONS[mimeType] }
}

export async function saveImage(kind: UploadKind, dataUrl: string) {
  const parsed = parseImageDataUrl(dataUrl)
  const fileName = `${crypto.randomUUID()}${parsed.extension}`
  const directory = imageDirectory(kind)
  await fs.mkdir(directory, { recursive: true })
  await fs.writeFile(path.join(directory, fileName), parsed.buffer, { flag: 'wx' })
  return `/uploads/${kind}/${fileName}`
}

function getFilePath(url: string): string | null {
  const match = /^\/uploads\/(avatars|clothes)\/([A-Za-z0-9-]+\.(?:png|jpg|webp))$/.exec(url)
  if (!match) return null
  const [, kind, fileName] = match
  const directory = imageDirectory(kind as UploadKind)
  const filePath = path.resolve(directory, fileName)
  return filePath.startsWith(`${path.resolve(directory)}${path.sep}`) ? filePath : null
}

export async function deleteImage(url: string | undefined | null) {
  if (!url) return
  const filePath = getFilePath(url)
  if (!filePath) return
  await fs.rm(filePath, { force: true })
}

export interface StagedImageDeletion {
  cleanup: () => Promise<void>
  restore: () => Promise<void>
}

export async function stageImageDeletion(url: string | undefined | null): Promise<StagedImageDeletion> {
  if (!url) return { cleanup: async () => undefined, restore: async () => undefined }
  const filePath = getFilePath(url)
  if (!filePath) return { cleanup: async () => undefined, restore: async () => undefined }
  const trashPath = `${filePath}.${crypto.randomUUID()}.deleting`
  try {
    await fs.rename(filePath, trashPath)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return { cleanup: async () => undefined, restore: async () => undefined }
    }
    throw error
  }
  return {
    cleanup: async () => fs.rm(trashPath, { force: true }),
    restore: async () => {
      try {
        await fs.rename(trashPath, filePath)
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
      }
    },
  }
}

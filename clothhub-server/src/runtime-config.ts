import crypto from 'crypto'
import path from 'path'
import type { NextFunction, Request, Response } from 'express'

export function getStaticDir() {
  return process.env.CLOTHHUB_STATIC_DIR
    ? path.resolve(process.env.CLOTHHUB_STATIC_DIR)
    : path.resolve(__dirname, '..', '..', 'clothhub-ui', 'dist')
}

export function allowedOrigins() {
  return (process.env.CLOTHHUB_CORS_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
}

export function isOriginAllowed(origin: string | undefined) {
  if (!origin) return true
  const origins = allowedOrigins()
  if (origins.includes(origin)) return true
  return process.env.NODE_ENV !== 'production' && origins.length === 0
}

function credentialsMatch(username: string, password: string, expected: string) {
  const actual = Buffer.from(`${username}:${password}`)
  const required = Buffer.from(expected)
  return actual.length === required.length && crypto.timingSafeEqual(actual, required)
}

export function basicAuthMiddleware(req: Request, res: Response, next: NextFunction) {
  const expected = process.env.CLOTHHUB_BASIC_AUTH
  if (!expected) return next()
  const authorization = req.headers.authorization
  if (authorization?.startsWith('Basic ')) {
    const decoded = Buffer.from(authorization.slice('Basic '.length), 'base64').toString('utf8')
    const separator = decoded.indexOf(':')
    if (separator >= 0 && credentialsMatch(decoded.slice(0, separator), decoded.slice(separator + 1), expected)) {
      return next()
    }
  }
  res.setHeader('WWW-Authenticate', 'Basic realm="ClothHub"')
  res.status(401).json({ error: '需要访问凭据' })
}

import { closeDb } from './db'
import { createApp, getUploadsAbsolutePath } from './app'
const PORT = process.env.PORT != null ? Number(process.env.PORT) : 3001
if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  throw new Error('PORT 必须是 1 到 65535 之间的整数')
}
const app = createApp()

const server = app.listen(PORT, () => {
  console.log(`ClothHub server running at http://localhost:${PORT}`)
  console.log(`Uploads served from ${getUploadsAbsolutePath()}`)
})

let shuttingDown = false
async function shutdown(signal: string) {
  if (shuttingDown) return
  shuttingDown = true
  console.log(`Received ${signal}; shutting down ClothHub server`)
  server.close(async () => {
    await closeDb()
    process.exit(0)
  })
}

process.on('SIGINT', () => void shutdown('SIGINT'))
process.on('SIGTERM', () => void shutdown('SIGTERM'))

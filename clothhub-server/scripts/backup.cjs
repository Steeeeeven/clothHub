const fs = require('fs/promises')
const path = require('path')

function dataDir() {
  return process.env.CLOTHHUB_DATA_DIR
    ? path.resolve(process.env.CLOTHHUB_DATA_DIR)
    : path.resolve(__dirname, '..', 'data')
}

async function main() {
  const source = dataDir()
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
  const target = process.argv[2]
    ? path.resolve(process.argv[2])
    : path.resolve(__dirname, '..', 'backups', `clothhub-${timestamp}`)
  await fs.access(path.join(source, 'clothhub.db'))
  await fs.mkdir(path.dirname(target), { recursive: true })
  await fs.cp(source, target, { recursive: true, errorOnExist: true })
  console.log(`ClothHub backup created at ${target}`)
}

main().catch((error) => {
  console.error(`Backup failed: ${error.message}`)
  process.exitCode = 1
})

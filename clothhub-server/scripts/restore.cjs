const fs = require('fs/promises')
const path = require('path')

function dataDir() {
  return process.env.CLOTHHUB_DATA_DIR
    ? path.resolve(process.env.CLOTHHUB_DATA_DIR)
    : path.resolve(__dirname, '..', 'data')
}

async function main() {
  const sourceArgument = process.argv[2]
  if (!sourceArgument) throw new Error('Usage: npm run restore -- <backup-directory>')
  if (process.env.CLOTHHUB_RESTORE_CONFIRM !== 'yes') {
    throw new Error('Restore is destructive. Set CLOTHHUB_RESTORE_CONFIRM=yes after stopping the server.')
  }
  const source = path.resolve(sourceArgument)
  const target = dataDir()
  if (target === path.parse(target).root) throw new Error('Refusing to restore into a filesystem root')
  await fs.access(path.join(source, 'clothhub.db'))
  await fs.rm(target, { recursive: true, force: true })
  await fs.cp(source, target, { recursive: true, errorOnExist: true })
  console.log(`ClothHub data restored to ${target}`)
}

main().catch((error) => {
  console.error(`Restore failed: ${error.message}`)
  process.exitCode = 1
})

import fs from 'fs'
import os from 'os'
import path from 'path'
import { afterAll } from 'vitest'

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'clothhub-server-test-'))
const previousDataDir = process.env.CLOTHHUB_DATA_DIR
process.env.CLOTHHUB_DATA_DIR = dataDir

afterAll(() => {
  if (previousDataDir === undefined) delete process.env.CLOTHHUB_DATA_DIR
  else process.env.CLOTHHUB_DATA_DIR = previousDataDir
  fs.rmSync(dataDir, { recursive: true, force: true })
})

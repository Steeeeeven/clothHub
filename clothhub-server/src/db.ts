import fs from 'fs/promises'
import path from 'path'
import sqlite3 from 'sqlite3'
import { open, type Database } from 'sqlite'

const DATA_DIR = process.env.CLOTHHUB_DATA_DIR
  ? path.resolve(process.env.CLOTHHUB_DATA_DIR)
  : path.resolve(__dirname, '..', 'data')
const DB_FILE = path.join(DATA_DIR, 'clothhub.db')

export type ClothHubDatabase = Database<sqlite3.Database, sqlite3.Statement>

let dbPromise: Promise<ClothHubDatabase> | null = null

async function createDb() {
  await fs.mkdir(DATA_DIR, { recursive: true })
  const db = await open({
    filename: DB_FILE,
    driver: sqlite3.Database,
  })
  await initialize(db)
  return db
}

export async function getDb() {
  if (!dbPromise) {
    dbPromise = createDb().catch((error: unknown) => {
      dbPromise = null
      throw error
    })
  }
  return dbPromise
}

export async function closeDb() {
  if (!dbPromise) return
  const db = await dbPromise
  await db.close()
  dbPromise = null
}

export function getDataDir() {
  return DATA_DIR
}

async function initialize(db: ClothHubDatabase) {
  await db.exec('PRAGMA foreign_keys = ON')
  await db.exec('PRAGMA journal_mode = WAL')
  await db.exec('PRAGMA busy_timeout = 5000')

  await db.exec(`
    CREATE TABLE IF NOT EXISTS clothes (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      color TEXT,
      seasons TEXT NOT NULL,
      styleTags TEXT NOT NULL,
      imageUrl TEXT,
      notes TEXT,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS members (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      avatarId TEXT,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL,
      FOREIGN KEY (avatarId) REFERENCES avatars(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS avatars (
      id TEXT PRIMARY KEY,
      name TEXT,
      imageUrl TEXT NOT NULL,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS outfits (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT,
      thumbnailUrl TEXT,
      avatarId TEXT,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL,
      FOREIGN KEY (avatarId) REFERENCES avatars(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS outfit_items (
      outfitId TEXT NOT NULL,
      clothingItemId TEXT NOT NULL,
      x REAL NOT NULL,
      y REAL NOT NULL,
      scale REAL NOT NULL,
      rotation REAL NOT NULL,
      zIndex INTEGER NOT NULL,
      PRIMARY KEY (outfitId, clothingItemId),
      FOREIGN KEY (outfitId) REFERENCES outfits(id) ON DELETE CASCADE,
      FOREIGN KEY (clothingItemId) REFERENCES clothes(id) ON DELETE CASCADE
    );
  `)

  await ensureColumn(db, 'clothes', 'memberId', 'TEXT')
  await ensureColumn(db, 'clothes', 'storageStatus', "TEXT NOT NULL DEFAULT 'ACTIVE'")
  await ensureColumn(db, 'clothes', 'storageLocation', 'TEXT')
  await ensureColumn(db, 'clothes', 'wearCount', 'INTEGER NOT NULL DEFAULT 0')
  await ensureColumn(db, 'clothes', 'lastWornAt', 'TEXT')
  await ensureColumn(db, 'outfits', 'memberId', 'TEXT')
  await ensureColumn(db, 'outfits', 'tags', "TEXT NOT NULL DEFAULT '[]'")
}

async function ensureColumn(db: ClothHubDatabase, table: string, column: string, definition: string) {
  const columns = await db.all(`PRAGMA table_info(${table})`) as { name: string }[]
  if (columns.some((existing) => existing.name === column)) return
  await db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`)
}

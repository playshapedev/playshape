import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { dirname } from 'node:path'
import { existsSync, mkdirSync } from 'node:fs'
import * as schema from '../database/schema'
import { getDbPath } from './dataDir'

let _db: ReturnType<typeof drizzle<typeof schema>> | null = null

/**
 * Returns the Drizzle database instance. Initializes it on first call.
 *
 * In development, the database file lives at `data/playshape.db` in the
 * project root. In production (packaged Electron app), it lives in the
 * app's user data directory.
 */
export function useDb() {
  if (_db) return _db

  const dbPath = getDbPath()
  const dbDir = dirname(dbPath)
  if (!existsSync(dbDir)) {
    mkdirSync(dbDir, { recursive: true })
  }

  const sqlite = new Database(dbPath)

  // Enable WAL mode for better concurrent read performance
  sqlite.pragma('journal_mode = WAL')
  // Enable foreign key enforcement
  sqlite.pragma('foreign_keys = ON')

  _db = drizzle(sqlite, { schema })
  return _db
}


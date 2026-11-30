/**
 * Local storage (expo-sqlite): settings, calibration, BPM cache, plans and run history.
 * Everything stays on the phone.
 */
import * as SQLite from 'expo-sqlite';

let _db: SQLite.SQLiteDatabase | null = null;

export function db(): SQLite.SQLiteDatabase {
  if (!_db) {
    _db = SQLite.openDatabaseSync('cadence.db');
    migrate(_db);
  }
  return _db;
}

function migrate(d: SQLite.SQLiteDatabase) {
  d.execSync(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS bpm (
      track_id TEXT PRIMARY KEY NOT NULL,
      bpm REAL,
      source TEXT NOT NULL,
      manual INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS runs (
      id TEXT PRIMARY KEY NOT NULL,
      started_at INTEGER NOT NULL,
      json TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS plans (
      id TEXT PRIMARY KEY NOT NULL,
      updated_at INTEGER NOT NULL,
      json TEXT NOT NULL
    );
  `);
}

export function kvGet<T>(key: string, fallback: T): T {
  const row = db().getFirstSync<{ value: string }>('SELECT value FROM kv WHERE key = ?', key);
  if (!row) return fallback;
  try {
    return JSON.parse(row.value) as T;
  } catch {
    return fallback;
  }
}

export function kvSet(key: string, value: unknown) {
  db().runSync('INSERT OR REPLACE INTO kv (key, value) VALUES (?, ?)', key, JSON.stringify(value));
}

export function kvDelete(key: string) {
  db().runSync('DELETE FROM kv WHERE key = ?', key);
}

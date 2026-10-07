import { createStore, get, set, del, type UseStore } from 'idb-keyval'

/**
 * Thin IndexedDB wrapper. Everything stays on this device so the app works on a shop
 * floor with no network. If IndexedDB is blocked (private window, locked-down browser)
 * data is kept in memory for the session and the UI says so.
 */
let db: UseStore | null = null
const memory = new Map<string, unknown>()
let available = true

function store(): UseStore | null {
  if (!available) return null
  if (db) return db
  try {
    db = createStore('cell-runoff', 'kv')
    return db
  } catch {
    available = false
    return null
  }
}

export async function readKey<T>(key: string): Promise<T | undefined> {
  const s = store()
  if (!s) return memory.get(key) as T | undefined
  try {
    return await get<T>(key, s)
  } catch {
    available = false
    return memory.get(key) as T | undefined
  }
}

export async function writeKey(key: string, value: unknown): Promise<void> {
  memory.set(key, value)
  const s = store()
  if (!s) return
  try {
    await set(key, value, s)
  } catch {
    available = false
  }
}

export async function deleteKey(key: string): Promise<void> {
  memory.delete(key)
  const s = store()
  if (!s) return
  try {
    await del(key, s)
  } catch {
    available = false
  }
}

export const storageAvailable = (): boolean => available

import { createStore, del, get, getMany, keys, set, type UseStore } from 'idb-keyval'

/**
 * Thin IndexedDB wrapper. Everything stays on this device so the app works on a shop
 * floor with no network. If IndexedDB is blocked (private window, locked-down browser)
 * data is kept in memory for the session and the UI says so.
 */
let db: UseStore | null = null
const memory = new Map<string, unknown>()
/** False once IndexedDB cannot be opened or read: the session runs from memory. */
let available = true
/** True once a write failed (for example, storage is full). Reads keep working so nothing already saved disappears. */
let writeFailed = false
let onUnavailable: (() => void) | undefined

/** Called whenever saving stops working, so the UI can warn that changes are no longer kept. */
export function onStorageUnavailable(handler: () => void) {
  onUnavailable = handler
}

function giveUp() {
  available = false
  onUnavailable?.()
}

function store(): UseStore | null {
  if (!available) return null
  if (db) return db
  try {
    db = createStore('cell-runoff', 'kv')
    return db
  } catch {
    giveUp()
    return null
  }
}

export async function readKey<T>(key: string): Promise<T | undefined> {
  const s = store()
  if (!s) return memory.get(key) as T | undefined
  try {
    return await get<T>(key, s)
  } catch {
    giveUp()
    return memory.get(key) as T | undefined
  }
}

/** Reads every value whose key starts with the prefix. */
export async function readPrefix<T>(prefix: string): Promise<T[]> {
  const fromMemory = () => [...memory.entries()].filter(([k]) => k.startsWith(prefix)).map(([, v]) => v as T)
  const s = store()
  if (!s) return fromMemory()
  try {
    const matching = (await keys(s)).filter((k): k is string => typeof k === 'string' && k.startsWith(prefix))
    return (await getMany<T>(matching, s)).filter((v): v is T => v !== undefined)
  } catch {
    giveUp()
    return fromMemory()
  }
}

/** Writes a value. Rejects when the device refuses the write, so callers can tell the user. */
export async function writeKey(key: string, value: unknown): Promise<void> {
  memory.set(key, value)
  const s = store()
  if (!s) return
  try {
    await set(key, value, s)
  } catch (e) {
    writeFailed = true
    onUnavailable?.()
    throw e
  }
}

export async function deleteKey(key: string): Promise<void> {
  memory.delete(key)
  const s = store()
  if (!s) return
  try {
    await del(key, s)
  } catch (e) {
    writeFailed = true
    onUnavailable?.()
    throw e
  }
}

export const storageAvailable = (): boolean => available && !writeFailed

import { create } from 'zustand'
import { immer } from 'zustand/middleware/immer'
import { produce } from 'immer'
import type { Runoff } from '../lib/types'
import { nowIso } from '../lib/id'
import { deleteKey, onStorageUnavailable, readKey, readPrefix, storageAvailable, writeKey } from './storage'

type Recipe = (r: Runoff) => void

/**
 * Changes made to each runoff since it was last saved. If another tab saves the same runoff
 * first, these are replayed on top of its version so neither tab's edits are lost.
 */
const pending = new Map<string, Recipe[]>()

/** Each runoff is stored under its own key, so a save only touches the runoffs that changed. */
const runoffKey = (id: string) => `runoff:${id}`
const INIT_KEY = 'meta:initialized'
/** Storage format from before per-runoff keys; migrated on load. */
const LEGACY_KEY = 'runoffs:v1'

interface State {
  runoffs: Runoff[]
  hydrated: boolean
  /** False when this device is refusing to save (blocked or full storage). */
  storageOk: boolean
}

interface Actions {
  add: (r: Runoff) => void
  remove: (id: string) => void
  /**
   * Applies a change to one runoff, stamps updatedAt and optionally writes an activity log line.
   * A log function runs after the change and can return undefined to skip logging.
   */
  mutate: (id: string, fn: (r: Runoff) => void, log?: string | ((r: Runoff) => string | undefined)) => void
  removeExamples: () => void
  restoreExamples: (examples: Runoff[]) => void
}

export const useStore = create<State & Actions>()(
  immer((set) => ({
    runoffs: [],
    hydrated: false,
    storageOk: true,
    add: (r) =>
      set((s) => {
        s.runoffs = [r, ...s.runoffs.filter((x) => x.id !== r.id)]
      }),
    remove: (id) =>
      set((s) => {
        s.runoffs = s.runoffs.filter((r) => r.id !== id)
      }),
    mutate: (id, fn, log) =>
      set((s) => {
        const r = s.runoffs.find((x) => x.id === id)
        if (!r) return
        const recipe: Recipe = (d) => {
          fn(d)
          d.updatedAt = nowIso()
          const text = typeof log === 'function' ? log(d) : log
          if (text) d.log.push({ at: d.updatedAt, text })
        }
        recipe(r)
        pending.set(id, [...(pending.get(id) ?? []), recipe])
      }),
    removeExamples: () =>
      set((s) => {
        s.runoffs = s.runoffs.filter((r) => !r.example)
      }),
    restoreExamples: (examples) =>
      set((s) => {
        const nonExamples = s.runoffs.filter((r) => !r.example)
        s.runoffs = [...nonExamples, ...examples]
      }),
  })),
)

export const useRunoff = (id: string | undefined): Runoff | undefined =>
  useStore((s) => (id ? s.runoffs.find((r) => r.id === id) : undefined))

// ---------- Persistence ----------

const dirty = new Set<string>()
const deleted = new Set<string>()
let timer: ReturnType<typeof setTimeout> | undefined
let applyingRemote = false

/** Lets other open tabs of the app pick up saved changes instead of overwriting them later. Opened by hydrate(). */
let channel: BroadcastChannel | undefined

interface SavedMessage {
  changed: string[]
  deleted: string[]
}

function markFailed() {
  if (useStore.getState().storageOk) useStore.setState({ storageOk: false })
}
onStorageUnavailable(markFailed)

/** Writes pending changes now. Exported for tests; the app flushes on a short debounce and when the page hides. */
export async function flush(): Promise<void> {
  if (timer) clearTimeout(timer)
  timer = undefined
  if (dirty.size === 0 && deleted.size === 0) return
  const byId = new Map(useStore.getState().runoffs.map((r) => [r.id, r]))
  const changed = [...dirty]
  const removed = [...deleted]
  dirty.clear()
  deleted.clear()
  for (const id of [...changed, ...removed]) pending.delete(id)
  try {
    await Promise.all([
      ...changed.map((id) => {
        const r = byId.get(id)
        return r ? writeKey(runoffKey(id), r) : Promise.resolve()
      }),
      ...removed.map((id) => deleteKey(runoffKey(id))),
    ])
    channel?.postMessage({ changed, deleted: removed } satisfies SavedMessage)
  } catch {
    markFailed()
  }
}

function schedule() {
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => void flush(), 300)
}

/** Records which runoffs changed, using immer's structural sharing: an untouched runoff keeps its object identity. */
function track(next: Runoff[], prev: Runoff[]) {
  if (applyingRemote) return
  const before = new Map(prev.map((r) => [r.id, r]))
  for (const r of next) {
    if (before.get(r.id) !== r) {
      dirty.add(r.id)
      deleted.delete(r.id)
    }
    before.delete(r.id)
  }
  for (const id of before.keys()) {
    deleted.add(id)
    dirty.delete(id)
  }
  if (dirty.size || deleted.size) schedule()
}

async function applyRemote(msg: SavedMessage) {
  const incoming = await Promise.all(msg.changed.map((id) => readKey<Runoff>(runoffKey(id))))
  const current = useStore.getState().runoffs
  const byId = new Map(current.map((r) => [r.id, r]))
  let next = current.filter((r) => !msg.deleted.includes(r.id) || dirty.has(r.id))
  for (const r of incoming) {
    if (!r) continue
    const mine = byId.get(r.id)
    let version = r
    if (mine && dirty.has(r.id)) {
      // Edited here too and not saved yet: replay this tab's changes on the other tab's version,
      // and keep it pending so the merged result is saved.
      const recipes = pending.get(r.id)
      if (recipes?.length) version = produce(r, (d) => recipes.forEach((fn) => fn(d)))
      else if (mine.updatedAt >= r.updatedAt) continue
    } else {
      dirty.delete(r.id)
    }
    next = mine ? next.map((x) => (x.id === r.id ? version : x)) : [version, ...next]
  }
  applyingRemote = true
  try {
    useStore.setState({ runoffs: next })
  } finally {
    applyingRemote = false
  }
}

/**
 * Loads saved runoffs. On the very first launch the store is seeded with marked example
 * runoffs so the app opens in a working state; they can be removed in one click.
 */
export async function hydrate(seed: () => Runoff[]): Promise<void> {
  const [stored, legacy, initialized] = await Promise.all([
    readPrefix<Runoff>('runoff:'),
    readKey<{ runoffs: Runoff[] }>(LEGACY_KEY),
    readKey<boolean>(INIT_KEY),
  ])
  let runoffs = stored
  const toWrite: Runoff[] = []
  if (legacy?.runoffs) {
    const have = new Set(runoffs.map((r) => r.id))
    const migrated = legacy.runoffs.filter((r) => !have.has(r.id))
    runoffs = [...runoffs, ...migrated]
    toWrite.push(...migrated)
  } else if (!initialized && runoffs.length === 0) {
    runoffs = seed()
    toWrite.push(...runoffs)
  }

  useStore.setState({ runoffs, hydrated: true, storageOk: storageAvailable() })

  try {
    await Promise.all(toWrite.map((r) => writeKey(runoffKey(r.id), r)))
    if (!initialized) await writeKey(INIT_KEY, true)
    if (legacy) await deleteKey(LEGACY_KEY)
  } catch {
    markFailed()
  }

  useStore.subscribe((s, prev) => {
    if (s.runoffs !== prev.runoffs) track(s.runoffs, prev.runoffs)
  })
  if (typeof BroadcastChannel !== 'undefined') {
    channel = new BroadcastChannel('cell-runoff')
    channel.addEventListener('message', (e: MessageEvent<SavedMessage>) => void applyRemote(e.data))
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', () => void flush())
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') void flush()
    })
  }
}

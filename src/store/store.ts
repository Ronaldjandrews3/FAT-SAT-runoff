import { create } from 'zustand'
import { immer } from 'zustand/middleware/immer'
import type { Runoff } from '../lib/types'
import { nowIso } from '../lib/id'
import { readKey, writeKey } from './storage'

const KEY = 'runoffs:v1'

interface Persisted {
  runoffs: Runoff[]
}

interface State {
  runoffs: Runoff[]
  hydrated: boolean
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
}

export const useStore = create<State & Actions>()(
  immer((set) => ({
    runoffs: [],
    hydrated: false,
    add: (r) =>
      set((s) => {
        s.runoffs.unshift(r)
      }),
    remove: (id) =>
      set((s) => {
        s.runoffs = s.runoffs.filter((r) => r.id !== id)
      }),
    mutate: (id, fn, log) =>
      set((s) => {
        const r = s.runoffs.find((x) => x.id === id)
        if (!r) return
        fn(r)
        r.updatedAt = nowIso()
        const text = typeof log === 'function' ? log(r) : log
        if (text) r.log.push({ at: r.updatedAt, text })
      }),
    removeExamples: () =>
      set((s) => {
        s.runoffs = s.runoffs.filter((r) => !r.example)
      }),
  })),
)

export const useRunoff = (id: string | undefined): Runoff | undefined =>
  useStore((s) => (id ? s.runoffs.find((r) => r.id === id) : undefined))

let timer: ReturnType<typeof setTimeout> | undefined
let pending: Runoff[] | undefined

function flush() {
  if (timer) clearTimeout(timer)
  timer = undefined
  if (pending) {
    const runoffs = pending
    pending = undefined
    void writeKey(KEY, { runoffs } satisfies Persisted)
  }
}

function schedule(runoffs: Runoff[]) {
  pending = runoffs
  if (timer) clearTimeout(timer)
  timer = setTimeout(flush, 300)
}

/**
 * Loads saved runoffs. On the very first launch the store is seeded with marked example
 * runoffs so the app opens in a working state; they can be removed in one click.
 */
export async function hydrate(seed: () => Runoff[]): Promise<void> {
  const saved = await readKey<Persisted>(KEY)
  const runoffs = saved?.runoffs ?? seed()
  useStore.setState({ runoffs, hydrated: true })
  if (!saved) schedule(runoffs)
  useStore.subscribe((s, prev) => {
    if (s.runoffs !== prev.runoffs) schedule(s.runoffs)
  })
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flush()
    })
  }
}

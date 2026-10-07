import { useSyncExternalStore } from 'react'

export type Tab = 'overview' | 'protocol' | 'study' | 'punch' | 'signoff' | 'report'
export const TABS: Tab[] = ['overview', 'protocol', 'study', 'punch', 'signoff', 'report']

export type Route =
  | { name: 'home' }
  | { name: 'new'; kind?: 'FAT' | 'SAT' }
  | { name: 'runoff'; id: string; tab: Tab; focus?: string }

function readHash(): string {
  try {
    return window.location.hash.replace(/^#/, '') || '/'
  } catch {
    return '/'
  }
}

// The path lives in memory and is mirrored to the URL hash when the browser allows it,
// so the app also works inside sandboxed frames that refuse hash changes.
let current = readHash()
const listeners = new Set<() => void>()

if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', () => {
    const next = readHash()
    if (next !== current) {
      current = next
      listeners.forEach((l) => l())
    }
  })
}

export function navigate(path: string) {
  if (path === current) return
  current = path
  try {
    window.location.hash = path
  } catch {
    /* sandboxed: in-memory routing only */
  }
  listeners.forEach((l) => l())
  window.scrollTo({ top: 0 })
}

export function parse(path: string): Route {
  const parts = path.split('/').filter(Boolean)
  if (parts[0] === 'new') return { name: 'new', kind: parts[1] === 'SAT' ? 'SAT' : parts[1] === 'FAT' ? 'FAT' : undefined }
  if (parts[0] === 'r' && parts[1]) {
    const tab = (TABS as string[]).includes(parts[2]) ? (parts[2] as Tab) : 'overview'
    return { name: 'runoff', id: parts[1], tab, focus: parts[3] }
  }
  return { name: 'home' }
}

export function useRoute(): Route {
  const path = useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => current,
  )
  return parse(path)
}

export const runoffPath = (id: string, tab: Tab = 'overview', focus?: string) => `/r/${id}/${tab}${focus ? `/${focus}` : ''}`

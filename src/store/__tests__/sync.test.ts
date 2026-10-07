import 'fake-indexeddb/auto'
import { describe, expect, it, vi } from 'vitest'
import type { Runoff } from '../../lib/types'

type StoreModule = typeof import('../store')
type ActionsModule = typeof import('../actions')

/** A second copy of the app's modules, standing in for another open tab on the same device. */
async function openTab(): Promise<{ store: StoreModule; actions: ActionsModule }> {
  vi.resetModules()
  const store = await import('../store')
  const actions = await import('../actions')
  return { store, actions }
}

const until = async (check: () => boolean) => {
  for (let i = 0; i < 100 && !check(); i++) await new Promise((r) => setTimeout(r, 20))
}

describe('two tabs on one device', () => {
  it('keep both edits when the same runoff is changed in both before either saves', async () => {
    const { createRunoff, defaultTargets, emptyCell } = await import('../../lib/factory')
    const seed = createRunoff({ kind: 'FAT', cell: { ...emptyCell(), cellName: 'Shared' }, targets: defaultTargets(), sectionCodes: ['SAF'] })
    const a = await openTab()
    await a.store.hydrate(() => [seed])
    const b = await openTab()
    await b.store.hydrate(() => [])

    const [first, second] = seed.sections[0].items
    a.actions.updateItem(seed.id, first.id, { notes: 'Guard gap at door 2' })
    b.actions.setItemStatus(seed.id, second.id, 'pass', 'JD')
    await b.store.flush()
    await until(() => a.store.useStore.getState().runoffs[0].sections[0].items[1].status === 'pass')
    await a.store.flush()
    await until(() => b.store.useStore.getState().runoffs[0].sections[0].items[0].notes !== '')

    for (const tab of [a, b]) {
      const r: Runoff = tab.store.useStore.getState().runoffs[0]
      expect(r.sections[0].items[0].notes).toBe('Guard gap at door 2')
      expect(r.sections[0].items[1].status).toBe('pass')
    }
  })

  it('warns when saving stops working after a failed read', async () => {
    const { store } = await openTab()
    await store.hydrate(() => [])
    expect(store.useStore.getState().storageOk).toBe(true)
    const get = IDBObjectStore.prototype.get
    IDBObjectStore.prototype.get = () => {
      throw new Error('Connection to Indexed Database server lost')
    }
    try {
      const { readKey } = await import('../storage')
      await readKey('photo:missing')
    } finally {
      IDBObjectStore.prototype.get = get
    }
    expect(store.useStore.getState().storageOk).toBe(false)
  })
})

import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { flush, hydrate, useStore } from '../store'
import { readKey, readPrefix } from '../storage'
import { createRunoff, defaultTargets, emptyCell } from '../../lib/factory'
import type { Runoff } from '../../lib/types'

const make = (name: string): Runoff =>
  createRunoff({ kind: 'FAT', cell: { ...emptyCell(), cellName: name }, targets: defaultTargets(), sectionCodes: ['SAF'] })

describe('persistence', () => {
  it('seeds once, stores each runoff under its own key, and writes only what changed', async () => {
    const seeded = [make('A'), make('B')]
    await hydrate(() => seeded)
    expect(useStore.getState().runoffs.map((r) => r.cell.cellName)).toEqual(['A', 'B'])
    expect((await readPrefix<Runoff>('runoff:')).map((r) => r.cell.cellName).sort()).toEqual(['A', 'B'])
    expect(await readKey('meta:initialized')).toBe(true)

    const [a, b] = useStore.getState().runoffs
    useStore.getState().mutate(a.id, (r) => {
      r.cell.cellName = 'A2'
    })
    useStore.getState().remove(b.id)
    await flush()
    const stored = await readPrefix<Runoff>('runoff:')
    expect(stored.map((r) => r.cell.cellName)).toEqual(['A2'])
  })
})

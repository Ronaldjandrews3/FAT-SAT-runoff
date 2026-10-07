import { describe, expect, it } from 'vitest'
import { createRunoff, defaultTargets, emptyCell, startSatFromFat } from '../factory'
import { dispositionRule, failsWithoutPunch, protocolCounts, runoffPhase, signoffGates } from '../readiness'
import type { PunchItem, Runoff } from '../types'

function fat(): Runoff {
  return createRunoff({ kind: 'FAT', cell: { ...emptyCell(), cellName: 'Cell' }, targets: defaultTargets(), sectionCodes: ['SAF', 'PRF'] })
}

function punch(r: Runoff, p: Partial<PunchItem>): PunchItem {
  const item: PunchItem = { id: `p${r.punch.length}`, number: r.punch.length + 1, title: 'x', detail: '', severity: 'B', category: 'Other', responsible: 'Integrator', owner: '', status: 'open', createdAt: '', photoIds: [], ...p }
  r.punch.push(item)
  return item
}

const items = (r: Runoff) => r.sections.flatMap((s) => s.items)

describe('sign-off gates', () => {
  it('starts not-started with every gate except A items failing', () => {
    const r = fat()
    expect(runoffPhase(r)).toBe('not-started')
    const gates = Object.fromEntries(signoffGates(r).map((g) => [g.id, g.ok]))
    expect(gates).toEqual({ executed: false, tracked: true, 'no-a': true, performance: false })
    expect(dispositionRule(r, 'accepted').allowed).toBe(false)
    expect(dispositionRule(r, 'rejected').allowed).toBe(true)
  })

  it('requires failed items to be on the punch list before acceptance with exceptions', () => {
    const r = fat()
    for (const i of items(r)) i.status = 'pass'
    const failed = items(r)[0]
    failed.status = 'fail'
    expect(failsWithoutPunch(r).map((i) => i.id)).toEqual([failed.id])
    expect(runoffPhase(r)).toBe('in-progress')
    expect(dispositionRule(r, 'accepted-exceptions').allowed).toBe(false)

    punch(r, { severity: 'B', testItemId: failed.id })
    expect(runoffPhase(r)).toBe('ready')
    expect(dispositionRule(r, 'accepted-exceptions').allowed).toBe(true)
    expect(dispositionRule(r, 'accepted').allowed).toBe(true)
  })

  it('blocks a clean acceptance while an A item is open', () => {
    const r = fat()
    for (const i of items(r)) i.status = 'pass'
    const a = punch(r, { severity: 'A' })
    expect(dispositionRule(r, 'accepted').allowed).toBe(false)
    expect(dispositionRule(r, 'accepted-exceptions').allowed).toBe(true)
    a.status = 'closed'
    expect(dispositionRule(r, 'accepted').allowed).toBe(true)
  })

  it('reports the signed disposition once locked', () => {
    const r = fat()
    r.signoff = { disposition: 'accepted', comments: '', signatures: [], lockedAt: '2026-01-01T00:00:00Z' }
    expect(runoffPhase(r)).toBe('accepted')
  })
})

describe('templates', () => {
  it('ties performance limits to targets', () => {
    const r = fat()
    const prf = r.sections.find((s) => s.code === 'PRF')!
    const cycle = prf.items.find((i) => i.metric === 'cycleTime')!
    const pph = prf.items.find((i) => i.metric === 'throughput')!
    expect(cycle.measure).toMatchObject({ unit: 's', max: 45 })
    expect(pph.measure).toMatchObject({ unit: 'PPH', min: 80 })
    expect(prf.items.map((i) => i.code)).toEqual(['PRF-01', 'PRF-02', 'PRF-03', 'PRF-04', 'PRF-05', 'PRF-06'])
  })
})

describe('startSatFromFat', () => {
  it('carries unclosed punch items, renumbered, with their FAT reference', () => {
    const r = fat()
    punch(r, { severity: 'A', status: 'closed' })
    punch(r, { severity: 'B', status: 'open', testItemId: items(r)[0].id })
    punch(r, { severity: 'C', status: 'verify' })
    r.team.push({ id: 't', name: 'A Person', company: 'Co', role: 'PM' })

    const sat = startSatFromFat(r)
    expect(sat.kind).toBe('SAT')
    expect(sat.sourceId).toBe(r.id)
    expect(sat.cell).toEqual(r.cell)
    expect(sat.team[0].name).toBe('A Person')
    expect(sat.team[0].id).not.toBe('t')
    expect(sat.punch.map((p) => [p.number, p.origin, p.status])).toEqual([
      [1, 'FAT P-002', 'open'],
      [2, 'FAT P-003', 'verify'],
    ])
    expect(sat.punch.every((p) => p.testItemId === undefined)).toBe(true)
    expect(sat.sections.map((s) => s.code)).toContain('INT')
    expect(protocolCounts(sat).executed).toBe(0)
  })
})

import { beforeEach, describe, expect, it } from 'vitest'
import { useStore } from '../store'
import {
  addCycles, addItem, addPunch, addSection, removeItem, setItemStatus, setMeasuredValue, setSignoffDraft, sign, updateDetails, updatePunch,
} from '../actions'
import { createRunoff, defaultTargets, emptyCell } from '../../lib/factory'
import type { Runoff } from '../../lib/types'

const get = (id: string) => useStore.getState().runoffs.find((r) => r.id === id)!
const items = (r: Runoff) => r.sections.flatMap((s) => s.items)

let id = ''
beforeEach(() => {
  const r = createRunoff({ kind: 'FAT', cell: { ...emptyCell(), cellName: 'Cell' }, targets: defaultTargets(), sectionCodes: ['SAF', 'PRF'] })
  id = r.id
  useStore.setState({ runoffs: [r] })
})

function lock() {
  setSignoffDraft(id, { disposition: 'rejected', comments: 'Not ready' })
  sign(id, { role: 'Customer', name: 'C', title: '', company: '', image: 'x' })
  sign(id, { role: 'Integrator', name: 'I', title: '', company: '', image: 'x' })
}

describe('signed runoffs', () => {
  it('lock after both signatures and refuse protocol, study and details changes', () => {
    lock()
    const r = get(id)
    expect(r.signoff.lockedAt).toBeTruthy()
    const item = items(r)[0]
    setItemStatus(id, item.id, 'pass', 'JD')
    addCycles(id, [40])
    updateDetails(id, { ...r.cell, cellName: 'Changed' }, { ...r.targets, cycleTime: 10 })
    const after = get(id)
    expect(items(after)[0].status).toBe('pending')
    expect(after.study.cycles).toHaveLength(0)
    expect(after.cell.cellName).toBe('Cell')
    expect(after.targets.cycleTime).toBe(45)
  })

  it('still let the punch list be worked', () => {
    lock()
    const pid = addPunch(id, { title: 'Guard gap', detail: '', severity: 'B', category: 'Safety', responsible: 'Integrator', owner: '' })
    updatePunch(id, pid, { status: 'closed' })
    expect(get(id).punch[0].status).toBe('closed')
  })

  it('freeze the disposition and conditions once anyone has signed', () => {
    setSignoffDraft(id, { disposition: 'rejected', comments: 'Fix SAF-01' })
    sign(id, { role: 'Customer', name: 'C', title: '', company: '', image: 'x' })
    setSignoffDraft(id, { disposition: 'accepted', comments: '' })
    expect(get(id).signoff).toMatchObject({ disposition: 'rejected', comments: 'Fix SAF-01' })
  })
})

describe('protocol edits', () => {
  it('never reuse an item code after a removal', () => {
    const sec = get(id).sections[0]
    addItem(id, sec.id, 'A')
    addItem(id, sec.id, 'B')
    const a = get(id).sections[0].items.find((i) => i.title === 'A')!
    removeItem(id, a.id)
    addItem(id, sec.id, 'C')
    const codes = get(id).sections[0].items.map((i) => i.code)
    expect(new Set(codes).size).toBe(codes.length)
  })

  it('give a new section a unique code', () => {
    addSection(id, 'Safety additions', 'SAF')
    addSection(id, 'More safety', 'SAF')
    expect(get(id).sections.map((s) => s.code)).toEqual(['SAF', 'PRF', 'SAF2', 'SAF3'])
  })

  it('record the current witness, not one left from an earlier execution', () => {
    const item = items(get(id))[0]
    setItemStatus(id, item.id, 'pass', 'JD')
    setItemStatus(id, item.id, 'pending')
    setItemStatus(id, item.id, 'pass')
    expect(items(get(id))[0].witness).toBeUndefined()
  })

  it('re-check measured results when a target changes', () => {
    const prf = items(get(id)).find((i) => i.metric === 'cycleTime')!
    setMeasuredValue(id, prf.id, 44)
    expect(items(get(id)).find((i) => i.id === prf.id)!.status).toBe('pass')
    const r = get(id)
    updateDetails(id, r.cell, { ...r.targets, cycleTime: 40 })
    expect(items(get(id)).find((i) => i.id === prf.id)!.status).toBe('fail')
  })

  it('keep a result set by hand when details are saved without a target change', () => {
    const prf = items(get(id)).find((i) => i.metric === 'cycleTime')!
    setMeasuredValue(id, prf.id, 44)
    setItemStatus(id, prf.id, 'fail')
    const r = get(id)
    updateDetails(id, { ...r.cell, site: 'Plant 2' }, r.targets)
    expect(items(get(id)).find((i) => i.id === prf.id)!.status).toBe('fail')
    updateDetails(id, get(id).cell, { ...r.targets, cycleTime: 50 })
    expect(items(get(id)).find((i) => i.id === prf.id)!.status).toBe('fail')
  })

  it('carry a changed run window to the study unless it was set separately', () => {
    const r = get(id)
    updateDetails(id, r.cell, { ...r.targets, runMinutes: 120 })
    expect(get(id).study.plannedMinutes).toBe(120)
  })
})

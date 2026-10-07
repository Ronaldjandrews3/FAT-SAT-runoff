import type {
  CellInfo, DowntimeEvent, ItemStatus, Participant, PunchItem, Runoff, Section, Signature, Targets, TestItem,
} from '../lib/types'
import { nowIso, uid } from '../lib/id'
import { applyTargetsToSections } from '../lib/templates'
import { nextPunchNumber } from '../lib/factory'
import { punchCode } from '../lib/format'
import { withinLimits } from '../lib/stats'
import { useStore } from './store'

const mutate: ReturnType<typeof useStore.getState>['mutate'] = (id, fn, log) => useStore.getState().mutate(id, fn, log)

function findItem(r: Runoff, itemId: string): TestItem | undefined {
  for (const s of r.sections) {
    const item = s.items.find((i) => i.id === itemId)
    if (item) return item
  }
  return undefined
}

const STATUS_WORD: Record<ItemStatus, string> = { pass: 'passed', fail: 'failed', na: 'marked N/A', pending: 'reset to pending' }

export function setItemStatus(runoffId: string, itemId: string, status: ItemStatus, witness?: string) {
  let code = ''
  mutate(runoffId, (r) => {
    const item = findItem(r, itemId)
    if (!item) return
    code = item.code
    item.status = status
    item.executedAt = status === 'pending' ? undefined : nowIso()
    if (witness !== undefined) item.witness = witness
  }, () => (status === 'fail' && code ? `${code} ${STATUS_WORD[status]}` : undefined))
}

export function updateItem(runoffId: string, itemId: string, patch: Partial<TestItem>) {
  mutate(runoffId, (r) => {
    const item = findItem(r, itemId)
    if (item) Object.assign(item, patch)
  })
}

/** Records a measured value; when the item has limits the result follows the value. */
export function setMeasuredValue(runoffId: string, itemId: string, value: number | null) {
  mutate(runoffId, (r) => {
    const item = findItem(r, itemId)
    if (!item?.measure) return
    item.measure.value = value
    const { min, max } = item.measure
    if (value === null || (min === undefined && max === undefined)) return
    item.status = withinLimits(value, min, max) ? 'pass' : 'fail'
    item.executedAt = nowIso()
  })
}

export function addItem(runoffId: string, sectionId: string, title: string) {
  mutate(runoffId, (r) => {
    const section = r.sections.find((s) => s.id === sectionId)
    if (!section) return
    const n = section.items.length + 1
    section.items.push({
      id: uid(), code: `${section.code}-${String(n).padStart(2, '0')}`, title, status: 'pending', notes: '', photoIds: [], custom: true,
    })
  }, `Item added: ${title}`)
}

export function removeItem(runoffId: string, itemId: string) {
  mutate(runoffId, (r) => {
    for (const s of r.sections) s.items = s.items.filter((i) => i.id !== itemId)
  })
}

export function addSection(runoffId: string, title: string, code: string): string {
  const section: Section = { id: uid(), code: code.toUpperCase().slice(0, 4), title, items: [] }
  mutate(runoffId, (r) => {
    r.sections.push(section)
  }, `Section added: ${title}`)
  return section.id
}

export type NewPunch = Omit<PunchItem, 'id' | 'number' | 'createdAt' | 'photoIds' | 'status'> & Partial<Pick<PunchItem, 'status' | 'photoIds'>>

export function addPunch(runoffId: string, p: NewPunch): string {
  const id = uid()
  let number = 0
  mutate(runoffId, (r) => {
    number = nextPunchNumber(r)
    r.punch.push({ status: 'open', photoIds: [], ...p, id, number, createdAt: nowIso() })
  }, () => `${punchCode(number)} opened (${p.severity}): ${p.title}`)
  return id
}

export function updatePunch(runoffId: string, punchId: string, patch: Partial<PunchItem>) {
  let log: string | undefined
  mutate(runoffId, (r) => {
    const p = r.punch.find((x) => x.id === punchId)
    if (!p) return
    if (patch.status && patch.status !== p.status) {
      if (patch.status === 'closed') {
        patch.closedAt = nowIso()
        log = `${punchCode(p.number)} closed`
      } else if (p.status === 'closed') {
        patch.closedAt = undefined
        log = `${punchCode(p.number)} reopened`
      }
    }
    Object.assign(p, patch)
  }, () => log)
}

export function removePunch(runoffId: string, punchId: string) {
  mutate(runoffId, (r) => {
    const p = r.punch.find((x) => x.id === punchId)
    r.punch = r.punch.filter((x) => x.id !== punchId)
    if (p) r.log.push({ at: nowIso(), text: `${punchCode(p.number)} deleted` })
  })
}

export function addCycles(runoffId: string, seconds: number[], good = true) {
  const at = nowIso()
  mutate(runoffId, (r) => {
    for (const s of seconds) r.study.cycles.push({ id: uid(), seconds: Math.round(s * 100) / 100, at, good })
  })
}

export function toggleCycleGood(runoffId: string, cycleId: string) {
  mutate(runoffId, (r) => {
    const c = r.study.cycles.find((x) => x.id === cycleId)
    if (c) c.good = !c.good
  })
}

export function removeCycle(runoffId: string, cycleId: string) {
  mutate(runoffId, (r) => {
    r.study.cycles = r.study.cycles.filter((c) => c.id !== cycleId)
  })
}

export function clearCycles(runoffId: string) {
  mutate(runoffId, (r) => {
    r.study.cycles = []
    r.study.downtime = []
  }, 'Cycle study cleared')
}

export function addDowntime(runoffId: string, d: Omit<DowntimeEvent, 'id' | 'at'>) {
  mutate(runoffId, (r) => {
    r.study.downtime.push({ ...d, id: uid(), at: nowIso() })
  })
}

export function removeDowntime(runoffId: string, downtimeId: string) {
  mutate(runoffId, (r) => {
    r.study.downtime = r.study.downtime.filter((d) => d.id !== downtimeId)
  })
}

export function setPlannedMinutes(runoffId: string, minutes: number | undefined) {
  mutate(runoffId, (r) => {
    r.study.plannedMinutes = minutes
  })
}

export function updateDetails(runoffId: string, cell: CellInfo, targets: Targets, scheduledDate?: string) {
  mutate(runoffId, (r) => {
    r.cell = cell
    r.targets = targets
    r.scheduledDate = scheduledDate
    applyTargetsToSections(r.sections, targets)
  }, 'Cell details and targets updated')
}

export function addParticipant(runoffId: string, p: Omit<Participant, 'id'>) {
  mutate(runoffId, (r) => {
    r.team.push({ ...p, id: uid() })
  })
}

export function removeParticipant(runoffId: string, participantId: string) {
  mutate(runoffId, (r) => {
    r.team = r.team.filter((p) => p.id !== participantId)
  })
}

export function setSignoffDraft(runoffId: string, patch: Pick<Runoff['signoff'], 'disposition' | 'comments'>) {
  mutate(runoffId, (r) => {
    Object.assign(r.signoff, patch)
  })
}

/** Adds a signature. Once both the customer and the integrator have signed, the runoff locks. */
export function sign(runoffId: string, s: Omit<Signature, 'id' | 'signedAt'>) {
  mutate(runoffId, (r) => {
    r.signoff.signatures = r.signoff.signatures.filter((x) => x.role !== s.role)
    r.signoff.signatures.push({ ...s, id: uid(), signedAt: nowIso() })
    r.log.push({ at: nowIso(), text: `Signed by ${s.name} (${s.role})` })
    const roles = new Set(r.signoff.signatures.map((x) => x.role))
    if (roles.has('Customer') && roles.has('Integrator')) {
      r.signoff.lockedAt = nowIso()
      r.log.push({ at: r.signoff.lockedAt, text: 'Runoff signed off and locked' })
    }
  })
}

export function removeSignature(runoffId: string, signatureId: string) {
  mutate(runoffId, (r) => {
    r.signoff.signatures = r.signoff.signatures.filter((s) => s.id !== signatureId)
  })
}

export function reopen(runoffId: string, reason: string) {
  mutate(runoffId, (r) => {
    r.signoff.lockedAt = undefined
    r.signoff.signatures = []
  }, `Reopened: ${reason}`)
}

export type PhotoTarget = { kind: 'item'; id: string } | { kind: 'punch'; id: string }

export function attachPhoto(runoffId: string, target: PhotoTarget, photoId: string) {
  mutate(runoffId, (r) => {
    const owner = target.kind === 'item' ? findItem(r, target.id) : r.punch.find((p) => p.id === target.id)
    owner?.photoIds.push(photoId)
  })
}

export function detachPhoto(runoffId: string, target: PhotoTarget, photoId: string) {
  mutate(runoffId, (r) => {
    const owner = target.kind === 'item' ? findItem(r, target.id) : r.punch.find((p) => p.id === target.id)
    if (owner) owner.photoIds = owner.photoIds.filter((x) => x !== photoId)
  })
}

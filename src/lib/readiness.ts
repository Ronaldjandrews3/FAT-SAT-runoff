import type { Disposition, PunchItem, Runoff, RunoffPhase, Section, TestItem } from './types'
import { plural } from './format'

export interface Counts {
  total: number
  pass: number
  fail: number
  na: number
  pending: number
  executed: number
  /** Share of items with a result, 0–100. */
  pct: number
}

export function countItems(items: TestItem[]): Counts {
  const c = { total: items.length, pass: 0, fail: 0, na: 0, pending: 0 }
  for (const i of items) c[i.status] += 1
  const executed = c.total - c.pending
  return { ...c, executed, pct: c.total ? (executed / c.total) * 100 : 0 }
}

export const allItems = (sections: Section[]): TestItem[] => sections.flatMap((s) => s.items)

export const protocolCounts = (r: Runoff): Counts => countItems(allItems(r.sections))

export interface PunchCounts {
  total: number
  open: number
  closed: number
  A: number
  B: number
  C: number
  overdue: number
}

export function isOverdue(p: PunchItem, today = new Date()): boolean {
  if (!p.due || p.status === 'closed') return false
  const due = new Date(`${p.due}T23:59:59`)
  return due.getTime() < today.getTime()
}

export function punchCounts(punch: PunchItem[]): PunchCounts {
  const c: PunchCounts = { total: punch.length, open: 0, closed: 0, A: 0, B: 0, C: 0, overdue: 0 }
  for (const p of punch) {
    if (p.status === 'closed') {
      c.closed += 1
      continue
    }
    c.open += 1
    c[p.severity] += 1
    if (isOverdue(p)) c.overdue += 1
  }
  return c
}

export function failsWithoutPunch(r: Runoff): TestItem[] {
  const linked = new Set(r.punch.map((p) => p.testItemId).filter(Boolean))
  return allItems(r.sections).filter((i) => i.status === 'fail' && !linked.has(i.id))
}

export interface Gate {
  id: 'executed' | 'tracked' | 'no-a' | 'performance'
  label: string
  detail: string
  ok: boolean
}

export function signoffGates(r: Runoff): Gate[] {
  const counts = protocolCounts(r)
  const untracked = failsWithoutPunch(r)
  const punch = punchCounts(r.punch)
  const perf = allItems(r.sections).filter((i) => i.metric)
  const perfOpen = perf.filter((i) => i.status !== 'pass' && i.status !== 'na')
  return [
    {
      id: 'executed',
      label: 'Every protocol item has a result',
      detail: counts.pending ? `${plural(counts.pending, 'item')} still pending` : `${counts.total} of ${counts.total} executed`,
      ok: counts.pending === 0,
    },
    {
      id: 'tracked',
      label: 'Every failed item is on the punch list',
      detail: untracked.length ? `${untracked.map((i) => i.code).join(', ')} not on the punch list` : counts.fail ? `${plural(counts.fail, 'failure')} tracked` : 'No failures',
      ok: untracked.length === 0,
    },
    {
      id: 'no-a',
      label: 'No open A punch items',
      detail: punch.A ? `${plural(punch.A, 'open A item')}` : 'None open',
      ok: punch.A === 0,
    },
    {
      id: 'performance',
      label: 'Performance targets met',
      detail: perf.length === 0 ? 'No performance items in this protocol' : perfOpen.length ? `${perfOpen.map((i) => i.code).join(', ')} not passed` : 'All performance items passed',
      ok: perfOpen.length === 0,
    },
  ]
}

export interface DispositionRule {
  allowed: boolean
  reason: string
}

export function dispositionRule(r: Runoff, d: Disposition): DispositionRule {
  const gates = signoffGates(r)
  const byId = Object.fromEntries(gates.map((g) => [g.id, g])) as Record<Gate['id'], Gate>
  if (d === 'accepted') {
    const blocking = gates.filter((g) => !g.ok)
    return blocking.length
      ? { allowed: false, reason: `Needs: ${blocking.map((g) => g.label.toLowerCase()).join('; ')}.` }
      : { allowed: true, reason: 'All gates are green.' }
  }
  if (d === 'accepted-exceptions') {
    if (!byId.executed.ok) return { allowed: false, reason: 'Every protocol item needs a result first.' }
    if (!byId.tracked.ok) return { allowed: false, reason: 'Put every failed item on the punch list first.' }
    return { allowed: true, reason: 'Open punch items become conditions of acceptance. List them in the comments.' }
  }
  return { allowed: true, reason: 'Record what must change before the runoff is repeated.' }
}

export function runoffPhase(r: Runoff): RunoffPhase {
  if (r.signoff.lockedAt && r.signoff.disposition) return r.signoff.disposition
  const counts = protocolCounts(r)
  if (counts.executed === 0 && r.punch.length === 0 && r.study.cycles.length === 0) return 'not-started'
  if (counts.pending === 0 && failsWithoutPunch(r).length === 0) return 'ready'
  return 'in-progress'
}

export const PHASE_LABEL: Record<RunoffPhase, string> = {
  'not-started': 'Not started',
  'in-progress': 'In progress',
  ready: 'Ready for sign-off',
  accepted: 'Accepted',
  'accepted-exceptions': 'Accepted with exceptions',
  rejected: 'Rejected',
}

export const isLocked = (r: Runoff): boolean => Boolean(r.signoff.lockedAt)

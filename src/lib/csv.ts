import type { Runoff } from './types'
import { allItems } from './readiness'
import { punchCode } from './format'

function cell(v: unknown): string {
  const s = v === null || v === undefined ? '' : String(v)
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function toCsv(rows: unknown[][]): string {
  return rows.map((r) => r.map(cell).join(',')).join('\r\n')
}

export function punchCsv(r: Runoff): string {
  const codes = new Map(allItems(r.sections).map((i) => [i.id, i.code]))
  return toCsv([
    ['ID', 'Severity', 'Status', 'Title', 'Detail', 'Category', 'Responsible', 'Owner', 'Due', 'Test item', 'Origin', 'Created', 'Closed', 'Resolution'],
    ...r.punch.map((p) => [
      punchCode(p.number), p.severity, p.status, p.title, p.detail, p.category, p.responsible, p.owner, p.due ?? '',
      p.testItemId ? codes.get(p.testItemId) ?? '' : '', p.origin ?? '', p.createdAt, p.closedAt ?? '', p.resolution ?? '',
    ]),
  ])
}

export function cyclesCsv(r: Runoff): string {
  return toCsv([
    ['Cycle', 'Seconds', 'Result', 'Logged at'],
    ...r.study.cycles.map((c, i) => [i + 1, c.seconds.toFixed(2), c.good ? 'good' : 'reject', c.at]),
  ])
}

export function protocolCsv(r: Runoff): string {
  const rows: unknown[][] = [['Code', 'Section', 'Item', 'Result', 'Measured', 'Unit', 'Min', 'Max', 'Witness', 'Executed', 'Notes']]
  for (const s of r.sections) {
    for (const i of s.items) {
      rows.push([i.code, s.title, i.title, i.status, i.measure?.value ?? '', i.measure?.unit ?? '', i.measure?.min ?? '', i.measure?.max ?? '', i.witness ?? '', i.executedAt ?? '', i.notes])
    }
  }
  return toCsv(rows)
}

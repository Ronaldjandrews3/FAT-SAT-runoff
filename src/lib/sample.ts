import type { ItemStatus, PunchItem, Runoff } from './types'
import { createRunoff, defaultSectionCodes, startSatFromFat } from './factory'
import { allItems } from './readiness'
import { uid } from './id'

/** Small seeded PRNG so the examples look the same on every device. */
function mulberry32(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function normal(rand: () => number, mean: number, sd: number): number {
  const u = Math.max(rand(), 1e-9)
  const v = rand()
  return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
}

const DAY = 86_400_000
const daysAgo = (n: number, hour = 9) => {
  const d = new Date(Date.now() - n * DAY)
  d.setHours(hour, Math.floor((n * 37) % 60), 0, 0)
  return d.toISOString()
}
/** The local calendar date of an instant (not the UTC date, which is a day off east of UTC+9). */
const dateOnly = (iso: string) => {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** A hand-drawn-looking signature as an SVG data URL. */
function signatureImage(seed: number): string {
  const rand = mulberry32(seed)
  let d = `M 14 ${44 + rand() * 6}`
  let x = 14
  for (let i = 0; i < 9; i++) {
    const nx = x + 18 + rand() * 14
    d += ` C ${x + 6} ${10 + rand() * 20}, ${nx - 8} ${58 + rand() * 12}, ${nx} ${30 + rand() * 18}`
    x = nx
  }
  d += ` M 20 ${62 + rand() * 4} L ${x - 10} ${58 + rand() * 4}`
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 80"><path d="${d}" fill="none" stroke="#1b2430" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}

interface ResultPlan {
  /** Fraction of the section's items that have a result. */
  done: number
  fail?: string[]
  na?: string[]
}

function applyResults(r: Runoff, plan: Record<string, ResultPlan>, values: Record<string, number>, when: (i: number) => string, rand: () => number) {
  const witnesses = ['JM', 'RK', 'TD']
  let n = 0
  for (const s of r.sections) {
    const p = plan[s.code]
    if (!p) continue
    const count = Math.round(s.items.length * p.done)
    s.items.forEach((item, idx) => {
      if (idx >= count) return
      let status: ItemStatus = 'pass'
      if (p.fail?.includes(item.code)) status = 'fail'
      if (p.na?.includes(item.code)) status = 'na'
      item.status = status
      item.executedAt = when(n++)
      item.witness = witnesses[Math.floor(rand() * witnesses.length)]
      if (item.measure) {
        const { min, max } = item.measure
        item.measure.value = values[item.code] ?? (max !== undefined ? Math.round(max * 0.7 * 100) / 100 : (min ?? 0) * 1.4)
      }
    })
  }
}

function punch(p: Omit<PunchItem, 'id' | 'photoIds'>): PunchItem {
  return { ...p, id: uid(), photoIds: [] }
}

function weldCellFat(): Runoff {
  const rand = mulberry32(7)
  const r = createRunoff({
    kind: 'FAT',
    cell: {
      cellName: 'Robotic Weld Cell 3',
      cellId: 'WC-03',
      customer: 'Corliss Drive Systems',
      site: 'Greenville, SC',
      integrator: 'Brightline Automation',
      projectNo: 'BA-24117',
      poNo: '4500-88213',
      serialNo: 'BA24117-01',
      robots: '2 × 6-axis arc welding robots, 2-axis positioner',
      controls: 'GuardLogix 5580 safety PLC, 15 in HMI',
    },
    targets: { cycleTime: 68, partsPerCycle: 1, throughput: 46, availability: 90, fpy: 98, oee: 85, runMinutes: 240 },
    sectionCodes: defaultSectionCodes('FAT'),
    scheduledDate: dateOnly(daysAgo(1)),
    team: [
      { id: uid(), name: 'Jordan Mills', company: 'Brightline Automation', role: 'Controls lead' },
      { id: uid(), name: 'Renee Kowalski', company: 'Brightline Automation', role: 'Project manager' },
      { id: uid(), name: 'Tomás Diaz', company: 'Corliss Drive Systems', role: 'Manufacturing engineer (witness)' },
      { id: uid(), name: 'Amara Okafor', company: 'Corliss Drive Systems', role: 'EHS (witness)' },
    ],
  })
  r.example = true
  r.createdAt = daysAgo(3)
  applyResults(
    r,
    {
      DOC: { done: 1 }, MEC: { done: 1, fail: ['MEC-06'] }, ELE: { done: 1 }, SAF: { done: 0.9, fail: ['SAF-04'] },
      HMI: { done: 1, fail: ['HMI-02'] }, ROB: { done: 1 }, FUN: { done: 0.5, fail: ['FUN-03'] }, PRF: { done: 0.2 },
    },
    { 'ELE-03': 0.04, 'ELE-04': 350, 'ELE-05': 478, 'SAF-05': 212, 'SAF-08': 238, 'ROB-05': 0.04, 'FUN-04': 11 },
    (i) => daysAgo(1, 8 + Math.floor(i / 6)),
    rand,
  )
  const items = allItems(r.sections)
  const code = (c: string) => items.find((i) => i.code === c)?.id
  const saf4 = items.find((i) => i.code === 'SAF-04')
  if (saf4) saf4.notes = 'Muting stays active for ~1.5 s after robot leaves the load station.'
  const hmi2 = items.find((i) => i.code === 'HMI-02')
  if (hmi2) hmi2.notes = '6 of 112 alarms show tag names instead of text (ALM_217–222).'

  r.punch = [
    punch({ number: 1, title: 'Light curtain muting window too long at load station', detail: 'Muting must end when the robot leaves the shared zone. Shorten window and add robot zone confirmation.', severity: 'A', category: 'Safety', responsible: 'Integrator', owner: 'J. Mills', due: dateOnly(daysAgo(-2)), status: 'in-progress', testItemId: code('SAF-04'), createdAt: daysAgo(1, 10) }),
    punch({ number: 2, title: 'Station 2 recovery needs manual robot teach', detail: 'After an E-stop mid-weld the robot cannot return home without jogging. Add a recovery path.', severity: 'A', category: 'Robot', responsible: 'Integrator', owner: 'J. Mills', due: dateOnly(daysAgo(-3)), status: 'open', testItemId: code('FUN-03'), createdAt: daysAgo(1, 14) }),
    punch({ number: 3, title: 'Alarm text missing for ALM_217–222', detail: 'Add descriptive text and recovery steps.', severity: 'B', category: 'Controls', responsible: 'Integrator', owner: 'R. Kowalski', due: dateOnly(daysAgo(-7)), status: 'open', testItemId: code('HMI-02'), createdAt: daysAgo(1, 11) }),
    punch({ number: 4, title: 'Pinch-point labels missing on positioner', detail: 'Two ANSI Z535 pinch-point labels missing on the operator side.', severity: 'C', category: 'Mechanical', responsible: 'Integrator', owner: 'Shop', due: dateOnly(daysAgo(-10)), status: 'open', testItemId: code('MEC-06'), createdAt: daysAgo(1, 9) }),
    punch({ number: 5, title: 'Positioner cable track rubs guard panel', detail: 'Relocated bracket 20 mm outboard.', severity: 'B', category: 'Mechanical', responsible: 'Integrator', owner: 'Shop', status: 'closed', createdAt: daysAgo(2, 15), closedAt: daysAgo(1, 9), resolution: 'Bracket moved; verified clear through full rotation.' }),
  ]

  // Cycle study: a morning run-at-rate block with two long cycles and two rejects.
  const start = new Date(daysAgo(0, 7)).getTime()
  let t = start
  r.study.cycles = Array.from({ length: 64 }, (_, i) => {
    let seconds = normal(rand, 66.4, 1.6)
    if (i === 17 || i === 41) seconds += 9 + rand() * 3
    t += seconds * 1000
    return { id: uid(), seconds: Math.round(seconds * 100) / 100, at: new Date(t).toISOString(), good: i !== 23 && i !== 52 }
  })
  r.study.downtime = [
    { id: uid(), minutes: 6, reason: 'Wire feed jam, station 2', category: 'Equipment', at: daysAgo(0, 8) },
    { id: uid(), minutes: 2, reason: 'Waiting on fixture parts', category: 'Material', at: daysAgo(0, 8) },
    { id: uid(), minutes: 15, reason: 'Morning break', category: 'Planned', at: daysAgo(0, 9) },
  ]
  r.study.plannedMinutes = 95
  const prf1 = items.find((i) => i.code === 'PRF-01')
  if (prf1?.measure) {
    const mean = r.study.cycles.reduce((a, c) => a + c.seconds, 0) / r.study.cycles.length
    prf1.measure.value = Math.round(mean * 10) / 10
    prf1.status = mean <= r.targets.cycleTime ? 'pass' : 'fail'
  }
  r.log = [
    { at: daysAgo(3), text: 'FAT runoff created' },
    { at: daysAgo(2, 15), text: 'P-005 opened (B): Positioner cable track rubs guard panel' },
    { at: daysAgo(1, 9), text: 'P-005 closed' },
    { at: daysAgo(1, 9), text: 'P-004 opened (C): Pinch-point labels missing on positioner' },
    { at: daysAgo(1, 10), text: 'SAF-04 failed' },
    { at: daysAgo(1, 10), text: 'P-001 opened (A): Light curtain muting window too long at load station' },
    { at: daysAgo(1, 11), text: 'P-003 opened (B): Alarm text missing for ALM_217–222' },
    { at: daysAgo(1, 14), text: 'FUN-03 failed' },
    { at: daysAgo(1, 14), text: 'P-002 opened (A): Station 2 recovery needs manual robot teach' },
  ]
  r.updatedAt = daysAgo(0, 9)
  return r
}

function casePackerFat(): Runoff {
  const rand = mulberry32(21)
  const r = createRunoff({
    kind: 'FAT',
    cell: {
      cellName: 'Case Packer Cell 1',
      cellId: 'CP-01',
      customer: 'Marlow Foods',
      site: 'Fresno, CA',
      integrator: 'Brightline Automation',
      projectNo: 'BA-24088',
      poNo: 'MF-PO-30471',
      serialNo: 'BA24088-01',
      robots: '1 × 4-axis palletizing robot, vacuum EOAT',
      controls: 'CompactLogix 5380 + safety relay, 10 in HMI',
    },
    targets: { cycleTime: 12, partsPerCycle: 2, throughput: 540, availability: 92, fpy: 99, oee: 85, runMinutes: 240 },
    sectionCodes: defaultSectionCodes('FAT').concat('VIS'),
    scheduledDate: dateOnly(daysAgo(44)),
    team: [
      { id: uid(), name: 'Renee Kowalski', company: 'Brightline Automation', role: 'Project manager' },
      { id: uid(), name: 'Dev Patel', company: 'Brightline Automation', role: 'Robot programmer' },
      { id: uid(), name: 'Grace Lindqvist', company: 'Marlow Foods', role: 'Packaging engineer (witness)' },
    ],
  })
  r.example = true
  r.createdAt = daysAgo(47)
  const plan: Record<string, { done: number; fail?: string[]; na?: string[] }> = {}
  for (const s of r.sections) plan[s.code] = { done: 1 }
  plan.HMI = { done: 1, fail: ['HMI-05'] }
  plan.MEC = { done: 1, fail: ['MEC-04'] }
  plan.ROB = { done: 1, na: ['ROB-06'] }
  plan.PRF = { done: 1, na: ['PRF-06'] }
  applyResults(r, plan, { 'ELE-03': 0.03, 'ELE-04': 500, 'ELE-05': 482, 'SAF-05': 180, 'SAF-08': 210, 'ROB-05': 0.06, 'FUN-04': 8, 'PRF-01': 11.4, 'PRF-03': 556, 'PRF-04': 94.2, 'PRF-05': 99.4 }, (i) => daysAgo(45 - Math.floor(i / 25), 8 + (i % 9)), rand)
  const items = allItems(r.sections)
  const code = (c: string) => items.find((i) => i.code === c)?.id
  r.punch = [
    punch({ number: 1, title: 'Recipe copy function overwrites source recipe', detail: 'Copy must create a new recipe slot.', severity: 'B', category: 'Controls', responsible: 'Integrator', owner: 'D. Patel', due: dateOnly(daysAgo(-5)), status: 'verify', testItemId: code('HMI-05'), createdAt: daysAgo(45, 13) }),
    punch({ number: 2, title: 'Vacuum hose rubbing on EOAT bracket', detail: 'Add a protective sleeve and re-route.', severity: 'C', category: 'Mechanical', responsible: 'Integrator', owner: 'Shop', due: dateOnly(daysAgo(-5)), status: 'open', testItemId: code('MEC-04'), createdAt: daysAgo(45, 10) }),
    punch({ number: 3, title: 'Spare vacuum cups missing from spares kit', detail: '', severity: 'C', category: 'Documentation', responsible: 'Vendor', owner: 'Purchasing', status: 'closed', createdAt: daysAgo(44, 15), closedAt: daysAgo(40), resolution: 'Shipped with crate 3.' }),
  ]
  r.study.cycles = Array.from({ length: 120 }, (_, i) => ({
    id: uid(), seconds: Math.round(normal(rand, 11.4, 0.35) * 100) / 100, at: daysAgo(44, 9), good: i !== 77,
  }))
  r.study.downtime = [{ id: uid(), minutes: 1, reason: 'Case magazine empty', category: 'Material', at: daysAgo(44, 9) }]
  r.study.plannedMinutes = undefined
  r.signoff = {
    disposition: 'accepted-exceptions',
    comments: 'Accepted for shipment. P-001 and P-002 to be closed before SAT.',
    signatures: [
      { id: uid(), role: 'Customer', name: 'Grace Lindqvist', title: 'Packaging Engineer', company: 'Marlow Foods', signedAt: daysAgo(44, 16), image: signatureImage(3) },
      { id: uid(), role: 'Integrator', name: 'Renee Kowalski', title: 'Project Manager', company: 'Brightline Automation', signedAt: daysAgo(44, 16), image: signatureImage(11) },
    ],
    lockedAt: daysAgo(44, 16),
  }
  r.log = [
    { at: daysAgo(47), text: 'FAT runoff created' },
    { at: daysAgo(45, 10), text: 'P-002 opened (C): Vacuum hose rubbing on EOAT bracket' },
    { at: daysAgo(45, 13), text: 'P-001 opened (B): Recipe copy function overwrites source recipe' },
    { at: daysAgo(44, 15), text: 'P-003 opened (C): Spare vacuum cups missing from spares kit' },
    { at: daysAgo(44, 16), text: 'Signed by Grace Lindqvist (Customer)' },
    { at: daysAgo(44, 16), text: 'Signed by Renee Kowalski (Integrator)' },
    { at: daysAgo(44, 16), text: 'Runoff signed off and locked' },
    { at: daysAgo(40), text: 'P-003 closed' },
  ]
  r.updatedAt = daysAgo(40)
  return r
}

export function sampleRunoffs(): Runoff[] {
  const weld = weldCellFat()
  const packerFat = casePackerFat()
  const packerSat = startSatFromFat(packerFat, dateOnly(daysAgo(-2)))
  packerSat.example = true
  packerSat.createdAt = daysAgo(2)
  const rand = mulberry32(5)
  applyResults(packerSat, { INS: { done: 1 }, DOC: { done: 0.6 } }, { 'INS-01': 0.3, 'INS-03': 478, 'INS-04': 92 }, (i) => daysAgo(1, 8 + i), rand)
  packerSat.team.push({ id: uid(), name: 'Luis Herrera', company: 'Marlow Foods', role: 'Maintenance supervisor' })
  packerSat.log = [{ at: daysAgo(2), text: 'SAT runoff created' }, { at: daysAgo(2), text: 'Started from FAT; 2 open punch items carried over' }]
  packerSat.updatedAt = daysAgo(1, 15)
  return [weld, packerSat, packerFat]
}

import type { CellInfo, Participant, PunchItem, Runoff, RunoffKind, Targets } from './types'
import { LIBRARY, buildProtocol } from './templates'
import { nowIso, uid } from './id'
import { punchCode } from './format'

export const defaultTargets = (): Targets => ({
  cycleTime: 45,
  partsPerCycle: 1,
  throughput: 80,
  availability: 90,
  fpy: 98,
  oee: 85,
  runMinutes: 240,
})

export const emptyCell = (): CellInfo => ({
  cellName: '',
  cellId: '',
  customer: '',
  site: '',
  integrator: '',
  projectNo: '',
  poNo: '',
  serialNo: '',
  robots: '',
  controls: '',
})

export const defaultSectionCodes = (kind: RunoffKind): string[] =>
  LIBRARY[kind].filter((s) => s.defaultOn).map((s) => s.code)

/** Ideal throughput for a cycle time, rounded down to whole parts per hour. */
export const idealThroughput = (cycleTime: number, partsPerCycle: number): number =>
  cycleTime > 0 ? Math.floor((3600 / cycleTime) * Math.max(partsPerCycle, 1)) : 0

export interface NewRunoffInput {
  kind: RunoffKind
  cell: CellInfo
  targets: Targets
  sectionCodes: string[]
  scheduledDate?: string
  team?: Participant[]
}

export function createRunoff(input: NewRunoffInput): Runoff {
  const at = nowIso()
  return {
    id: uid(),
    kind: input.kind,
    cell: { ...input.cell },
    targets: { ...input.targets },
    sections: buildProtocol(input.kind, input.sectionCodes, input.targets),
    punch: [],
    study: { cycles: [], downtime: [], plannedMinutes: input.targets.runMinutes },
    team: input.team ?? [],
    signoff: { comments: '', signatures: [] },
    log: [{ at, text: `${input.kind} runoff created` }],
    scheduledDate: input.scheduledDate,
    createdAt: at,
    updatedAt: at,
  }
}

/**
 * Starts the SAT for a cell from its FAT: same cell, targets and team,
 * a fresh SAT protocol, and every unclosed FAT punch item carried over.
 */
export function startSatFromFat(fat: Runoff, scheduledDate?: string): Runoff {
  const sat = createRunoff({
    kind: 'SAT',
    cell: fat.cell,
    targets: fat.targets,
    sectionCodes: defaultSectionCodes('SAT'),
    scheduledDate,
    team: fat.team.map((p) => ({ ...p, id: uid() })),
  })
  const carried: PunchItem[] = fat.punch
    .filter((p) => p.status !== 'closed')
    .map((p, i) => ({
      ...p,
      id: uid(),
      number: i + 1,
      testItemId: undefined,
      origin: `FAT ${punchCode(p.number)}`,
      photoIds: [...p.photoIds],
    }))
  sat.punch = carried
  sat.sourceId = fat.id
  sat.log.push({ at: sat.createdAt, text: carried.length ? `Started from FAT; ${carried.length} open punch item${carried.length === 1 ? '' : 's'} carried over` : 'Started from FAT; no open punch items' })
  return sat
}

export const nextPunchNumber = (r: Runoff): number => r.punch.reduce((m, p) => Math.max(m, p.number), 0) + 1

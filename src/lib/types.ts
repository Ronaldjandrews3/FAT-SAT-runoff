export type RunoffKind = 'FAT' | 'SAT'

export type ItemStatus = 'pending' | 'pass' | 'fail' | 'na'

/** Which cycle-study figure a performance item can pull its measured value from. */
export type StudyMetric = 'cycleTime' | 'throughput' | 'availability' | 'fpy' | 'oee'

export interface Measurement {
  unit: string
  min?: number
  max?: number
  value?: number | null
}

export interface TestItem {
  id: string
  code: string
  title: string
  procedure?: string
  acceptance?: string
  measure?: Measurement
  metric?: StudyMetric
  status: ItemStatus
  notes: string
  witness?: string
  executedAt?: string
  photoIds: string[]
  custom?: boolean
}

export interface Section {
  id: string
  code: string
  title: string
  description?: string
  items: TestItem[]
}

export type Severity = 'A' | 'B' | 'C'
export type PunchStatus = 'open' | 'in-progress' | 'verify' | 'closed'
export type PunchCategory = 'Mechanical' | 'Electrical' | 'Controls' | 'Safety' | 'Robot' | 'Documentation' | 'Performance' | 'Other'
export type Responsible = 'Integrator' | 'Customer' | 'Vendor'

export interface PunchItem {
  id: string
  number: number
  title: string
  detail: string
  severity: Severity
  category: PunchCategory
  responsible: Responsible
  owner: string
  due?: string
  status: PunchStatus
  testItemId?: string
  createdAt: string
  closedAt?: string
  resolution?: string
  photoIds: string[]
  /** Set when the item was carried over from an earlier runoff, e.g. "FAT P-004". */
  origin?: string
}

export interface CycleRecord {
  id: string
  seconds: number
  at: string
  good: boolean
}

export type DowntimeCategory = 'Equipment' | 'Material' | 'Operator' | 'Upstream / downstream' | 'Planned'

export interface DowntimeEvent {
  id: string
  minutes: number
  reason: string
  category: DowntimeCategory
  at: string
}

export interface CycleStudy {
  cycles: CycleRecord[]
  downtime: DowntimeEvent[]
  /** Length of the run-at-rate window in minutes. Falls back to logged cycle + downtime time when empty. */
  plannedMinutes?: number
}

export interface Targets {
  cycleTime: number
  partsPerCycle: number
  throughput: number
  availability: number
  fpy: number
  oee: number
  runMinutes: number
}

export interface CellInfo {
  cellName: string
  cellId: string
  customer: string
  site: string
  integrator: string
  projectNo: string
  poNo: string
  serialNo: string
  robots: string
  controls: string
}

export interface Participant {
  id: string
  name: string
  company: string
  role: string
}

export type Disposition = 'accepted' | 'accepted-exceptions' | 'rejected'
export type SignerRole = 'Customer' | 'Integrator'

export interface Signature {
  id: string
  role: SignerRole
  name: string
  title: string
  company: string
  signedAt: string
  image: string
}

export interface Signoff {
  disposition?: Disposition
  comments: string
  signatures: Signature[]
  lockedAt?: string
}

export interface LogEntry {
  at: string
  text: string
}

export interface Runoff {
  id: string
  kind: RunoffKind
  cell: CellInfo
  targets: Targets
  sections: Section[]
  punch: PunchItem[]
  study: CycleStudy
  team: Participant[]
  signoff: Signoff
  log: LogEntry[]
  scheduledDate?: string
  createdAt: string
  updatedAt: string
  /** The FAT this SAT was started from. */
  sourceId?: string
  /** Seeded example data, shown with an "Example" tag so it is never mistaken for a real record. */
  example?: boolean
}

export type RunoffPhase = 'not-started' | 'in-progress' | 'ready' | Disposition

import type { RunoffKind, Section, StudyMetric, Targets, TestItem } from './types'
import { uid } from './id'
import { withinLimits } from './stats'

interface ItemBlueprint {
  title: string
  procedure?: string
  acceptance?: string
  unit?: string
  min?: number | ((t: Targets) => number)
  max?: number | ((t: Targets) => number)
  metric?: StudyMetric
}

export interface SectionBlueprint {
  code: string
  title: string
  description: string
  /** Included when a new runoff is created unless the engineer switches it off. */
  defaultOn: boolean
  items: ItemBlueprint[]
}

const documentationFat: SectionBlueprint = {
  code: 'DOC',
  title: 'Documentation review',
  description: 'Drawings, manuals, risk assessment and program backups as they stand at FAT.',
  defaultOn: true,
  items: [
    { title: 'Electrical schematics match the as-built panel', procedure: 'Spot-check 10 devices and 10 wire numbers against the drawing set.', acceptance: 'No discrepancies; drawing revision recorded in notes.' },
    { title: 'Mechanical layout and assembly drawings are current', acceptance: 'Layout matches the cell footprint, including utility drops and anchor points.' },
    { title: 'Pneumatic schematic provided', acceptance: 'Valve and actuator tags match the schematic.' },
    { title: 'Bill of materials and recommended spare parts list', acceptance: 'Spares list includes part numbers, quantities and lead times.' },
    { title: 'Risk assessment completed and reviewed', procedure: 'Walk the cell with the risk assessment (ISO 12100) in hand.', acceptance: 'Every hazard has a mitigation and a required performance level.' },
    { title: 'Operation and maintenance manuals (draft)', acceptance: 'Draft covers start-up, shutdown, fault recovery and PM schedule.' },
    { title: 'PLC, HMI, robot and safety program backups', acceptance: 'Backups provided with version number, date and checksum.' },
    { title: 'Component certifications and declarations', acceptance: 'UL / CE documentation available for purchased components.' },
  ],
}

const mechanical: SectionBlueprint = {
  code: 'MEC',
  title: 'Mechanical inspection',
  description: 'Build quality, guarding, pneumatics and labeling.',
  defaultOn: true,
  items: [
    { title: 'Frame, welds and fasteners', acceptance: 'Fasteners torque-marked, no sharp edges or burrs, welds free of defects.' },
    { title: 'Guarding and fencing', procedure: 'Check opening sizes and distance to hazard per ISO 13857.', acceptance: 'No reach-through or reach-over to a hazard.' },
    { title: 'Pneumatic supply', acceptance: 'FRL, lockable dump valve and soft-start installed; tubing labeled and routed clear of motion.' },
    { title: 'Cable and hose management', acceptance: 'Cable tracks sized with spare capacity, strain relief at every termination, no pinch points.' },
    { title: 'End-of-arm tooling and fixtures', acceptance: 'Fit and finish acceptable; change parts labeled by part number.' },
    { title: 'Labels and signage', acceptance: 'Nameplate, ANSI Z535 warning labels, rotation arrows and lubrication points in place.' },
    { title: 'Maintenance access', acceptance: 'Wear components reachable without removing guarding; lift points identified.' },
  ],
}

const electrical: SectionBlueprint = {
  code: 'ELE',
  title: 'Electrical and controls hardware',
  description: 'Panel build, wiring, grounding and network.',
  defaultOn: true,
  items: [
    { title: 'Panel built to NFPA 79 / UL 508A', acceptance: 'SCCR label present; listing mark applied if required.' },
    { title: 'Wire and device labeling', acceptance: 'Labels match schematics at both ends.' },
    { title: 'Protective earth continuity', procedure: 'Measure from PE bar to each exposed conductive part.', acceptance: 'Worst-case reading recorded.', unit: 'Ω', max: 0.1 },
    { title: 'Insulation resistance at 500 VDC', procedure: 'Isolate electronics before testing power circuits.', acceptance: 'Lowest reading recorded.', unit: 'MΩ', min: 1 },
    { title: 'Supply voltage and phase rotation', unit: 'VAC', min: 456, max: 504, acceptance: 'Within ±5% of 480 V nominal; rotation correct.' },
    { title: 'Main disconnect', acceptance: 'Lockable in OFF; interlocked with panel door.' },
    { title: 'Enclosure cooling', acceptance: 'Fans or A/C sized for heat load; filters accessible.' },
    { title: 'Network and IP addressing', acceptance: 'IP table documented; managed switch configured; spare ports available.' },
  ],
}

const safetyFat: SectionBlueprint = {
  code: 'SAF',
  title: 'Safety systems',
  description: 'Every safety function tested, not sampled.',
  defaultOn: true,
  items: [
    { title: 'Every E-stop stops all hazardous motion', procedure: 'Press each E-stop during automatic cycle.', acceptance: 'Stop category matches the design (Cat 0 / Cat 1) for every device.' },
    { title: 'Reset requires deliberate action', acceptance: 'No automatic restart after reset; reset is outside the hazard zone with full view of it.' },
    { title: 'Guard door interlocks', acceptance: 'Opening any door stops hazardous motion; locking doors stay locked until motion has stopped.' },
    { title: 'Light curtains and area scanners', procedure: 'Use the test piece across the full field.', acceptance: 'Detection everywhere in the field; muting works only as designed.' },
    { title: 'Stopping time for safety distance', procedure: 'Measure stopping time with a stop-time meter; calculate distance per ISO 13855.', acceptance: 'Measured stopping time is within the value used in the safety distance calculation.', unit: 'ms', max: 250 },
    { title: 'Robot safety configuration', acceptance: 'Zones, joint limits and speed limits verified; checksum recorded.' },
    { title: 'Safety PLC program validated', acceptance: 'Signature / CRC recorded and matches the validated version.' },
    { title: 'Reduced speed in teach mode', unit: 'mm/s', max: 250, acceptance: 'TCP speed at or below 250 mm/s (ISO 10218).' },
    { title: 'Energy isolation and LOTO', acceptance: 'LOTO points labeled; pneumatic dump verified; no residual stored energy at the hazard.' },
    { title: 'Required performance levels achieved', acceptance: 'Every safety function meets the PLr in the risk assessment (ISO 13849-1).' },
  ],
}

const hmi: SectionBlueprint = {
  code: 'HMI',
  title: 'Controls and HMI',
  description: 'Screens, alarms, access levels and manual functions.',
  defaultOn: true,
  items: [
    { title: 'All screens per functional specification', acceptance: 'Navigation complete; no placeholder screens.' },
    { title: 'Alarms trigger with clear text', procedure: 'Force each alarm condition.', acceptance: 'Each alarm shows cause and recovery instruction.' },
    { title: 'User access levels enforced', acceptance: 'Operator, maintenance and engineer levels restrict functions as specified.' },
    { title: 'Manual mode controls', acceptance: 'Every actuator can be moved individually with interlocks active.' },
    { title: 'Recipe and part-type management', acceptance: 'Create, edit, copy and select recipes; changes logged.' },
    { title: 'Production counters and cycle time display', acceptance: 'Counters match manual count over 20 cycles.' },
  ],
}

const robot: SectionBlueprint = {
  code: 'ROB',
  title: 'Robot and motion',
  description: 'Frames, payloads, paths and recovery.',
  defaultOn: true,
  items: [
    { title: 'Tool and user frames verified', acceptance: 'TCP touch-up within tolerance at four orientations.' },
    { title: 'Payload settings', acceptance: 'Payload data matches EOAT plus heaviest part mass and center of gravity.' },
    { title: 'Home and recovery paths', acceptance: 'Robot returns home safely from any point in the cycle.' },
    { title: 'Reach and clearances with worst-case part', acceptance: 'No interference with fixtures, guarding or cables.' },
    { title: 'Position repeatability', procedure: 'Indicate a reference point over 10 approaches.', unit: 'mm', max: 0.1 },
    { title: 'Collision detection configured', acceptance: 'Sensitivity tuned; tested with a soft obstacle.' },
  ],
}

const vision: SectionBlueprint = {
  code: 'VIS',
  title: 'Vision and sensing',
  description: 'Inspection, verification and part presence.',
  defaultOn: false,
  items: [
    { title: 'Known-good parts pass', procedure: 'Run 30 known-good parts.', acceptance: 'No false rejects.' },
    { title: 'Challenge parts rejected', procedure: 'Run the customer-supplied defect set.', acceptance: 'Every defect part rejected.' },
    { title: 'Robust to ambient light', acceptance: 'Results unchanged with plant lights on, off and with a work light added.' },
    { title: 'Image archiving and calibration', acceptance: 'Images stored per spec; calibration procedure documented.' },
  ],
}

const functionalFat: SectionBlueprint = {
  code: 'FUN',
  title: 'Functional sequence',
  description: 'Automatic cycle, fault recovery and edge cases.',
  defaultOn: true,
  items: [
    { title: 'Automatic cycle start to finish', acceptance: 'Runs without intervention for 20 consecutive cycles.' },
    { title: 'Cycle start, stop and end-of-cycle stop', acceptance: 'Each behaves per the functional specification.' },
    { title: 'Fault recovery at every station', procedure: 'Interrupt each station mid-cycle (E-stop, door, part fault).', acceptance: 'Recovers without part loss, damage or manual teach.' },
    { title: 'Part-type changeover', unit: 'min', max: 15, acceptance: 'Changeover completed by a trained operator within target.' },
    { title: 'Reject handling', acceptance: 'Rejects are segregated and cannot re-enter good flow.' },
    { title: 'Starved and blocked conditions', acceptance: 'Cell pauses cleanly and resumes when infeed or outfeed recovers.' },
    { title: 'Power and air loss recovery', acceptance: 'Cell goes to a safe state and requires a deliberate restart.' },
    { title: 'Part traceability', acceptance: 'Serial number and process data recorded for every part.' },
  ],
}

function performance(kind: RunoffKind): SectionBlueprint {
  return {
    code: 'PRF',
    title: kind === 'FAT' ? 'Performance run-at-rate' : 'Production performance',
    description: kind === 'FAT'
      ? 'Cycle time, throughput and yield at the integrator, measured in the cycle study.'
      : 'Cycle time, throughput and OEE with production parts and operators.',
    defaultOn: true,
    items: [
      { title: kind === 'FAT' ? 'Average cycle time' : 'Average cycle time at production', unit: 's', max: (t) => t.cycleTime, metric: 'cycleTime', acceptance: 'Mean cycle time from the cycle study is at or below target.' },
      { title: 'Run-at-rate duration completed', procedure: 'Run continuously for the agreed window. Log downtime in the cycle study.', acceptance: 'Full window completed without unplanned intervention.' },
      { title: 'Throughput', unit: 'PPH', min: (t) => t.throughput, metric: 'throughput', acceptance: 'Good parts per hour at or above target.' },
      { title: 'Availability during run', unit: '%', min: (t) => t.availability, metric: 'availability' },
      { title: 'First-pass yield', unit: '%', min: (t) => t.fpy, metric: 'fpy' },
      ...(kind === 'SAT'
        ? [{ title: 'Overall equipment effectiveness', unit: '%', min: (t: Targets) => t.oee, metric: 'oee' as const }]
        : [{ title: 'Process capability on critical characteristics', unit: 'Cpk', min: 1.33, acceptance: 'Cpk at or above 1.33 on each critical dimension.' }]),
    ],
  }
}

const shipReadiness: SectionBlueprint = {
  code: 'SHP',
  title: 'Ship readiness',
  description: 'Conditions for releasing the cell from the integrator floor.',
  defaultOn: true,
  items: [
    { title: 'Open punch items reviewed with customer', acceptance: 'All A items closed or have an agreed plan before shipment.' },
    { title: 'Split points match-marked', acceptance: 'Cables, hoses and frames labeled for reassembly on site.' },
    { title: 'Spare parts kit packed and inventoried' },
    { title: 'Final program backups archived', acceptance: 'Backups taken after the last FAT change.' },
    { title: 'Rigging and crating plan confirmed', acceptance: 'Lift points, weights and crate list agreed.' },
  ],
}

const installation: SectionBlueprint = {
  code: 'INS',
  title: 'Installation and utilities',
  description: 'The cell as installed on the customer floor.',
  defaultOn: true,
  items: [
    { title: 'Placed per layout, anchored and leveled', unit: 'mm/m', max: 0.5, acceptance: 'Level within tolerance across the base.' },
    { title: 'Shipping damage inspection', acceptance: 'No damage; all split points reconnected.' },
    { title: 'Incoming power on site', unit: 'VAC', min: 456, max: 504, acceptance: 'Voltage, phase rotation and grounding verified at the disconnect.' },
    { title: 'Compressed air supply', unit: 'psi', min: 80, acceptance: 'Pressure and dryness meet the pneumatic specification.' },
    { title: 'Network drops connected', acceptance: 'Plant IP scheme applied; devices reachable.' },
    { title: 'Interfaces with adjacent equipment', acceptance: 'Conveyors, guarding and transfers physically connected and aligned.' },
  ],
}

const documentationSat: SectionBlueprint = {
  code: 'DOC',
  title: 'As-built documentation',
  description: 'The handover package.',
  defaultOn: true,
  items: [
    { title: 'As-built drawings delivered', acceptance: 'Redlines from FAT and installation incorporated.' },
    { title: 'Final O&M manuals and spare parts list' },
    { title: 'Final program backups handed over', acceptance: 'Version and checksum recorded for every controller.' },
    { title: 'Risk assessment updated for the installed site', acceptance: 'Site-specific hazards (traffic, adjacent equipment) included.' },
    { title: 'FAT punch items resolved or carried', acceptance: 'Every carried item has an owner and due date.' },
  ],
}

const safetySat: SectionBlueprint = {
  code: 'SAF',
  title: 'Safety re-validation',
  description: 'Transport and site conditions can change safety behavior. Re-test everything.',
  defaultOn: true,
  items: [
    { title: 'Every E-stop verified after installation', acceptance: 'All devices, including any plant-wired zone stops.' },
    { title: 'Perimeter guarding complete at site interfaces', acceptance: 'Gaps to adjacent equipment meet ISO 13857.' },
    { title: 'Interlocks and presence-sensing devices re-verified' },
    { title: 'Stopping time re-measured', unit: 'ms', max: 250, acceptance: 'Within the value used in the safety distance calculation.' },
    { title: 'Safety checksums match FAT record', acceptance: 'Robot and safety PLC signatures unchanged, or changes revalidated.' },
    { title: 'LOTO procedure verified with customer EHS', acceptance: 'Procedures posted at each isolation point.' },
  ],
}

const integration: SectionBlueprint = {
  code: 'INT',
  title: 'Plant integration',
  description: 'Handshakes and data with the customer’s systems.',
  defaultOn: true,
  items: [
    { title: 'Upstream and downstream handshakes', acceptance: 'Every I/O or fieldbus signal verified both directions.' },
    { title: 'MES / SCADA data exchange', acceptance: 'Part data, counts and machine state reach the plant system.' },
    { title: 'Plant safety interlocks', acceptance: 'Zone E-stops and fire interlocks act on the cell.' },
    { title: 'Remote access per customer IT policy', acceptance: 'VPN or remote gateway approved and tested.' },
    { title: 'Time sync and data logging', acceptance: 'Controllers synced to plant NTP; historian logging verified.' },
  ],
}

const hmiSat: SectionBlueprint = {
  ...hmi,
  description: 'Spot-check after installation with plant users and plant network.',
  items: hmi.items.slice(0, 4),
}

const functionalSat: SectionBlueprint = {
  code: 'FUN',
  title: 'Functional with production parts',
  description: 'Real parts, real supply, real operators.',
  defaultOn: true,
  items: [
    { title: 'Automatic cycle with production supply', acceptance: 'Cell runs fed by the actual upstream process.' },
    { title: 'All part variants run', acceptance: 'Each variant runs 10 consecutive good cycles.' },
    { title: 'Fault recovery by plant operators', acceptance: 'Operators recover common faults using the HMI instructions only.' },
    { title: 'Reject handling', acceptance: 'Rejects segregated and counted correctly.' },
    { title: 'Shift start-up and shutdown', acceptance: 'Procedures performed by plant staff without integrator help.' },
  ],
}

const training: SectionBlueprint = {
  code: 'TRN',
  title: 'Training and handover',
  description: 'The customer can run and maintain the cell without the integrator.',
  defaultOn: true,
  items: [
    { title: 'Operator training delivered', acceptance: 'Attendance sheet signed for every shift.' },
    { title: 'Maintenance training delivered', acceptance: 'Covers PM schedule, wear part replacement and troubleshooting.' },
    { title: 'Engineering and programming training delivered' },
    { title: 'Spare parts received and stocked' },
    { title: 'Warranty start and support contacts agreed', acceptance: 'Warranty start date recorded in notes.' },
  ],
}

export const LIBRARY: Record<RunoffKind, SectionBlueprint[]> = {
  FAT: [documentationFat, mechanical, electrical, safetyFat, hmi, robot, vision, functionalFat, performance('FAT'), shipReadiness],
  SAT: [installation, documentationSat, safetySat, integration, hmiSat, functionalSat, performance('SAT'), training],
}

function limit(v: ItemBlueprint['min'], t: Targets): number | undefined {
  return typeof v === 'function' ? v(t) : v
}

export function buildItem(code: string, b: ItemBlueprint, targets: Targets): TestItem {
  const min = limit(b.min, targets)
  const max = limit(b.max, targets)
  return {
    id: uid(),
    code,
    title: b.title,
    procedure: b.procedure,
    acceptance: b.acceptance,
    measure: b.unit ? { unit: b.unit, min, max, value: null } : undefined,
    metric: b.metric,
    status: 'pending',
    notes: '',
    photoIds: [],
  }
}

export function buildSection(b: SectionBlueprint, targets: Targets): Section {
  return {
    id: uid(),
    code: b.code,
    title: b.title,
    description: b.description,
    items: b.items.map((item, i) => buildItem(`${b.code}-${String(i + 1).padStart(2, '0')}`, item, targets)),
  }
}

export function buildProtocol(kind: RunoffKind, sectionCodes: string[], targets: Targets): Section[] {
  return LIBRARY[kind].filter((b) => sectionCodes.includes(b.code)).map((b) => buildSection(b, targets))
}

/**
 * Keeps performance limits in step with the targets. When a limit actually changes, a result that
 * followed the old limit is re-checked against the new one; a result someone set by hand stays as it is.
 * Returns the codes of items whose result changed, for the activity log.
 */
export function applyTargetsToSections(sections: Section[], targets: Targets): string[] {
  const changed: string[] = []
  const limits: Record<StudyMetric, { min?: number; max?: number }> = {
    cycleTime: { max: targets.cycleTime },
    throughput: { min: targets.throughput },
    availability: { min: targets.availability },
    fpy: { min: targets.fpy },
    oee: { min: targets.oee },
  }
  for (const s of sections) {
    for (const item of s.items) {
      if (!item.metric || !item.measure) continue
      const { min: oldMin, max: oldMax } = item.measure
      Object.assign(item.measure, limits[item.metric])
      const { min, max, value } = item.measure
      if (min === oldMin && max === oldMax) continue
      if (value === null || value === undefined) continue
      const followedOld = item.status === (withinLimits(value, oldMin, oldMax) ? 'pass' : 'fail')
      if (!followedOld) continue
      const next = withinLimits(value, min, max) ? 'pass' : 'fail'
      if (next !== item.status) {
        item.status = next
        changed.push(item.code)
      }
    }
  }
  return changed
}

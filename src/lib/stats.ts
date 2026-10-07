import type { CycleRecord, CycleStudy, Targets } from './types'

export interface CycleStats {
  n: number
  good: number
  rejects: number
  mean: number
  median: number
  min: number
  max: number
  stdev: number
  p95: number
  overTarget: number
}

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 1) return sorted[0]
  const pos = (sorted.length - 1) * q
  const lo = Math.floor(pos)
  const hi = Math.ceil(pos)
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo)
}

export function cycleStats(cycles: CycleRecord[], target?: number): CycleStats | null {
  if (cycles.length === 0) return null
  const values = cycles.map((c) => c.seconds)
  const sorted = [...values].sort((a, b) => a - b)
  const n = values.length
  const mean = values.reduce((a, b) => a + b, 0) / n
  const variance = n > 1 ? values.reduce((a, v) => a + (v - mean) ** 2, 0) / (n - 1) : 0
  const good = cycles.filter((c) => c.good).length
  return {
    n,
    good,
    rejects: n - good,
    mean,
    median: quantile(sorted, 0.5),
    min: sorted[0],
    max: sorted[n - 1],
    stdev: Math.sqrt(variance),
    p95: quantile(sorted, 0.95),
    overTarget: target ? values.filter((v) => v > target).length : 0,
  }
}

export interface StudyResult {
  stats: CycleStats | null
  /** Good parts per hour of planned production time. */
  throughput: number | null
  availability: number | null
  performance: number | null
  fpy: number | null
  oee: number | null
  windowMinutes: number
  plannedProductionMinutes: number
  unplannedDowntime: number
  plannedDowntime: number
}

/**
 * OEE = Availability × Performance × Quality, using the standard definitions:
 * planned production time excludes planned stops, operating time excludes unplanned stops,
 * performance compares ideal (target) cycle time against operating time.
 */
export function studyResult(study: CycleStudy, targets: Targets): StudyResult {
  const stats = cycleStats(study.cycles, targets.cycleTime)
  const plannedDowntime = study.downtime.filter((d) => d.category === 'Planned').reduce((a, d) => a + d.minutes, 0)
  const unplannedDowntime = study.downtime.filter((d) => d.category !== 'Planned').reduce((a, d) => a + d.minutes, 0)
  const cycleMinutes = study.cycles.reduce((a, c) => a + c.seconds, 0) / 60
  const windowMinutes = study.plannedMinutes && study.plannedMinutes > 0
    ? study.plannedMinutes
    : cycleMinutes + plannedDowntime + unplannedDowntime
  const ppt = Math.max(windowMinutes - plannedDowntime, 0)
  const operating = Math.max(ppt - unplannedDowntime, 0)

  if (!stats || ppt <= 0) {
    return { stats, throughput: null, availability: null, performance: null, fpy: null, oee: null, windowMinutes, plannedProductionMinutes: ppt, unplannedDowntime, plannedDowntime }
  }

  const availability = (operating / ppt) * 100
  const performance = operating > 0 ? Math.min((targets.cycleTime * stats.n) / (operating * 60), 1) * 100 : 0
  const fpy = (stats.good / stats.n) * 100
  const oee = (availability / 100) * (performance / 100) * (fpy / 100) * 100
  const throughput = (stats.good * Math.max(targets.partsPerCycle, 1)) / (ppt / 60)

  return { stats, throughput, availability, performance, fpy, oee, windowMinutes, plannedProductionMinutes: ppt, unplannedDowntime, plannedDowntime }
}

export function metricValue(result: StudyResult, metric: 'cycleTime' | 'throughput' | 'availability' | 'fpy' | 'oee'): number | null {
  switch (metric) {
    case 'cycleTime': return result.stats?.mean ?? null
    case 'throughput': return result.throughput
    case 'availability': return result.availability
    case 'fpy': return result.fpy
    case 'oee': return result.oee
  }
}

/** Parses cycle times pasted from a PLC log or spreadsheet column. Accepts seconds or m:ss. */
export function parseCycleList(text: string): number[] {
  return text
    .split(/[\s,;]+/)
    .map((tok) => tok.trim())
    .filter(Boolean)
    .map((tok) => {
      const mmss = /^(\d+):(\d{1,2}(?:\.\d+)?)$/.exec(tok)
      if (mmss) return Number(mmss[1]) * 60 + Number(mmss[2])
      return Number(tok)
    })
    .filter((v) => Number.isFinite(v) && v > 0 && v < 36000)
}

export function withinLimits(value: number, min?: number, max?: number): boolean {
  if (min !== undefined && value < min) return false
  if (max !== undefined && value > max) return false
  return true
}

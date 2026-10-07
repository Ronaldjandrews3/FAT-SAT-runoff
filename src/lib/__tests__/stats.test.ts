import { describe, expect, it } from 'vitest'
import { cycleStats, parseCycleList, studyResult, withinLimits } from '../stats'
import { defaultTargets } from '../factory'
import type { CycleRecord } from '../types'

const cycles = (values: number[], rejects: number[] = []): CycleRecord[] =>
  values.map((seconds, i) => ({ id: String(i), seconds, at: '', good: !rejects.includes(i) }))

describe('cycleStats', () => {
  it('returns null with no cycles', () => {
    expect(cycleStats([])).toBeNull()
  })

  it('computes mean, sample std dev, median and over-target count', () => {
    const s = cycleStats(cycles([40, 42, 44, 46, 48], [4]), 45)!
    expect(s.n).toBe(5)
    expect(s.mean).toBe(44)
    expect(s.median).toBe(44)
    expect(s.stdev).toBeCloseTo(3.1623, 4)
    expect(s.min).toBe(40)
    expect(s.max).toBe(48)
    expect(s.overTarget).toBe(2)
    expect(s.rejects).toBe(1)
  })
})

describe('studyResult', () => {
  it('computes availability, performance, quality and OEE from a run window', () => {
    // 100 cycles of 60 s = 100 min running. 120 min window, 10 min planned break, 10 min jam.
    const targets = { ...defaultTargets(), cycleTime: 60, partsPerCycle: 1 }
    const result = studyResult(
      {
        cycles: cycles(Array(100).fill(60), [0, 1]),
        downtime: [
          { id: 'a', minutes: 10, reason: 'Break', category: 'Planned', at: '' },
          { id: 'b', minutes: 10, reason: 'Jam', category: 'Equipment', at: '' },
        ],
        plannedMinutes: 120,
      },
      targets,
    )
    expect(result.plannedProductionMinutes).toBe(110)
    expect(result.availability).toBeCloseTo((100 / 110) * 100, 6)
    expect(result.performance).toBeCloseTo(100, 6)
    expect(result.fpy).toBe(98)
    expect(result.oee).toBeCloseTo((100 / 110) * 0.98 * 100, 6)
    expect(result.throughput).toBeCloseTo(98 / (110 / 60), 6)
  })

  it('falls back to logged time when no window is set', () => {
    const targets = { ...defaultTargets(), cycleTime: 30, partsPerCycle: 2 }
    const result = studyResult({ cycles: cycles(Array(120).fill(30)), downtime: [] }, targets)
    expect(result.windowMinutes).toBe(60)
    expect(result.availability).toBe(100)
    expect(result.throughput).toBeCloseTo(240, 6)
  })

  it('caps performance at 100% when cycles beat the target', () => {
    const targets = { ...defaultTargets(), cycleTime: 60 }
    const result = studyResult({ cycles: cycles(Array(10).fill(30)), downtime: [] }, targets)
    expect(result.performance).toBe(100)
  })
})

describe('parseCycleList', () => {
  it('accepts seconds, m:ss and mixed separators, dropping junk', () => {
    expect(parseCycleList('41.8\n42.1, 0:43.5; abc -3 1:02')).toEqual([41.8, 42.1, 43.5, 62])
  })
})

describe('withinLimits', () => {
  it('handles one-sided and two-sided limits inclusively', () => {
    expect(withinLimits(0.1, undefined, 0.1)).toBe(true)
    expect(withinLimits(0.11, undefined, 0.1)).toBe(false)
    expect(withinLimits(1, 1)).toBe(true)
    expect(withinLimits(455, 456, 504)).toBe(false)
  })
})

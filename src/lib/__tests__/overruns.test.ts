import { describe, expect, it } from 'vitest'
import { cycleOverruns } from '../overruns'
import { sampleRunoffs } from '../sample'
import { cycleStats } from '../stats'

const records = (...values: number[]) =>
  values.map((seconds, i) => ({ id: String(i), seconds, at: '', good: true }))

describe('cycle overrun review', () => {
  it('distinguishes missing or invalid input from a run with no overruns', () => {
    expect(cycleOverruns([], 10)).toBeNull()
    for (const target of [0, -1, NaN, Infinity]) expect(cycleOverruns(records(12), target)).toBeNull()
    for (const seconds of [NaN, 0, -1, Infinity]) expect(cycleOverruns(records(12, seconds), 10)).toBeNull()
    expect(cycleOverruns(records(Number.MAX_VALUE, Number.MAX_VALUE), 10)).toBeNull()
    expect(cycleOverruns(records(9, 10), 10)).toMatchObject({ total: 0, ranked: [] })
  })

  it('sums only positive deviations, including rejects, even when the mean meets target', () => {
    const input = records(2, 12, 10, 14)
    input[3].good = false
    const result = cycleOverruns(input, 10)!
    expect(cycleStats(input)?.mean).toBeLessThan(10)
    expect(result.total).toBe(6)
    expect(result.ranked.map((row) => row.excess)).toEqual([4, 2])
    expect(result.ranked[0].cycle.good).toBe(false)
    expect(result.ranked[0].index).toBe(3)
    expect(input.map((row) => row.seconds)).toEqual([2, 12, 10, 14])
  })

  it('retains log order for ties and does not round before comparing to a fractional target', () => {
    const data = records(12.01, 12.02, 12.01, 12)
    const result = cycleOverruns(data, 12.009)!
    expect(result.ranked.map((row) => row.index)).toEqual([1, 0, 2])
    expect(result.total).toBeCloseTo(0.013, 8)
    expect(cycleOverruns(data, 12.01)?.ranked).toHaveLength(1)
  })

  it('matches the seeded weld cell log and preserves its two peak cycle numbers', () => {
    const weld = sampleRunoffs().find((r) => r.cell.cellId === 'WC-03')!
    const { ranked, total } = cycleOverruns(weld.study.cycles, weld.targets.cycleTime)!
    expect(ranked).toHaveLength(9)
    expect(total).toBeCloseTo(28.03, 6)
    expect(ranked.slice(0, 2).map((row) => row.index + 1)).toEqual([18, 42])
    expect((ranked[0].excess + ranked[1].excess) / total * 100).toBeCloseTo(65.1, 1)
  })
})

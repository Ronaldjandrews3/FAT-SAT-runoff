import { describe, expect, it } from 'vitest'
import { sampleRunoffs } from '../sample'
import { allItems, isLocked, punchCounts } from '../readiness'
import { studyResult } from '../stats'
import { useStore } from '../../store/store'

describe('preloaded sample automation cell runoffs', () => {
  it('loads three realistic FAT/SAT demo cells with NFPA 79, UL 508A, ISO 13849, A/B/C punches, and cycle-study OEE', () => {
    const runoffs = sampleRunoffs()
    expect(runoffs).toHaveLength(3)
    expect(runoffs.every((r) => r.example)).toBe(true)

    const weldFat = runoffs.find((r) => r.cell.cellId === 'WC-03' && r.kind === 'FAT')!
    expect(weldFat).toBeDefined()
    expect(isLocked(weldFat)).toBe(false)

    const weldItems = allItems(weldFat.sections)
    expect(weldItems.some((item) => /NFPA 79|UL 508A/i.test(item.title))).toBe(true)
    expect(weldItems.some((item) => /ISO 13849/i.test(item.acceptance ?? ''))).toBe(true)

    const punches = punchCounts(weldFat.punch)
    expect(punches.A).toBeGreaterThanOrEqual(2)
    expect(punches.B).toBeGreaterThanOrEqual(1)
    expect(punches.C).toBeGreaterThanOrEqual(1)

    const study = studyResult(weldFat.study, weldFat.targets)
    expect(study.stats?.n).toBe(64)
    expect(study.oee).not.toBeNull()
    expect(study.stats?.mean).not.toBeNull()

    const packerFat = runoffs.find((r) => r.cell.cellId === 'CP-01' && r.kind === 'FAT')!
    const packerSat = runoffs.find((r) => r.cell.cellId === 'CP-01' && r.kind === 'SAT')!
    expect(isLocked(packerFat)).toBe(true)
    expect(packerFat.signoff.signatures).toHaveLength(2)
    expect(packerSat.sourceId).toBe(packerFat.id)
    expect(packerSat.punch.some((item) => Boolean(item.origin))).toBe(true)
  })

  it('supports removing and restoring example runoffs without affecting user data', () => {
    const examples = sampleRunoffs()
    useStore.setState({ runoffs: examples })
    useStore.getState().removeExamples()
    expect(useStore.getState().runoffs).toHaveLength(0)

    useStore.getState().restoreExamples(sampleRunoffs())
    expect(useStore.getState().runoffs).toHaveLength(3)
  })
})

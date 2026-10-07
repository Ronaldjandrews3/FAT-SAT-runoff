import { describe, expect, it } from 'vitest'
import { toCsv, punchCsv } from '../csv'
import { parseRunoffFile, prepareImport, photoIdsOf } from '../transfer'
import { sampleRunoffs } from '../sample'

describe('csv', () => {
  it('quotes commas, quotes and newlines', () => {
    expect(toCsv([['a', 'b,c', 'say "hi"', 'two\nlines', null, 3]])).toBe('a,"b,c","say ""hi""","two\nlines",,3')
  })

  it('exports a punch list with test item codes', () => {
    const weld = sampleRunoffs()[0]
    const lines = punchCsv(weld).split('\r\n')
    expect(lines[0]).toMatch(/^ID,Severity,Status,Title/)
    expect(lines).toHaveLength(weld.punch.length + 1)
    expect(lines.some((l) => l.startsWith('P-001,A,in-progress') && l.includes('SAF-04'))).toBe(true)
  })
})

describe('runoff files', () => {
  it('round-trips and gives a duplicate a new id', () => {
    const r = sampleRunoffs()[0]
    const text = JSON.stringify({ format: 'cell-runoff', version: 1, exportedAt: '', runoff: r, photos: {} })
    const file = parseRunoffFile(text)
    expect(file.runoff.id).toBe(r.id)

    const fresh = prepareImport(file, new Set())
    expect(fresh.id).toBe(r.id)
    expect(fresh.example).toBe(false)

    const copy = prepareImport(file, new Set([r.id]))
    expect(copy.id).not.toBe(r.id)
    expect(copy.cell.cellName).toContain('imported copy')
  })

  it('rejects files that are not runoff exports', () => {
    expect(() => parseRunoffFile('not json')).toThrow(/not valid JSON/)
    expect(() => parseRunoffFile('{"format":"other"}')).toThrow(/not a Cell Runoff export/)
  })

  it('collects photo ids from items and punch items', () => {
    const r = sampleRunoffs()[0]
    r.sections[0].items[0].photoIds.push('p1')
    r.punch[0].photoIds.push('p2')
    expect(photoIdsOf(r)).toEqual(['p1', 'p2'])
  })
})

describe('sample data', () => {
  it('is internally consistent', () => {
    const [weld, packerSat, packerFat] = sampleRunoffs()
    expect(weld.kind).toBe('FAT')
    expect(packerSat.sourceId).toBe(packerFat.id)
    expect(packerSat.punch).toHaveLength(2)
    expect(packerFat.signoff.lockedAt).toBeTruthy()
    for (const r of [weld, packerSat, packerFat]) expect(r.example).toBe(true)
  })
})

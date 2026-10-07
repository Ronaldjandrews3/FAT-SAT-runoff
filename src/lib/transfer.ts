import type { Runoff } from './types'
import { allItems } from './readiness'
import { uid } from './id'

export const FILE_FORMAT = 'cell-runoff'

export interface RunoffFile {
  format: typeof FILE_FORMAT
  version: 1
  exportedAt: string
  runoff: Runoff
  photos: Record<string, string>
}

export function photoIdsOf(r: Runoff): string[] {
  return [...allItems(r.sections).flatMap((i) => i.photoIds), ...r.punch.flatMap((p) => p.photoIds)]
}

export async function buildRunoffFile(r: Runoff, load: (id: string) => Promise<string | undefined>): Promise<RunoffFile> {
  const photos: Record<string, string> = {}
  for (const id of photoIdsOf(r)) {
    const data = await load(id)
    if (data) photos[id] = data
  }
  return { format: FILE_FORMAT, version: 1, exportedAt: new Date().toISOString(), runoff: r, photos }
}

/** Validates an imported file. Throws an error with a message fit to show the user. */
export function parseRunoffFile(text: string): RunoffFile {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('This file is not valid JSON. Export the runoff again and retry.')
  }
  const f = data as Partial<RunoffFile>
  if (f?.format !== FILE_FORMAT || !f.runoff) throw new Error('This file is not a Cell Runoff export.')
  const r = f.runoff
  if (!r.id || (r.kind !== 'FAT' && r.kind !== 'SAT') || !Array.isArray(r.sections) || !Array.isArray(r.punch)) {
    throw new Error('This runoff file is incomplete. Export it again from the original device.')
  }
  return { format: FILE_FORMAT, version: 1, exportedAt: f.exportedAt ?? '', runoff: r, photos: f.photos ?? {} }
}

/** Gives an imported runoff a new id when one with the same id already exists. */
export function prepareImport(file: RunoffFile, existingIds: Set<string>): Runoff {
  const r = structuredClone(file.runoff)
  if (existingIds.has(r.id)) {
    r.id = uid()
    r.cell = { ...r.cell, cellName: `${r.cell.cellName} (imported copy)` }
  }
  r.example = false
  r.log = [...(r.log ?? []), { at: new Date().toISOString(), text: 'Imported from file' }]
  return r
}

export function downloadText(filename: string, text: string, type = 'text/plain') {
  // Excel reads a CSV without a byte-order mark as ANSI and garbles Ω, ×, – and accented names.
  const body = type.startsWith('text/csv') ? `\uFEFF${text}` : text
  const url = URL.createObjectURL(new Blob([body], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function fileSlug(r: Runoff): string {
  const base = [r.kind, r.cell.projectNo, r.cell.cellName].filter(Boolean).join('-')
  return base.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'runoff'
}

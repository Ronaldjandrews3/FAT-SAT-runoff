import type { Runoff } from '../lib/types'
import { startSatFromFat } from '../lib/factory'
import { buildRunoffFile, fileSlug } from '../lib/transfer'
import { navigate, runoffPath } from '../router'
import { saveText } from '../components/save'
import { toast } from '../components/toast'
import { loadPhoto } from './photos'
import { useStore } from './store'

export async function exportRunoff(r: Runoff) {
  const file = await buildRunoffFile(r, loadPhoto)
  await saveText(`${fileSlug(r)}.runoff.json`, JSON.stringify(file, null, 2), 'application/json', 'Runoff file')
}

export function startSat(fat: Runoff) {
  const sat = startSatFromFat(fat)
  useStore.getState().add(sat)
  navigate(runoffPath(sat.id))
  toast(`SAT started. ${sat.punch.length} open punch item${sat.punch.length === 1 ? '' : 's'} carried over.`)
}

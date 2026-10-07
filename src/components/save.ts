import { downloadText } from '../lib/transfer'
import { toast } from './toast'

/**
 * True for the normal web build. The single-file build that is embedded in sandboxed
 * viewers cannot start downloads or open the print dialog, so it copies to the clipboard instead.
 */
export const CAN_SAVE_FILES = import.meta.env.VITE_TARGET !== 'embed'

export async function saveText(filename: string, text: string, type: string, what: string) {
  if (CAN_SAVE_FILES) {
    downloadText(filename, text, type)
    toast(`${what} downloaded`)
    return
  }
  try {
    await navigator.clipboard.writeText(text)
    toast(`${what} copied to the clipboard`)
  } catch {
    toast('This viewer blocks downloads and the clipboard. Open the app in a browser tab to export.')
  }
}

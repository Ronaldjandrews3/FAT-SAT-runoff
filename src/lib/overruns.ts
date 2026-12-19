import type { CycleRecord } from './types'

/** Diagnostic only. Keep the source positions and count excess on rejects too. */
export function cycleOverruns(cycles: readonly CycleRecord[], target: number) {
  if (!cycles.length || !Number.isFinite(target) || target <= 0) return null

  const ranked: { cycle: CycleRecord; index: number; excess: number }[] = []
  let total = 0
  for (const [index, cycle] of cycles.entries()) {
    if (!Number.isFinite(cycle.seconds) || cycle.seconds <= 0) return null
    if (cycle.seconds <= target) continue
    const excess = cycle.seconds - target
    total += excess
    if (!Number.isFinite(total)) return null
    ranked.push({ cycle, index, excess })
  }

  ranked.sort((a, b) => b.excess - a.excess || a.index - b.index)
  return { ranked, total, target, count: cycles.length }
}

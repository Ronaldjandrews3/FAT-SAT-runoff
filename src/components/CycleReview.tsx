import { useMemo, useState } from 'react'
import { fmtDateTime, fmtNum, fmtTrim } from '../lib/format'
import { cycleOverruns } from '../lib/overruns'
import type { CycleRecord } from '../lib/types'
import { CycleChart, CycleLegend } from './CycleChart'

type Analysis = ReturnType<typeof cycleOverruns>
const PAGE_SIZE = 3

function seconds(n: number) {
  const value = n > 0 && n < 0.005 ? `<${fmtNum(0.01, 2)}` : fmtNum(n, 2)
  return `${value}\u00a0s`
}

export function OverrunSummary({ analysis }: { analysis: Analysis }) {
  if (!analysis) return <p className="ink-2">Check cycle times and enter a positive target to review overruns.</p>
  const { ranked, total, count, target } = analysis
  if (!ranked.length) return <p>No cycles exceeded the {fmtTrim(target, 4)} s target.</p>
  const [first, second] = ranked
  if (!second) return <p>Cycle #{first.index + 1} was the only overrun, <strong>{seconds(total)}</strong> above the {fmtTrim(target, 4)} s target.</p>
  return (
    <p className="num">
      <strong>{ranked.length} of {count}</strong> cycles exceeded {fmtTrim(target, 4)} s. Their overruns total <strong>{seconds(total)}</strong>.{' '}
      Cycles #{first.index + 1} and #{second.index + 1} account for <strong>{fmtNum((first.excess + second.excess) / total * 100)}%</strong> of the excess.
    </p>
  )
}

interface Props {
  cycles: CycleRecord[]
  target: number
  mean: number
}

export function CycleReview({ cycles, target, mean }: Props) {
  const analysis = useMemo(() => cycleOverruns(cycles, target), [cycles, target])
  // Keep the same physical record selected when earlier cycles are removed or new ones arrive.
  const [selectedId, setSelectedId] = useState<string>()
  const ranked = analysis?.ranked ?? []
  const rank = Math.max(0, ranked.findIndex(({ cycle }) => cycle.id === selectedId))
  const selected = ranked[rank]
  const start = Math.floor(rank / PAGE_SIZE) * PAGE_SIZE
  const end = Math.min(start + PAGE_SIZE, ranked.length)

  return (
    <>
      <CycleChart cycles={cycles} target={target} mean={mean} highlightIndex={selected?.index} />
      <CycleLegend />
      <section className="overruns" aria-label="Time above target">
        <h4>Time above target</h4>
        <OverrunSummary analysis={analysis} />
        {analysis && selected && (
          <>
            <p className="ink-2">Faster cycles don’t offset overruns. Select a row to highlight that cycle on the chart.</p>
            <div className="overrun-detail row-wrap num" aria-live="polite" aria-atomic="true">
              <strong>Cycle #{selected.index + 1}</strong>
              <span className="mono">{seconds(selected.cycle.seconds)}</span>
              <span className={selected.cycle.good ? 'ink-2' : 'overrun-reject'}>{selected.cycle.good ? 'Good' : 'Reject'}</span>
              <span className="spacer" />
              <span className="ink-2">{fmtDateTime(selected.cycle.at)}</span>
            </div>
            <div role="group" aria-label="Cycles ranked by share of excess time">
              {ranked.slice(start, end).map(({ index, cycle, excess }) => {
                const share = excess / analysis.total * 100
                return (
                  <button
                    type="button"
                    key={cycle.id}
                    className="overrun-row num"
                    aria-pressed={selected.index === index}
                    onClick={() => setSelectedId(cycle.id)}
                  >
                    <span>Cycle #{index + 1}</span>
                    <span className="bar bar-lg" aria-hidden="true"><span style={{ width: `${share}%` }} /></span>
                    <span className="mono">{excess >= 0.005 && '+'}{seconds(excess)}<span className="sr-only"> over target</span></span>
                    <span>{fmtNum(share)}%<span className="sr-only"> of total excess</span></span>
                  </button>
                )
              })}
            </div>
            {ranked.length > PAGE_SIZE && (
              <div className="row-wrap">
                <span className="ink-2 num">Rank {start + 1}{end > start + 1 && `–${end}`} of {ranked.length}</span>
                <span className="spacer" />
                <button className="btn" type="button" disabled={start === 0} onClick={() => setSelectedId(ranked[start - PAGE_SIZE].cycle.id)}>Previous</button>
                <button className="btn" type="button" disabled={end === ranked.length} onClick={() => setSelectedId(ranked[end].cycle.id)}>Next</button>
              </div>
            )}
          </>
        )}
      </section>
    </>
  )
}

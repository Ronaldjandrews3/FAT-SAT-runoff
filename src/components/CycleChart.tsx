import { useEffect, useMemo, useRef, useState } from 'react'
import type { CycleRecord } from '../lib/types'
import { fmtNum } from '../lib/format'

function niceStep(range: number, target: number): number {
  const raw = range / Math.max(target, 1)
  const mag = 10 ** Math.floor(Math.log10(raw))
  const norm = raw / mag
  const step = norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10
  return step * mag
}

interface Props {
  cycles: CycleRecord[]
  target: number
  mean?: number
  /** Fixed width for print; otherwise the chart follows its container. */
  width?: number
  height?: number
  interactive?: boolean
  highlightIndex?: number
}

/**
 * Run chart of individual cycle times, the way they are read in a run-at-rate:
 * every cycle in order, against the target and the running mean.
 */
export function CycleChart({ cycles, target, mean, width: fixedWidth, height = 240, interactive = true, highlightIndex }: Props) {
  const wrap = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(fixedWidth ?? 640)
  const [hover, setHover] = useState<number | null>(null)

  useEffect(() => {
    if (fixedWidth || !wrap.current) return
    const el = wrap.current
    const ro = new ResizeObserver(([entry]) => setWidth(Math.max(280, Math.floor(entry.contentRect.width))))
    ro.observe(el)
    return () => ro.disconnect()
  }, [fixedWidth])

  const geo = useMemo(() => {
    const pad = { l: 40, r: 90, t: 14, b: 28 }
    const values = cycles.map((c) => c.seconds)
    const lo = Math.min(...values, target)
    const hi = Math.max(...values, target)
    const span = Math.max(hi - lo, target * 0.05, 1)
    const step = niceStep(span * 1.3, 4)
    const yMin = Math.max(0, Math.floor((lo - span * 0.15) / step) * step)
    const yMax = Math.ceil((hi + span * 0.15) / step) * step
    const ticks: number[] = []
    for (let v = yMin; v <= yMax + 1e-9; v += step) ticks.push(Math.round(v * 1000) / 1000)
    const plotW = width - pad.l - pad.r
    const plotH = height - pad.t - pad.b
    const x = (i: number) => pad.l + (cycles.length <= 1 ? plotW / 2 : (i / (cycles.length - 1)) * plotW)
    const y = (v: number) => pad.t + plotH - ((v - yMin) / (yMax - yMin || 1)) * plotH
    // Cycle numbers are whole: never step by less than one.
    const xStep = Math.max(1, Math.round(niceStep(cycles.length, Math.max(2, Math.floor(plotW / 70)))))
    const xTicks: number[] = []
    for (let n = xStep; n < cycles.length; n += xStep) xTicks.push(n)
    return { pad, ticks, x, y, plotW, plotH, xTicks }
  }, [cycles, target, width, height])

  if (cycles.length === 0) return null
  const { pad, ticks, x, y, plotH, xTicks } = geo
  const dense = cycles.length > 160
  const line = cycles.map((c, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(c.seconds).toFixed(1)}`).join('')
  const highlight = highlightIndex !== undefined ? cycles[highlightIndex] : null
  const h = hover !== null ? cycles[hover] : null

  function onMove(e: React.PointerEvent<SVGRectElement>) {
    const r = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect()
    const px = ((e.clientX - r.left) / r.width) * width
    const i = cycles.length <= 1 ? 0 : Math.round(((px - pad.l) / (width - pad.l - pad.r)) * (cycles.length - 1))
    setHover(Math.min(cycles.length - 1, Math.max(0, i)))
  }

  // Keep the two reference labels from colliding at the right edge.
  let targetLabelY = y(target)
  let meanLabelY = mean !== undefined ? y(mean) : 0
  if (mean !== undefined && Math.abs(targetLabelY - meanLabelY) < 14) {
    if (meanLabelY >= targetLabelY) meanLabelY = targetLabelY + 14
    else targetLabelY = meanLabelY + 14
  }

  return (
    <div className="chart-wrap" ref={wrap}>
      <svg viewBox={`0 0 ${width} ${height}`} width={fixedWidth} role="img" aria-label={`Cycle times for ${cycles.length} cycles against a ${target} second target`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={width - pad.r} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth="1" />
            <text className="axis-text" x={pad.l - 8} y={y(t)} dy="0.32em" textAnchor="end">{fmtNum(t, t % 1 ? 1 : 0)}</text>
          </g>
        ))}
        <text className="axis-text" x={x(0)} y={height - 8} textAnchor="middle">1</text>
        {xTicks.map((n) => (
          <text key={n} className="axis-text" x={x(n - 1)} y={height - 8} textAnchor="middle">{n}</text>
        ))}

        <line x1={pad.l} x2={width - pad.r} y1={y(target)} y2={y(target)} stroke="var(--ink)" strokeWidth="1.5" strokeDasharray="5 4" />
        <text className="ref-text" x={width - pad.r + 8} y={targetLabelY} dy="0.32em">Target {fmtNum(target, 1)}</text>
        {mean !== undefined && (
          <>
            <line x1={pad.l} x2={width - pad.r} y1={y(mean)} y2={y(mean)} stroke="var(--ink-2)" strokeWidth="1.5" />
            <text className="ref-text" x={width - pad.r + 8} y={meanLabelY} dy="0.32em">Mean {fmtNum(mean, 1)}</text>
          </>
        )}

        <path d={line} fill="none" stroke="var(--ink-3)" strokeOpacity="0.55" strokeWidth={dense ? 1 : 1.5} strokeLinejoin="round" />
        {cycles.map((c, i) => {
          const over = c.seconds > target
          if (dense && c.good && !over) return null
          const cx = x(i)
          const cy = y(c.seconds)
          if (!c.good) {
            return (
              <g key={c.id} stroke="var(--fail)" strokeWidth="2.2" strokeLinecap="round">
                <circle cx={cx} cy={cy} r="6" fill="var(--surface)" stroke="none" />
                <path d={`M${cx - 4},${cy - 4}L${cx + 4},${cy + 4}M${cx + 4},${cy - 4}L${cx - 4},${cy + 4}`} />
              </g>
            )
          }
          return <circle key={c.id} cx={cx} cy={cy} r={dense ? 3 : 4} fill={over ? 'var(--warn)' : 'var(--cycle-normal)'} stroke="var(--surface)" strokeWidth="2" />
        })}

        {highlight && highlightIndex !== undefined && (
          <g stroke="var(--ink)" strokeWidth="2" fill="none">
            <line x1={x(highlightIndex)} x2={x(highlightIndex)} y1={y(highlight.seconds) + 9} y2={pad.t + plotH} strokeWidth="1" strokeDasharray="3 3" />
            <circle cx={x(highlightIndex)} cy={y(highlight.seconds)} r="9" />
          </g>
        )}
        {interactive && h && hover !== null && (
          <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={pad.t + plotH} stroke="var(--ink-3)" strokeWidth="1" />
        )}
        {interactive && (
          <rect x={pad.l - 6} y={pad.t} width={width - pad.l - pad.r + 12} height={plotH} fill="transparent" onPointerMove={onMove} onPointerLeave={() => setHover(null)} />
        )}
      </svg>
      {interactive && h && hover !== null && (
        <div className="chart-tip" style={{
          left: `clamp(min(120px, 50%), ${(x(hover) / width) * 100}%, max(100% - 120px, 50%))`,
          top: `${y(h.seconds) - 2}px`,
        }}>
          Cycle {hover + 1} · <b>{fmtNum(h.seconds, 2)} s</b> · {!h.good ? 'Reject' : h.seconds > target ? 'Over target' : 'Within target'}
        </div>
      )}
    </div>
  )
}

export function CycleLegend() {
  return (
    <div className="legend">
      <span><i style={{ background: 'var(--cycle-normal)', borderRadius: '50%' }} />Within target</span>
      <span><i style={{ background: 'var(--warn)', borderRadius: '50%' }} />Over target</span>
      <span><i style={{ background: 'var(--fail)' }} />Reject (×)</span>
      <span><i style={{ background: 'var(--ink)', height: 2, width: 14 }} />Target (dashed)</span>
      <span><i style={{ background: 'var(--ink-2)', height: 2, width: 14 }} />Mean</span>
    </div>
  )
}

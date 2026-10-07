import { useEffect, useState } from 'react'
import { ClipboardPaste, Download, Play, Plus, Square, Trash, X } from 'lucide-react'
import type { DowntimeCategory, Runoff } from '../lib/types'
import { isLocked } from '../lib/readiness'
import { parseCycleList, studyResult } from '../lib/stats'
import { cyclesCsv } from '../lib/csv'
import { fileSlug } from '../lib/transfer'
import { saveText } from '../components/save'
import { fmtClock, fmtDateTime, fmtNum } from '../lib/format'
import { addCycles, addDowntime, clearCycles, removeCycle, removeDowntime, setPlannedMinutes, toggleCycleGood } from '../store/actions'
import { CycleChart, CycleLegend } from '../components/CycleChart'
import { useStore } from '../store/store'
import { Confirm, Dialog, Field } from '../components/ui'
import { toast } from '../components/toast'

const CATEGORIES: DowntimeCategory[] = ['Equipment', 'Material', 'Operator', 'Upstream / downstream', 'Planned']

// Stopwatch state survives switching tabs while a run is being timed.
const watches = new Map<string, { lapStart: number; session: number }>()

/**
 * A mouse click on a stopwatch button leaves nothing focused: not the button (the next Space would
 * click it again) and not whatever was focused before (Space would press that instead).
 */
const keepFocus = (e: React.MouseEvent) => {
  e.preventDefault()
  ;(document.activeElement as HTMLElement | null)?.blur?.()
}

// Signing locks the runoff from the Sign-off tab, while this tab is not mounted, so stop the
// stopwatch here; otherwise it would resume after a reopen and log the whole gap as one cycle.
useStore.subscribe((s) => {
  for (const id of watches.keys()) {
    if (s.runoffs.find((x) => x.id === id)?.signoff.lockedAt) watches.delete(id)
  }
})

function Stopwatch({ r, locked }: { r: Runoff; locked: boolean }) {
  const [watch, setWatch] = useState(() => watches.get(r.id))
  const [now, setNow] = useState(() => Date.now())
  const last = r.study.cycles[r.study.cycles.length - 1]
  // A signed runoff takes no more cycles. A watch removed from the map at lock time stays stopped after a reopen.
  const running = !locked && watch && watches.get(r.id) === watch ? watch : undefined

  useEffect(() => {
    if (!running) return
    const t = setInterval(() => setNow(Date.now()), 100)
    return () => clearInterval(t)
  }, [running])

  const start = () => {
    if (locked) return
    const t = Date.now()
    const w = { lapStart: t, session: 0 }
    watches.set(r.id, w)
    setWatch(w)
    setNow(t)
  }
  const stop = () => {
    watches.delete(r.id)
    setWatch(undefined)
  }
  const lap = (good: boolean) => {
    if (!running) return
    const t = Date.now()
    const seconds = (t - running.lapStart) / 1000
    if (seconds < 0.3) return
    addCycles(r.id, [seconds], good)
    const w = { lapStart: t, session: running.session + 1 }
    watches.set(r.id, w)
    setWatch(w)
    setNow(t)
  }

  useEffect(() => {
    if (locked) return
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, select, button, [role=dialog]')) return
      if (e.code === 'Space') {
        e.preventDefault()
        if (running) lap(true)
        else start()
      } else if (running && e.key.toLowerCase() === 'r') lap(false)
      else if (running && e.key === 'Escape') stop()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  })

  const elapsed = running ? Math.max(0, (now - running.lapStart) / 1000) : 0
  const over = running && elapsed > r.targets.cycleTime

  return (
    <section className="panel panel-pad stopwatch">
      <div className="row">
        <span className="label">Stopwatch</span>
        <span className="spacer" />
        <span className="hint">Target {fmtNum(r.targets.cycleTime, 1)} s</span>
      </div>
      <div className="clock" style={{ color: over ? 'var(--warn-text)' : undefined }} aria-live="off">{fmtClock(elapsed)}</div>
      <div className="clock-sub">
        <span>{running ? `${running.session} logged this session` : locked ? 'Signed off: the cycle study is locked' : 'Start when the cell begins a cycle'}</span>
        <span>{last ? `Last ${fmtNum(last.seconds, 2)} s` : ''}</span>
      </div>
      {!running ? (
        <button className="btn btn-primary lap-btn" onMouseDown={keepFocus} onClick={start} disabled={locked}>
          <Play /> Start timing
        </button>
      ) : (
        <>
          <button className="btn btn-primary lap-btn" onMouseDown={keepFocus} onClick={() => lap(true)}>Log cycle</button>
          <div className="row">
            <button className="btn grow" onMouseDown={keepFocus} onClick={() => lap(false)}><X /> Log reject</button>
            <button className="btn grow" onMouseDown={keepFocus} onClick={stop}><Square /> Stop</button>
          </div>
        </>
      )}
      <div className="shortcuts">
        <span><span className="kbd">Space</span> {running ? 'log cycle' : 'start'}</span>
        <span><span className="kbd">R</span> log reject</span>
        <span><span className="kbd">Esc</span> stop</span>
      </div>
    </section>
  )
}

function ManualEntry({ r, locked }: { r: Runoff; locked: boolean }) {
  const [value, setValue] = useState('')
  const [pasting, setPasting] = useState(false)
  const [text, setText] = useState('')
  const parsed = parseCycleList(text)
  return (
    <section className="panel panel-pad stack">
      <span className="label">Add cycles by hand</span>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault()
          const v = Number(value)
          if (!Number.isFinite(v) || v <= 0) return
          addCycles(r.id, [v])
          setValue('')
        }}
      >
        <div className="input-unit grow">
          <input id="manual-cycle" className="input" type="number" inputMode="decimal" step="any" min={0} placeholder="Cycle time" value={value} onChange={(e) => setValue(e.target.value)} disabled={locked} />
          <span>s</span>
        </div>
        <button type="submit" className="btn" disabled={locked || !value}><Plus /> Add</button>
      </form>
      <button className="btn" onClick={() => setPasting(true)} disabled={locked}>
        <ClipboardPaste /> Paste a list from the PLC or a spreadsheet
      </button>
      {pasting && (
        <Dialog
          title="Paste cycle times"
          description="One value per line, or separated by commas. Seconds (41.8) or minutes and seconds (0:41.8)."
          onClose={() => setPasting(false)}
          footer={
            <>
              <button className="btn" onClick={() => setPasting(false)}>Cancel</button>
              <button
                className="btn btn-primary"
                disabled={parsed.length === 0}
                onClick={() => {
                  addCycles(r.id, parsed)
                  toast(`${parsed.length} cycles added`)
                  setText('')
                  setPasting(false)
                }}
              >
                Add {parsed.length || ''} cycles
              </button>
            </>
          }
        >
          <textarea id="paste-cycles" className="textarea mono" style={{ minHeight: 200 }} value={text} onChange={(e) => setText(e.target.value)} placeholder={'41.8\n42.1\n41.6'} />
          <p className="hint">{parsed.length ? `${parsed.length} values recognized, mean ${fmtNum(parsed.reduce((a, b) => a + b, 0) / parsed.length, 2)} s` : 'No values recognized yet.'}</p>
        </Dialog>
      )}
    </section>
  )
}

function Stat({ label, value, unit, target, better, digits = 1 }: { label: string; value: number | null | undefined; unit?: string; target?: number; better?: 'low' | 'high'; digits?: number }) {
  const has = value !== null && value !== undefined
  const ok = has && target !== undefined && (better === 'low' ? value <= target : value >= target)
  return (
    <div className="stat">
      <span className="label">{label}</span>
      <span className="stat-value">{has ? fmtNum(value, digits) : '—'}{unit && <small>{unit}</small>}</span>
      {target !== undefined && (
        <span className="stat-target">
          {has && <span className={`dot ${ok ? 'dot-pass' : 'dot-fail'}`} aria-hidden="true" />}
          {has ? (ok ? 'Meets' : 'Misses') + ' ' : 'Target '}{better === 'low' ? '≤' : '≥'} {fmtNum(target, unit === 'PPH' ? 0 : 1)}{unit === '%' ? '%' : ` ${unit ?? ''}`}
        </span>
      )}
    </div>
  )
}

function Downtime({ r, locked }: { r: Runoff; locked: boolean }) {
  const [minutes, setMinutes] = useState('')
  const [category, setCategory] = useState<DowntimeCategory>('Equipment')
  const [reason, setReason] = useState('')
  const total = r.study.downtime.reduce((a, d) => a + d.minutes, 0)
  return (
    <section className="panel">
      <div className="panel-head">
        <h3>Downtime</h3>
        <span className="spacer" />
        <span className="hint num">{fmtNum(total, 0)} min logged</span>
      </div>
      <div className="panel-body stack">
        {!locked && (
          <form
            className="form-grid"
            style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', alignItems: 'end' }}
            onSubmit={(e) => {
              e.preventDefault()
              const m = Number(minutes)
              if (!Number.isFinite(m) || m <= 0) return
              addDowntime(r.id, { minutes: m, category, reason: reason.trim() || category })
              setMinutes('')
              setReason('')
            }}
          >
            <Field label="Minutes">
              <input id="dt-min" className="input" type="number" inputMode="decimal" min={0} step="any" value={minutes} onChange={(e) => setMinutes(e.target.value)} />
            </Field>
            <Field label="Category">
              <select id="dt-cat" className="select" value={category} onChange={(e) => setCategory(e.target.value as DowntimeCategory)}>
                {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Reason" className="span-2">
              <input id="dt-reason" className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Wire feed jam, station 2" />
            </Field>
            <button type="submit" className="btn" disabled={!minutes}><Plus /> Log downtime</button>
          </form>
        )}
        <p className="hint">Planned stops (breaks, meetings) are excluded from planned production time. Everything else counts against availability.</p>
        {r.study.downtime.length > 0 && (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Logged</th><th>Category</th><th>Reason</th><th className="r">Min</th><th /></tr></thead>
              <tbody>
                {r.study.downtime.map((d) => (
                  <tr key={d.id}>
                    <td className="muted">{fmtDateTime(d.at)}</td>
                    <td>{d.category}</td>
                    <td>{d.reason}</td>
                    <td className="r num">{fmtNum(d.minutes, d.minutes % 1 ? 1 : 0)}</td>
                    <td className="r">{!locked && <button className="btn btn-ghost btn-icon btn-sm" aria-label="Remove downtime" onClick={() => removeDowntime(r.id, d.id)}><X /></button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  )
}

function RunWindow({ r, locked, windowMinutes }: { r: Runoff; locked: boolean; windowMinutes: number }) {
  const [draft, setDraft] = useState(r.study.plannedMinutes ? String(r.study.plannedMinutes) : '')
  return (
    <section className="panel panel-pad stack">
      <Field label="Run-at-rate window" hint={`Used for availability, throughput and OEE. Leave blank to use logged cycle and downtime minutes (${fmtNum(windowMinutes, 0)} min now).`}>
        <div className="input-unit">
          <input
            id="run-window"
            className="input"
            type="number"
            min={0}
            step="1"
            value={draft}
            disabled={locked}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => setPlannedMinutes(r.id, draft ? Number(draft) : undefined)}
          />
          <span>min</span>
        </div>
      </Field>
    </section>
  )
}

export function Study({ r }: { r: Runoff }) {
  const locked = isLocked(r)
  const result = studyResult(r.study, r.targets)
  const s = result.stats
  const [clearing, setClearing] = useState(false)

  return (
    <div className="study">
      <div className="stack" style={{ gap: 18 }}>
        <Stopwatch r={r} locked={locked} />
        <ManualEntry r={r} locked={locked} />
        <RunWindow key={r.study.plannedMinutes ?? ''} r={r} locked={locked} windowMinutes={result.windowMinutes} />
      </div>

      <div className="stack" style={{ gap: 18, minWidth: 0 }}>
        <section className="panel">
          <div className="panel-head">
            <h3>Results</h3>
            <span className="spacer" />
            {s && (
              <button className="btn btn-sm" onClick={() => void saveText(`${fileSlug(r)}-cycles.csv`, cyclesCsv(r), 'text/csv', 'Cycle CSV')}>
                <Download /> CSV
              </button>
            )}
          </div>
          <div className="grid-clip"><div className="stat-grid">
            <Stat label="Mean cycle" value={s?.mean} unit="s" target={r.targets.cycleTime} better="low" digits={2} />
            <Stat label="Throughput" value={result.throughput} unit="PPH" target={r.targets.throughput} better="high" digits={0} />
            <Stat label="Availability" value={result.availability} unit="%" target={r.targets.availability} better="high" />
            <Stat label="First-pass yield" value={result.fpy} unit="%" target={r.targets.fpy} better="high" />
            <Stat label="Performance" value={result.performance} unit="%" />
            <Stat label="OEE" value={result.oee} unit="%" target={r.targets.oee} better="high" />
            <Stat label="Cycles" value={s?.n} digits={0} />
            <div className="stat">
              <span className="label">Min / max</span>
              <span className="stat-value">{s ? `${fmtNum(s.min, 1)} / ${fmtNum(s.max, 1)}` : '—'}{s && <small>s</small>}</span>
            </div>
            <Stat label="Std dev" value={s?.stdev} unit="s" digits={2} />
            <Stat label="95th pct" value={s?.p95} unit="s" digits={2} />
            <Stat label="Over target" value={s?.overTarget} digits={0} />
            <Stat label="Rejects" value={s?.rejects} digits={0} />
          </div></div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <h3>Cycle times</h3>
            <span className="spacer" />
            {s && <span className="hint">Hover a point for detail</span>}
          </div>
          <div className="panel-body stack">
            {s ? (
              <>
                <CycleChart cycles={r.study.cycles} target={r.targets.cycleTime} mean={s.mean} />
                <CycleLegend />
              </>
            ) : (
              <div className="empty" style={{ padding: 28 }}>
                <h3>No cycles yet</h3>
                <p>Start the stopwatch and press Log cycle each time the cell completes a cycle, or paste cycle times exported from the PLC.</p>
              </div>
            )}
          </div>
        </section>

        <Downtime r={r} locked={locked} />

        {s && (
          <section className="panel">
            <div className="panel-head">
              <h3>Cycle log</h3>
              <span className="spacer" />
              {!locked && <button className="btn btn-sm btn-danger" onClick={() => setClearing(true)}><Trash /> Clear study</button>}
            </div>
            <div className="table-wrap cycle-table-wrap">
              <table className="table">
                <thead><tr><th>#</th><th>Logged</th><th className="r">Seconds</th><th>Result</th><th /></tr></thead>
                <tbody>
                  {r.study.cycles.map((c, i) => ({ c, i })).reverse().map(({ c, i }) => (
                    <tr key={c.id}>
                      <td className="num muted">{i + 1}</td>
                      <td className="muted">{fmtDateTime(c.at)}</td>
                      <td className="r num mono" style={{ color: c.seconds > r.targets.cycleTime ? 'var(--warn-text)' : undefined }}>{fmtNum(c.seconds, 2)}</td>
                      <td>
                        <button className={`pill ${c.good ? 'pill-pass' : 'pill-fail'}`} style={{ border: 0, cursor: locked ? 'default' : 'pointer' }} disabled={locked} onClick={() => toggleCycleGood(r.id, c.id)} title="Toggle good / reject">
                          {c.good ? 'Good' : 'Reject'}
                        </button>
                      </td>
                      <td className="r">{!locked && <button className="btn btn-ghost btn-icon btn-sm" aria-label={`Delete cycle ${i + 1}`} onClick={() => removeCycle(r.id, c.id)}><X /></button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
      {clearing && (
        <Confirm title="Clear the cycle study?" body={`All ${s?.n ?? 0} cycles and the downtime log will be deleted.`} confirmLabel="Clear study" danger onConfirm={() => clearCycles(r.id)} onClose={() => setClearing(false)} />
      )}
    </div>
  )
}

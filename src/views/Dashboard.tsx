import { useMemo, useRef, useState } from 'react'
import { ArrowUpRight, Download, Ellipsis, ExternalLink, MapPin, Plus, RotateCcw, Search, Trash, Upload } from 'lucide-react'
import { useStore } from '../store/store'
import { putPhoto } from '../store/photos'
import { exportRunoff, startSat } from '../store/commands'
import type { Runoff, RunoffKind } from '../lib/types'
import { protocolCounts, punchCounts, runoffPhase, isLocked } from '../lib/readiness'
import { sampleRunoffs } from '../lib/sample'
import { parseRunoffFile, prepareImport } from '../lib/transfer'
import { fmtDate } from '../lib/format'
import { navigate, runoffPath } from '../router'
import { Confirm, KindBadge, Menu, PhasePill, ResultBar, SevBadge } from '../components/ui'
import { toast } from '../components/toast'

type KindFilter = 'all' | RunoffKind
type StateFilter = 'active' | 'signed' | 'all'

// The dial shows execution, not pass rate. Text alongside it provides the exact counts.
function CompletionDial({ percent }: { percent: number }) {
  return (
    <svg className="completion-dial" aria-hidden="true" viewBox="-50 -50 100 90" fill="none">
      <g strokeWidth="5" transform="rotate(135)">
        <circle r="45" pathLength="100" stroke="#535650" strokeDasharray="75 100" />
        <circle r="45" pathLength="100" stroke="var(--orange)" strokeDasharray={`${percent * 0.75} 100`} />
      </g>
      {Array.from({ length: 21 }, (_, i) => (
        <path key={i} transform={`rotate(${i * 13.5 - 135})`} d={i % 5 ? 'M0 -39v3' : 'M0 -39v8'} stroke="currentColor" />
      ))}
      <path d="M-1.5 6L0 -35 1.5 6Z" transform={`rotate(${percent * 2.7 - 135})`} fill="var(--orange)" />
      <circle r="5" fill="currentColor" />
      <circle r="2" fill="#202220" />
    </svg>
  )
}

function RunoffRow({ r, sat, onDelete }: { r: Runoff; sat?: Runoff; onDelete: () => void }) {
  const counts = protocolCounts(r)
  const punch = punchCounts(r.punch)
  const phase = runoffPhase(r)
  const meta = [r.cell.customer, r.cell.site, r.cell.projectNo].filter(Boolean).join(' · ')
  return (
    <div className="runoff-row" onClick={() => navigate(runoffPath(r.id))} role="link" tabIndex={0} onKeyDown={(e) => e.target === e.currentTarget && e.key === 'Enter' && navigate(runoffPath(r.id))}>
      <div style={{ minWidth: 0 }}>
        <div className="runoff-title">
          <KindBadge kind={r.kind} />
          <h3>{r.cell.cellName || 'Untitled cell'}</h3>
          {r.example && <span className="tag tag-example">Example</span>}
        </div>
        <div className="runoff-meta">
          {meta || 'No customer details yet'}
          {r.scheduledDate && ` · ${isLocked(r) ? 'Signed' : 'Scheduled'} ${fmtDate(isLocked(r) ? r.signoff.lockedAt : r.scheduledDate)}`}
        </div>
      </div>
      <div className="runoff-phase">
        <PhasePill phase={phase} />
      </div>
      <div className="runoff-progress">
        <div className="row">
          <span>{counts.executed} / {counts.total} executed</span>
          {counts.fail > 0 && <span style={{ color: 'var(--fail-text)', fontWeight: 600 }}>{counts.fail} failed</span>}
        </div>
        <ResultBar counts={counts} />
      </div>
      <div className="runoff-punch" aria-label="Open punch items by severity">
        {punch.open === 0 ? (
          <span className="muted">No open punch</span>
        ) : (
          (['A', 'B', 'C'] as const).map((s) => (
            <span key={s} className={punch[s] ? undefined : 'no-punch'}>
              <SevBadge severity={s} /> {punch[s]}
            </span>
          ))
        )}
      </div>
      <Menu
        label={`Actions for ${r.cell.cellName}`}
        trigger={<Ellipsis />}
        items={[
          { label: 'Open', icon: <ExternalLink />, onSelect: () => navigate(runoffPath(r.id)) },
          ...(r.kind === 'FAT'
            ? [sat
              ? { label: 'Open the SAT', icon: <MapPin />, onSelect: () => navigate(runoffPath(sat.id)) }
              : { label: 'Start SAT from this FAT', icon: <MapPin />, onSelect: () => startSat(r) }]
            : []),
          { label: 'Export file', icon: <Download />, onSelect: () => void exportRunoff(r) },
          { label: 'Delete runoff', icon: <Trash />, onSelect: onDelete, danger: true, divider: true },
        ]}
      />
    </div>
  )
}

export function Dashboard() {
  const runoffs = useStore((s) => s.runoffs)
  const [kind, setKind] = useState<KindFilter>('all')
  const [state, setState] = useState<StateFilter>('active')
  const [query, setQuery] = useState('')
  const [deleting, setDeleting] = useState<Runoff>()
  const fileInput = useRef<HTMLInputElement>(null)

  const satBySource = useMemo(() => new Map(runoffs.filter((r) => r.sourceId).map((r) => [r.sourceId!, r])), [runoffs])

  // Most recently worked on first.
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return runoffs.filter((r) => {
      if (kind !== 'all' && r.kind !== kind) return false
      if (state === 'active' && isLocked(r)) return false
      if (state === 'signed' && !isLocked(r)) return false
      if (!q) return true
      const c = r.cell
      return [c.cellName, c.cellId, c.customer, c.site, c.projectNo, c.poNo, c.integrator].some((v) => v.toLowerCase().includes(q))
    }).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  }, [runoffs, kind, state, query])

  const kpi = useMemo(() => {
    const active = runoffs.filter((r) => !isLocked(r))
    const punch = punchCounts(active.flatMap((r) => r.punch))
    const ready = active.filter((r) => runoffPhase(r) === 'ready').length
    const counts = active.map(protocolCounts)
    const executed = counts.reduce((a, c) => a + c.executed, 0)
    const total = counts.reduce((a, c) => a + c.total, 0)
    return { active: active.length, fat: active.filter((r) => r.kind === 'FAT').length, sat: active.filter((r) => r.kind === 'SAT').length, punch, ready, executed, total }
  }, [runoffs])

  const hasExamples = runoffs.some((r) => r.example)
  const sampleStudy = runoffs.find((r) => r.example && r.cell.cellId === 'WC-03' && r.study.cycles.length > 0)
  const percent = kpi.total ? kpi.executed / kpi.total * 100 : 0

  async function onImport(files: FileList | null) {
    const f = files?.[0]
    if (!f) return
    try {
      const file = parseRunoffFile(await f.text())
      const r = prepareImport(file, new Set(runoffs.map((x) => x.id)))
      for (const [id, data] of Object.entries(file.photos)) await putPhoto(id, data)
      useStore.getState().add(r)
      toast(`Imported ${r.kind} for ${r.cell.cellName}`)
    } catch (e) {
      toast(e instanceof Error ? e.message : 'That file could not be imported.')
    } finally {
      if (fileInput.current) fileInput.current.value = ''
    }
  }

  return (
    <>
      <div className="page-head">
        <div className="grow">
          <div className="eyebrow">Factory &amp; site acceptance</div>
          <h1>Runoffs<span aria-hidden="true">.</span></h1>
          <p>Track cell tests, review cycle times and close out punch lists.</p>
        </div>
        <div className="row-wrap">
          <button className="btn" onClick={() => fileInput.current?.click()}>
            <Upload /> Import
          </button>
          <button className="btn btn-primary" onClick={() => navigate('/new')}>
            <Plus /> New runoff
          </button>
          <input ref={fileInput} type="file" accept=".json,application/json" hidden onChange={(e) => void onImport(e.target.files)} />
        </div>
      </div>

      <section className="kpis" aria-label="Summary">
        <div className="kpi">
          <span className="label">Active runoffs</span>
          <span className="kpi-value">{kpi.active}</span>
          <span className="kpi-sub">{kpi.fat} FAT · {kpi.sat} SAT</span>
        </div>
        <div className="kpi">
          <span className="label">Ready for sign-off</span>
          <span className="kpi-value">{kpi.ready}</span>
          <span className="kpi-sub">Requires results and tracked failures</span>
        </div>
        <div className="kpi">
          <span className="label">Open punch items</span>
          <span className="kpi-value">{kpi.punch.open}</span>
          <span className="kpi-sev">
            {(['A', 'B', 'C'] as const).map((s) => (
              <span key={s}><SevBadge severity={s} /> {kpi.punch[s]}</span>
            ))}
          </span>
        </div>
        <div className="kpi kpi-execution">
          <span className="label">Protocol executed</span>
          <span className="kpi-value">{Math.round(percent)}%</span>
          <span className="kpi-sub">{kpi.executed} of {kpi.total} items</span>
          <CompletionDial percent={percent} />
        </div>
      </section>

      {hasExamples && (
        <div className="examples-note">
          <span className="grow">Runoffs marked <b>Example</b> use simulated data.</span>
          {sampleStudy && (
            <button className="btn btn-sm study-link" onClick={() => navigate(runoffPath(sampleStudy.id, 'study'))}>
              Explore sample cycle study <ArrowUpRight />
            </button>
          )}
          <button
            className="btn btn-sm btn-ghost"
            onClick={() => {
              useStore.getState().removeExamples()
              toast('Examples removed')
            }}
          >
            Remove examples
          </button>
        </div>
      )}

      <div className="toolbar">
        <label className="search">
          <Search />
          <span className="sr-only">Search runoffs</span>
          <input id="search-runoffs" className="input" placeholder="Search cell, customer, project or PO" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <div className="seg" role="group" aria-label="Test type">
          {(['all', 'FAT', 'SAT'] as const).map((k) => (
            <button key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>{k === 'all' ? 'All types' : k}</button>
          ))}
        </div>
        <div className="seg" role="group" aria-label="State">
          {([['active', 'Active'], ['signed', 'Signed off'], ['all', 'All']] as const).map(([k, label]) => (
            <button key={k} aria-pressed={state === k} onClick={() => setState(k)}>{label}</button>
          ))}
        </div>
      </div>

      <div className="panel runoff-list">
        {visible.length === 0 ? (
          runoffs.length === 0 ? (
            <div className="empty">
              <h3>No runoffs yet</h3>
              <p>Create a FAT for a cell on your floor, import a runoff file exported from another device, or load the bundled sample cells.</p>
              <div className="row-wrap" style={{ justifyContent: 'center' }}>
                <button className="btn btn-primary" onClick={() => navigate('/new')}><Plus /> New runoff</button>
                <button
                  className="btn"
                  onClick={() => {
                    useStore.getState().restoreExamples(sampleRunoffs())
                    toast('Example runoffs loaded')
                  }}
                >
                  <RotateCcw /> Load example runoffs
                </button>
              </div>
            </div>
          ) : (
            <div className="empty">
              <h3>Nothing matches</h3>
              <p>No runoffs match these filters. Try “All” or clear the search.</p>
            </div>
          )
        ) : (
          <>
            <div className="runoff-labels label" aria-hidden="true">
              <span>Cell</span><span>Phase</span><span>Protocol</span><span>Open punch</span>
            </div>
            {visible.map((r) => <RunoffRow key={r.id} r={r} sat={satBySource.get(r.id)} onDelete={() => setDeleting(r)} />)}
          </>
        )}
      </div>

      {deleting && (
        <Confirm
          title="Delete this runoff?"
          body={`${deleting.kind} for ${deleting.cell.cellName || 'this cell'} will be deleted from this device, including its punch list, cycle study and signatures. Export it first if you need a record.`}
          confirmLabel="Delete runoff"
          danger
          onConfirm={() => {
            const r = deleting
            useStore.getState().remove(r.id)
            toast('Runoff deleted', { label: 'Undo', run: () => useStore.getState().add(r) })
          }}
          onClose={() => setDeleting(undefined)}
        />
      )}
    </>
  )
}

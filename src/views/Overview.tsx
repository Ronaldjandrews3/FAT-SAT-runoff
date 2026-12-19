import { useState } from 'react'
import { Check, Pencil, Plus, X } from 'lucide-react'
import type { Runoff } from '../lib/types'
import { countItems, isLocked, protocolCounts, punchCounts, signoffGates } from '../lib/readiness'
import { studyResult } from '../lib/stats'
import { cycleOverruns } from '../lib/overruns'
import { OverrunSummary } from '../components/CycleReview'
import { fmtDate, fmtDateTime, fmtNum, initials } from '../lib/format'
import { addParticipant, removeParticipant } from '../store/actions'
import { navigate, runoffPath } from '../router'
import { Dialog, Field, ResultBar, SevBadge } from '../components/ui'

export function Gates({ r }: { r: Runoff }) {
  return (
    <ul className="gates">
      {signoffGates(r).map((g) => (
        <li key={g.id} className={`gate ${g.ok ? 'gate-ok' : 'gate-no'}`}>
          <span className="gate-icon">{g.ok ? <Check /> : <X />}</span>
          <div>
            <b>{g.label}</b>
            <small>{g.detail}</small>
          </div>
        </li>
      ))}
    </ul>
  )
}

export function Nameplate({ r }: { r: Runoff }) {
  const c = r.cell
  const rows: [string, string][] = [
    ['Cell ID', c.cellId],
    ['Customer', c.customer],
    ['Site', c.site],
    ['Integrator', c.integrator],
    ['Project no.', c.projectNo],
    ['PO no.', c.poNo],
    ['Serial no.', c.serialNo],
    [`${r.kind} date`, r.scheduledDate ? fmtDate(r.scheduledDate) : ''],
    ['Robots and motion', c.robots],
    ['Controls', c.controls],
  ]
  return (
    <div className="grid-clip">
      <dl className="nameplate">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v || <span className="muted">—</span>}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

function PerfStat({ label, value, unit, target, better }: { label: string; value: number | null | undefined; unit: string; target: number; better: 'low' | 'high' }) {
  const has = value !== null && value !== undefined
  const ok = has && (better === 'low' ? value <= target : value >= target)
  return (
    <div className="stat">
      <span className="label">{label}</span>
      <span className="stat-value">{has ? fmtNum(value, 1) : '—'}<small>{unit}</small></span>
      <span className="stat-target">
        {has && <span className={`dot ${ok ? 'dot-pass' : 'dot-fail'}`} aria-hidden="true" />}
        {has ? (ok ? 'Meets' : 'Misses') : 'Target'} {better === 'low' ? '≤' : '≥'} {fmtNum(target, unit === 'PPH' ? 0 : 1)} {unit}
      </span>
    </div>
  )
}

function AddPerson({ runoffId, onClose }: { runoffId: string; onClose: () => void }) {
  const [name, setName] = useState('')
  const [company, setCompany] = useState('')
  const [role, setRole] = useState('')
  const save = () => {
    if (!name.trim()) return
    addParticipant(runoffId, { name: name.trim(), company: company.trim(), role: role.trim() })
    onClose()
  }
  return (
    <Dialog
      title="Add team member"
      description="Everyone present for the runoff, including customer witnesses."
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={save} disabled={!name.trim()}>Add person</button>
        </>
      }
    >
      <form className="stack" onSubmit={(e) => { e.preventDefault(); save() }}>
        <Field label="Name"><input id="p-name" className="input" value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Company"><input id="p-company" className="input" value={company} onChange={(e) => setCompany(e.target.value)} /></Field>
        <Field label="Role"><input id="p-role" className="input" placeholder="Controls lead, witness, EHS…" value={role} onChange={(e) => setRole(e.target.value)} /></Field>
        <button type="submit" hidden />
      </form>
    </Dialog>
  )
}

/** `onEdit` is omitted for a signed runoff: its details, targets and team are part of the record. */
export function Overview({ r, onEdit }: { r: Runoff; onEdit?: () => void }) {
  const locked = isLocked(r)
  const counts = protocolCounts(r)
  const punch = punchCounts(r.punch)
  const result = studyResult(r.study, r.targets)
  const [adding, setAdding] = useState(false)
  const recent = [...r.log].reverse().slice(0, 8)

  return (
    <div className="overview">
      <div className="stack">
        <section className="panel panel-pad stack" style={{ gap: 16 }}>
          <div className="row-wrap" style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
            <div>
              <div className="label">Protocol executed</div>
              <div className="hero-figure">
                <strong>{Math.round(counts.pct)}%</strong>
                <span>{counts.executed} of {counts.total} items</span>
              </div>
            </div>
            <button className="btn" onClick={() => navigate(runoffPath(r.id, 'protocol'))}>
              {counts.pending ? 'Continue testing' : 'Review protocol'}
            </button>
          </div>
          <ResultBar counts={counts} large />
          <div className="counts">
            <div><span className="label">Passed</span><strong className="num" style={{ color: 'var(--pass-text)' }}>{counts.pass}</strong></div>
            <div><span className="label">Failed</span><strong className="num" style={{ color: counts.fail ? 'var(--fail-text)' : undefined }}>{counts.fail}</strong></div>
            <div><span className="label">N/A</span><strong className="num">{counts.na}</strong></div>
            <div><span className="label">Pending</span><strong className="num">{counts.pending}</strong></div>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head"><h2>By section</h2></div>
          <div className="section-progress">
            {r.sections.map((s) => {
              const c = countItems(s.items)
              return (
                <button key={s.id} onClick={() => navigate(runoffPath(r.id, 'protocol', s.id))}>
                  <span className="mono muted">{s.code}</span>
                  <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {s.title} {c.fail > 0 && <span className="fails">· {c.fail} failed</span>}
                  </span>
                  <ResultBar counts={c} />
                  <span className="num muted" style={{ textAlign: 'right' }}>{c.executed}/{c.total}</span>
                </button>
              )
            })}
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <h2>Performance</h2>
            <span className="spacer" />
            <button className="btn btn-sm" onClick={() => navigate(runoffPath(r.id, 'study'))}>Open cycle study</button>
          </div>
          {result.stats && result.stats.overTarget > 0 && (
            <div className="panel-body performance-overruns">
              <OverrunSummary analysis={cycleOverruns(r.study.cycles, r.targets.cycleTime)} />
            </div>
          )}
          {result.stats ? (
            <div className="grid-clip"><div className="stat-grid">
              <PerfStat label="Mean cycle" value={result.stats.mean} unit="s" target={r.targets.cycleTime} better="low" />
              <PerfStat label="Throughput" value={result.throughput} unit="PPH" target={r.targets.throughput} better="high" />
              <PerfStat label="Availability" value={result.availability} unit="%" target={r.targets.availability} better="high" />
              <PerfStat label="First-pass yield" value={result.fpy} unit="%" target={r.targets.fpy} better="high" />
              <PerfStat label="OEE" value={result.oee} unit="%" target={r.targets.oee} better="high" />
              <div className="stat">
                <span className="label">Cycles logged</span>
                <span className="stat-value">{result.stats.n}</span>
                <span className="stat-target">{result.stats.rejects} reject{result.stats.rejects === 1 ? '' : 's'}</span>
              </div>
            </div></div>
          ) : (
            <div className="empty" style={{ padding: 24 }}>
              <p>No cycles logged yet. Time the cell in the cycle study to measure cycle time, throughput and OEE against the {fmtNum(r.targets.cycleTime, 1)} s target.</p>
            </div>
          )}
        </section>

        <section className="panel">
          <div className="panel-head">
            <h2>Cell</h2>
            <span className="spacer" />
            {onEdit && <button className="btn btn-sm" onClick={onEdit}><Pencil /> Edit</button>}
          </div>
          <Nameplate r={r} />
        </section>
      </div>

      <div className="stack">
        <section className="panel">
          <div className="panel-head">
            <h2>Sign-off readiness</h2>
          </div>
          <div className="panel-body">
            <Gates r={r} />
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <h2>Open punch items</h2>
            <span className="spacer" />
            <button className="btn btn-sm" onClick={() => navigate(runoffPath(r.id, 'punch'))}>Punch list</button>
          </div>
          <div className="panel-body stack" style={{ gap: 10 }}>
            <div className="row" style={{ gap: 18 }}>
              {(['A', 'B', 'C'] as const).map((s) => (
                <span key={s} className="row" style={{ gap: 8 }}>
                  <SevBadge severity={s} />
                  <strong style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--fs-xl)' }}>{punch[s]}</strong>
                </span>
              ))}
            </div>
            <p className="hint">
              {punch.closed} closed{punch.overdue ? ` · ` : ''}
              {punch.overdue > 0 && <span className="overdue">{punch.overdue} overdue</span>}
            </p>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <h2>Team</h2>
            <span className="spacer" />
            {!locked && <button className="btn btn-sm" onClick={() => setAdding(true)}><Plus /> Add</button>}
          </div>
          <div className="panel-body">
            {r.team.length === 0 ? (
              <p className="hint">Add the people present, including the customer’s witnesses. They appear on the report.</p>
            ) : (
              <ul className="team-list">
                {r.team.map((p) => (
                  <li key={p.id}>
                    <span className="avatar">{initials(p.name)}</span>
                    <div className="grow">
                      <div style={{ fontWeight: 500 }}>{p.name}</div>
                      <div className="hint">{[p.role, p.company].filter(Boolean).join(' · ')}</div>
                    </div>
                    {!locked && <button className="btn btn-ghost btn-icon btn-sm" aria-label={`Remove ${p.name}`} onClick={() => removeParticipant(r.id, p.id)}><X /></button>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section className="panel">
          <div className="panel-head"><h2>Activity</h2></div>
          <div className="panel-body">
            <ul className="log-list">
              {recent.map((l, i) => (
                <li key={i}>
                  <time>{fmtDateTime(l.at)}</time>
                  <span>{l.text}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>
      {adding && <AddPerson runoffId={r.id} onClose={() => setAdding(false)} />}
    </div>
  )
}

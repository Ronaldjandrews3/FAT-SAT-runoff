import { useMemo, useState } from 'react'
import { Download, Plus, Search } from 'lucide-react'
import type { PunchStatus, Runoff, Severity } from '../lib/types'
import { allItems, isOverdue, punchCounts } from '../lib/readiness'
import { punchCsv } from '../lib/csv'
import { fileSlug } from '../lib/transfer'
import { saveText } from '../components/save'
import { fmtDate, punchCode } from '../lib/format'
import { updatePunch } from '../store/actions'
import { PunchDialog } from '../components/PunchDialog'
import { SevBadge } from '../components/ui'
import { SEVERITY_TEXT, STATUS_LABEL } from '../lib/labels'

type StatusFilter = 'open' | 'closed' | 'all'
const SEV_ORDER: Record<Severity, number> = { A: 0, B: 1, C: 2 }

export function PunchList({ r }: { r: Runoff }) {
  const [status, setStatus] = useState<StatusFilter>('open')
  const [sev, setSev] = useState<Severity | 'all'>('all')
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<string>()
  const [creating, setCreating] = useState(false)
  const counts = punchCounts(r.punch)
  const codes = useMemo(() => new Map(allItems(r.sections).map((i) => [i.id, i.code])), [r.sections])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return r.punch
      .filter((p) => (status === 'all' ? true : status === 'open' ? p.status !== 'closed' : p.status === 'closed'))
      .filter((p) => sev === 'all' || p.severity === sev)
      .filter((p) => !q || [p.title, p.detail, p.owner, p.category, punchCode(p.number)].some((v) => v.toLowerCase().includes(q)))
      .sort((a, b) => Number(a.status === 'closed') - Number(b.status === 'closed') || SEV_ORDER[a.severity] - SEV_ORDER[b.severity] || a.number - b.number)
  }, [r.punch, status, sev, query])

  const editingItem = r.punch.find((p) => p.id === editing)

  return (
    <div className="stack" style={{ gap: 18 }}>
      <div className="kpis" style={{ marginBottom: 0 }}>
        {(['A', 'B', 'C'] as const).map((s) => (
          <div className="kpi" key={s}>
            <span className="row" style={{ gap: 8 }}><SevBadge severity={s} /><span className="label">Open {s}</span></span>
            <span className="kpi-value">{counts[s]}</span>
            <span className="kpi-sub">{SEVERITY_TEXT[s].split('. ')[0]}.</span>
          </div>
        ))}
        <div className="kpi">
          <span className="label">Closed</span>
          <span className="kpi-value">{counts.closed}<small className="kpi-sub">of {counts.total}</small></span>
          <span className="kpi-sub">{counts.overdue > 0 ? <span className="overdue">{counts.overdue} open item{counts.overdue === 1 ? ' is' : 's are'} overdue</span> : 'Nothing overdue'}</span>
        </div>
      </div>

      <div className="toolbar" style={{ marginBottom: 0 }}>
        <label className="search">
          <Search />
          <span className="sr-only">Search punch items</span>
          <input id="search-punch" className="input" placeholder="Search punch items" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <div className="seg" role="group" aria-label="Status">
          {([['open', 'Open'], ['closed', 'Closed'], ['all', 'All']] as const).map(([k, label]) => (
            <button key={k} aria-pressed={status === k} onClick={() => setStatus(k)}>{label}</button>
          ))}
        </div>
        <div className="seg" role="group" aria-label="Severity">
          {(['all', 'A', 'B', 'C'] as const).map((k) => (
            <button key={k} aria-pressed={sev === k} onClick={() => setSev(k)}>{k === 'all' ? 'Any severity' : k}</button>
          ))}
        </div>
        <span className="spacer" />
        <button className="btn" onClick={() => void saveText(`${fileSlug(r)}-punch-list.csv`, punchCsv(r), 'text/csv', 'Punch list CSV')} disabled={r.punch.length === 0}>
          <Download /> CSV
        </button>
        <button className="btn btn-primary" onClick={() => setCreating(true)}>
          <Plus /> New punch item
        </button>
      </div>

      <div className="panel punch-list">
        {visible.length === 0 ? (
          <div className="empty">
            <h3>{r.punch.length === 0 ? 'No punch items' : 'Nothing matches'}</h3>
            <p>{r.punch.length === 0 ? 'Failed protocol items and anything else that must be fixed go here. Failing an item offers to add it.' : 'Try another filter.'}</p>
          </div>
        ) : (
          visible.map((p) => {
            const overdue = isOverdue(p)
            return (
              <div key={p.id} className="punch-row" data-closed={p.status === 'closed'} onClick={() => setEditing(p.id)} role="button" tabIndex={0} onKeyDown={(e) => e.target === e.currentTarget && e.key === 'Enter' && setEditing(p.id)}>
                <span className="mono muted p-code">{punchCode(p.number)}</span>
                <SevBadge severity={p.severity} />
                <div className="p-main" style={{ minWidth: 0 }}>
                  <div className="punch-title">{p.title}</div>
                  <div className="punch-sub">
                    <span>{p.category}</span>
                    {p.testItemId && codes.get(p.testItemId) && <span className="mono">{codes.get(p.testItemId)}</span>}
                    {p.origin && <span className="tag">{p.origin}</span>}
                    {p.photoIds.length > 0 && <span>{p.photoIds.length} photo{p.photoIds.length > 1 ? 's' : ''}</span>}
                  </div>
                </div>
                <div className="p-owner" style={{ fontSize: 'var(--fs-sm)', minWidth: 0 }}>
                  <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.owner || <span className="muted">No owner</span>}</div>
                  <div className="hint">{p.responsible}</div>
                </div>
                <div className={`p-due num ${overdue ? 'overdue' : 'muted'}`} style={{ fontSize: 'var(--fs-sm)' }}>
                  {p.status === 'closed' ? `Closed ${fmtDate(p.closedAt)}` : p.due ? `${overdue ? 'Overdue ' : 'Due '}${fmtDate(p.due)}` : 'No due date'}
                </div>
                <div className="p-status" onClick={(e) => e.stopPropagation()}>
                  <select
                    className="select input-sm"
                    aria-label={`Status of ${punchCode(p.number)}`}
                    value={p.status}
                    onChange={(e) => updatePunch(r.id, p.id, { status: e.target.value as PunchStatus })}
                  >
                    {(Object.keys(STATUS_LABEL) as PunchStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                  </select>
                </div>
              </div>
            )
          })
        )}
      </div>

      {creating && <PunchDialog r={r} onClose={() => setCreating(false)} />}
      {editingItem && <PunchDialog r={r} item={editingItem} onClose={() => setEditing(undefined)} />}
    </div>
  )
}

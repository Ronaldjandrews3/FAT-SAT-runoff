import { useState } from 'react'
import { ClipboardCheck, Download, Ellipsis, FileText, Gauge, LayoutGrid, ListChecks, Lock, MapPin, PenLine, Pencil, Timer, Trash } from 'lucide-react'
import type { Runoff, Targets } from '../lib/types'
import { failsWithoutPunch, isLocked, protocolCounts, punchCounts, runoffPhase } from '../lib/readiness'
import { fmtDateTime } from '../lib/format'
import { useRunoff, useStore } from '../store/store'
import { updateDetails } from '../store/actions'
import { navigate, runoffPath, type Tab } from '../router'
import { CellFields, TargetFields } from '../components/DetailsForm'
import { Confirm, Dialog, Field, KindBadge, Menu, PhasePill } from '../components/ui'
import { toast } from '../components/toast'
import { exportRunoff, startSat } from '../store/commands'
import { Overview } from './Overview'
import { Protocol } from './Protocol'
import { Study } from './Study'
import { PunchList } from './PunchList'
import { Signoff } from './Signoff'
import { Report } from './Report'

export function EditDetails({ r, onClose }: { r: Runoff; onClose: () => void }) {
  const [cell, setCell] = useState(r.cell)
  const [targets, setTargets] = useState<Targets>(r.targets)
  const [date, setDate] = useState(r.scheduledDate ?? '')
  const [showErrors, setShowErrors] = useState(false)
  return (
    <Dialog
      title="Cell details and targets"
      description="Changing a target updates the limits on the performance items."
      onClose={onClose}
      wide
      footer={
        <>
          <button className="btn" onClick={onClose}>Cancel</button>
          <button
            className="btn btn-primary"
            onClick={() => {
              if (!cell.cellName.trim()) return setShowErrors(true)
              updateDetails(r.id, { ...cell, cellName: cell.cellName.trim() }, targets, date || undefined)
              toast('Details saved')
              onClose()
            }}
          >
            Save details
          </button>
        </>
      }
    >
      <CellFields value={cell} onChange={setCell} showErrors={showErrors} />
      <div className="form-grid">
        <Field label={`${r.kind} date`}>
          <input id="edit-date" className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
      </div>
      <div className="label" style={{ marginTop: 6 }}>Performance targets</div>
      <TargetFields value={targets} onChange={setTargets} />
    </Dialog>
  )
}

const TAB_META: Record<Tab, { label: string; icon: typeof LayoutGrid }> = {
  overview: { label: 'Overview', icon: LayoutGrid },
  protocol: { label: 'Protocol', icon: ListChecks },
  study: { label: 'Cycle study', icon: Timer },
  punch: { label: 'Punch list', icon: ClipboardCheck },
  signoff: { label: 'Sign-off', icon: PenLine },
  report: { label: 'Report', icon: FileText },
}

export function Workspace({ id, tab, focus }: { id: string; tab: Tab; focus?: string }) {
  const r = useRunoff(id)
  const sat = useStore((s) => s.runoffs.find((x) => x.sourceId === id))
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)

  if (!r) {
    return (
      <div className="panel empty">
        <h3>Runoff not found</h3>
        <p>It may have been deleted on this device. Runoffs live in this browser; import the exported file to open it here.</p>
        <button className="btn" onClick={() => navigate('/')}>Back to runoffs</button>
      </div>
    )
  }

  const counts = protocolCounts(r)
  const punch = punchCounts(r.punch)
  const untracked = failsWithoutPunch(r).length
  const locked = isLocked(r)
  const sub = [r.cell.customer, r.cell.site, r.cell.projectNo && `Project ${r.cell.projectNo}`].filter(Boolean).join(' · ')

  const badge: Partial<Record<Tab, { n: number; alert?: boolean }>> = {
    protocol: { n: counts.pending },
    punch: { n: punch.open, alert: punch.A > 0 },
  }

  return (
    <>
      <div className="runoff-head">
        <div className="grow">
          <div className="row-wrap" style={{ marginBottom: 6 }}>
            <KindBadge kind={r.kind} large />
            <PhasePill phase={runoffPhase(r)} />
            {r.example && <span className="tag tag-example">Example</span>}
          </div>
          <h1>{r.cell.cellName}</h1>
          {sub && <p className="sub">{sub}</p>}
        </div>
        <div className="row-wrap">
          {!locked && (
            <button className="btn" onClick={() => setEditing(true)}>
              <Pencil /> Details
            </button>
          )}
          <Menu
            label="More actions"
            trigger={<Ellipsis />}
            items={[
              { label: 'Export file', icon: <Download />, onSelect: () => void exportRunoff(r) },
              ...(r.kind === 'FAT'
                ? [sat
                  ? { label: 'Open the SAT', icon: <MapPin />, onSelect: () => navigate(runoffPath(sat.id)) }
                  : { label: 'Start SAT from this FAT', icon: <MapPin />, onSelect: () => startSat(r) }]
                : []),
              ...(r.sourceId ? [{ label: 'Open the FAT', icon: <Gauge />, onSelect: () => navigate(runoffPath(r.sourceId!)) }] : []),
              { label: 'Delete runoff', icon: <Trash />, onSelect: () => setDeleting(true), danger: true, divider: true },
            ]}
          />
        </div>
      </div>

      {locked && (
        <div className="lock-banner">
          <Lock />
          <span className="grow">
            Signed off {fmtDateTime(r.signoff.lockedAt)}. The protocol and cycle study are locked. Punch items can still be worked and closed.
          </span>
          <button className="btn btn-sm" onClick={() => navigate(runoffPath(r.id, 'signoff'))}>View sign-off</button>
        </div>
      )}

      <nav className="tabs" role="tablist" aria-label="Runoff sections">
        {(Object.keys(TAB_META) as Tab[]).map((t) => {
          const { label, icon: Icon } = TAB_META[t]
          const b = badge[t]
          return (
            <button key={t} className="tab" role="tab" aria-selected={tab === t} onClick={() => navigate(runoffPath(r.id, t))}>
              <Icon />
              {label}
              {b && b.n > 0 && <span className={`count${b.alert ? ' count-alert' : ''}`}>{b.n}</span>}
              {t === 'signoff' && !locked && untracked > 0 && <span className="count count-alert" title="Failed items not on the punch list">!</span>}
            </button>
          )
        })}
      </nav>

      {tab === 'overview' && <Overview r={r} onEdit={locked ? undefined : () => setEditing(true)} />}
      {tab === 'protocol' && <Protocol r={r} focus={focus} />}
      {tab === 'study' && <Study r={r} />}
      {tab === 'punch' && <PunchList r={r} />}
      {tab === 'signoff' && <Signoff r={r} />}
      {tab === 'report' && <Report r={r} />}

      {editing && !locked && <EditDetails r={r} onClose={() => setEditing(false)} />}
      {deleting && (
        <Confirm
          title="Delete this runoff?"
          body={`${r.kind} for ${r.cell.cellName} will be deleted from this device, including its punch list, cycle study and signatures.`}
          confirmLabel="Delete runoff"
          danger
          onConfirm={() => {
            const copy = r
            useStore.getState().remove(r.id)
            navigate('/')
            toast('Runoff deleted', { label: 'Undo', run: () => useStore.getState().add(copy) })
          }}
          onClose={() => setDeleting(false)}
        />
      )}
    </>
  )
}

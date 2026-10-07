import { useState } from 'react'
import { Trash } from 'lucide-react'
import type { PunchCategory, PunchItem, PunchStatus, Responsible, Runoff, Severity } from '../lib/types'
import { allItems } from '../lib/readiness'
import { punchCode } from '../lib/format'
import { addPunch, removePunch, updatePunch } from '../store/actions'
import { CATEGORIES, RESPONSIBLE, SEVERITY_TEXT, STATUS_LABEL } from '../lib/labels'
import { Dialog, Field } from './ui'
import { toast } from './toast'
import { Photos } from './Photos'


const SECTION_CATEGORY: Record<string, PunchCategory> = {
  SAF: 'Safety', MEC: 'Mechanical', ELE: 'Electrical', HMI: 'Controls', INT: 'Controls', ROB: 'Robot', VIS: 'Controls',
  PRF: 'Performance', DOC: 'Documentation', TRN: 'Documentation', INS: 'Mechanical', FUN: 'Controls', SHP: 'Other',
}

interface Props {
  r: Runoff
  /** Existing item to edit. Omit to create a new one. */
  item?: PunchItem
  /** Pre-fills a new item from a failed protocol item. */
  fromTestItemId?: string
  onClose: () => void
}

export function PunchDialog({ r, item, fromTestItemId, onClose }: Props) {
  const testItems = allItems(r.sections)
  const source = testItems.find((i) => i.id === fromTestItemId)
  const sourceSection = r.sections.find((s) => s.items.some((i) => i.id === fromTestItemId))

  const [title, setTitle] = useState(item?.title ?? (source ? source.title : ''))
  const [detail, setDetail] = useState(item?.detail ?? (source?.notes || ''))
  const [severity, setSeverity] = useState<Severity>(item?.severity ?? (sourceSection?.code === 'SAF' ? 'A' : 'B'))
  const [category, setCategory] = useState<PunchCategory>(item?.category ?? SECTION_CATEGORY[sourceSection?.code ?? ''] ?? 'Other')
  const [responsible, setResponsible] = useState<Responsible>(item?.responsible ?? 'Integrator')
  const [owner, setOwner] = useState(item?.owner ?? '')
  const [due, setDue] = useState(item?.due ?? '')
  const [status, setStatus] = useState<PunchStatus>(item?.status ?? 'open')
  const [testItemId, setTestItemId] = useState(item?.testItemId ?? fromTestItemId ?? '')
  const [resolution, setResolution] = useState(item?.resolution ?? '')
  const [confirmDelete, setConfirmDelete] = useState(false)

  const forcedA = category === 'Safety' && severity !== 'A'

  function save() {
    if (!title.trim()) return
    const data = {
      title: title.trim(), detail: detail.trim(), severity, category, responsible, owner: owner.trim(),
      due: due || undefined, testItemId: testItemId || undefined, resolution: resolution.trim() || undefined,
    }
    if (item) {
      updatePunch(r.id, item.id, { ...data, status })
      toast(`${punchCode(item.number)} saved`)
    } else {
      addPunch(r.id, { ...data, status })
      toast('Punch item added')
    }
    onClose()
  }

  return (
    <Dialog
      title={item ? `${punchCode(item.number)} · Punch item` : 'New punch item'}
      description={item?.origin ? `Carried over from ${item.origin}.` : source ? `From failed item ${source.code}.` : 'A defect or open action that must be resolved.'}
      onClose={onClose}
      wide
      footer={
        <>
          {item && (
            confirmDelete ? (
              <button className="btn btn-danger-solid" onClick={() => { removePunch(r.id, item.id); toast(`${punchCode(item.number)} deleted`); onClose() }}>Confirm delete</button>
            ) : (
              <button className="btn btn-danger" onClick={() => setConfirmDelete(true)}><Trash /> Delete</button>
            )
          )}
          <span className="spacer" />
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={save} disabled={!title.trim()}>{item ? 'Save' : 'Add punch item'}</button>
        </>
      }
    >
      <Field label="What is wrong">
        <input id="punch-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Light curtain muting window too long" />
      </Field>
      <Field label="Detail and required action">
        <textarea id="punch-detail" className="textarea" value={detail} onChange={(e) => setDetail(e.target.value)} placeholder="What was observed, and what fixes it" />
      </Field>

      <div className="stack" style={{ gap: 8 }}>
        <span className="field-label">Severity</span>
        <div className="seg" role="radiogroup" aria-label="Severity" style={{ alignSelf: 'flex-start' }}>
          {(['A', 'B', 'C'] as const).map((s) => (
            <button key={s} role="radio" aria-checked={severity === s} aria-pressed={severity === s} onClick={() => setSeverity(s)}>
              <span className={`sev sev-${s}`} style={{ width: 18, height: 18, fontSize: '0.75rem', marginRight: 6 }}>{s}</span>
              {s === 'A' ? 'Blocks acceptance' : s === 'B' ? 'Fix before SAT' : 'Minor'}
            </button>
          ))}
        </div>
        <p className="hint">{SEVERITY_TEXT[severity]}</p>
        {forcedA && <p className="error-text">Safety findings are normally severity A.</p>}
      </div>

      <div className="form-grid">
        <Field label="Category">
          <select id="punch-category" className="select" value={category} onChange={(e) => setCategory(e.target.value as PunchCategory)}>
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </Field>
        <Field label="Responsible">
          <select id="punch-responsible" className="select" value={responsible} onChange={(e) => setResponsible(e.target.value as Responsible)}>
            {RESPONSIBLE.map((c) => <option key={c}>{c}</option>)}
          </select>
        </Field>
        <Field label="Owner">
          <input id="punch-owner" className="input" value={owner} onChange={(e) => setOwner(e.target.value)} placeholder="Name or team" />
        </Field>
        <Field label="Due">
          <input id="punch-due" className="input" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
        </Field>
        <Field label="Status">
          <select id="punch-status" className="select" value={status} onChange={(e) => setStatus(e.target.value as PunchStatus)}>
            {(Object.keys(STATUS_LABEL) as PunchStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </select>
        </Field>
        <Field label="Protocol item">
          <select id="punch-test" className="select" value={testItemId} onChange={(e) => setTestItemId(e.target.value)}>
            <option value="">None</option>
            {testItems.map((i) => <option key={i.id} value={i.id}>{i.code} · {i.title}</option>)}
          </select>
        </Field>
      </div>

      {(status === 'closed' || status === 'verify' || item?.resolution) && (
        <Field label="Resolution">
          <textarea id="punch-resolution" className="textarea" value={resolution} onChange={(e) => setResolution(e.target.value)} placeholder="What was done and how it was verified" />
        </Field>
      )}

      {item && (
        <div className="stack" style={{ gap: 8 }}>
          <span className="field-label">Photos</span>
          <Photos runoffId={r.id} target={{ kind: 'punch', id: item.id }} photoIds={item.photoIds} />
        </div>
      )}
    </Dialog>
  )
}

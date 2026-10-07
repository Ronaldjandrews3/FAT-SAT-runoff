import { useEffect, useMemo, useRef, useState } from 'react'
import { Ban, Check, Plus, Trash, X } from 'lucide-react'
import type { ItemStatus, Runoff, Section, TestItem } from '../lib/types'
import { countItems, isLocked } from '../lib/readiness'
import { metricValue, studyResult, withinLimits } from '../lib/stats'
import { fmtDateTime, fmtTrim, punchCode } from '../lib/format'
import { addItem, addSection, removeItem, setItemStatus, setMeasuredValue, updateItem } from '../store/actions'
import { navigate, runoffPath } from '../router'
import { Photos } from '../components/Photos'
import { PunchDialog } from '../components/PunchDialog'
import { Dialog, Field, ResultBar, SevBadge } from '../components/ui'

type Filter = 'all' | 'pending' | 'fail'

function limitText(m: NonNullable<TestItem['measure']>): string {
  const { min, max, unit } = m
  if (min !== undefined && max !== undefined) return `${fmtTrim(min)}–${fmtTrim(max)} ${unit}`
  if (max !== undefined) return `≤ ${fmtTrim(max)} ${unit}`
  if (min !== undefined) return `≥ ${fmtTrim(min)} ${unit}`
  return unit
}

function useWitness(runoffId: string): [string, (v: string) => void] {
  const key = `cell-runoff:witness:${runoffId}`
  const [v, setV] = useState(() => {
    try {
      return localStorage.getItem(key) ?? ''
    } catch {
      return ''
    }
  })
  return [
    v,
    (next: string) => {
      setV(next)
      try {
        localStorage.setItem(key, next)
      } catch {
        /* per-visit only */
      }
    },
  ]
}

/** Text that saves on blur. Re-key it on the stored value so outside changes replace the draft. */
function CommitText({ value, onCommit, disabled, placeholder, id }: { value: string; onCommit: (v: string) => void; disabled?: boolean; placeholder?: string; id: string }) {
  const [draft, setDraft] = useState(value)
  return (
    <textarea
      id={id}
      className="textarea"
      value={draft}
      disabled={disabled}
      placeholder={placeholder}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => draft !== value && onCommit(draft)}
    />
  )
}

/**
 * A study figure stored at 3 decimals, rounded toward failing so a value just outside the
 * limit (84.996% against ≥ 85%) never rounds into a pass that the Study tab and report show as a miss.
 */
function studyValue(v: number, m: NonNullable<TestItem['measure']>): number {
  if (m.max !== undefined) return Math.ceil(v * 1000 - 1e-9) / 1000
  if (m.min !== undefined) return Math.floor(v * 1000 + 1e-9) / 1000
  return Math.round(v * 1000) / 1000
}

function MeasureInput({ r, item, disabled, witness }: { r: Runoff; item: TestItem; disabled: boolean; witness: string }) {
  const m = item.measure!
  const [draft, setDraft] = useState(m.value === null || m.value === undefined ? '' : String(m.value))
  const commit = () => {
    const v = draft.trim() === '' ? null : Number(draft)
    if (v !== null && !Number.isFinite(v)) return
    if (v !== (m.value ?? null)) setMeasuredValue(r.id, item.id, v, witness || undefined)
  }
  const fromStudy = item.metric ? metricValue(studyResult(r.study, r.targets), item.metric) : null
  return (
    <div className="stack" style={{ gap: 6 }}>
      <span className="field-label">Measured value</span>
      <div className="row-wrap">
        <div className="input-unit" style={{ width: 170 }}>
          <input
            id={`m-${item.id}`}
            className="input"
            type="number"
            inputMode="decimal"
            step="any"
            value={draft}
            disabled={disabled}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          />
          <span>{m.unit}</span>
        </div>
        <span className="limits">Limit {limitText(m)}</span>
      </div>
      {fromStudy !== null && !disabled && (
        <button className="btn btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => setMeasuredValue(r.id, item.id, studyValue(fromStudy, m), witness || undefined)}>
          Use cycle study result ({fmtTrim(studyValue(fromStudy, m), 3)} {m.unit})
        </button>
      )}
      {(m.min !== undefined || m.max !== undefined) && <small className="hint">The result follows the value when it is inside or outside the limit. You can still override it.</small>}
    </div>
  )
}

interface ItemProps {
  r: Runoff
  item: TestItem
  active: boolean
  open: boolean
  locked: boolean
  witness: string
  onActivate: () => void
  onToggle: () => void
  onPunch: () => void
}

function Item({ r, item, active, open, locked, witness, onActivate, onToggle, onPunch }: ItemProps) {
  const linked = r.punch.filter((p) => p.testItemId === item.id)
  const m = item.measure
  const hasValue = m && m.value !== null && m.value !== undefined
  const out = hasValue && !withinLimits(m.value as number, m.min, m.max)

  // The status when the press began. Typing a value and then clicking Pass blurs the input first,
  // which already records a pass; toggling against that would reset the item to pending.
  const pressed = useRef<ItemStatus | undefined>(undefined)
  const set = (s: ItemStatus) => {
    const current = pressed.current ?? item.status
    pressed.current = undefined
    setItemStatus(r.id, item.id, current === s ? 'pending' : s, current === s ? undefined : witness || undefined)
  }

  return (
    <div className="item" data-status={item.status} data-active={active} id={`item-${item.id}`} onFocusCapture={onActivate} onMouseDown={onActivate}>
      <div className="item-row">
        <span className="item-code">{item.code}</span>
        <button className="item-main" onClick={onToggle} aria-expanded={open}>
          <span className="item-title">{item.title}</span>
          <span className="item-sub">
            {hasValue && <span className={`measured${out ? ' out' : ''}`}>{fmtTrim(m.value, 3)} {m.unit}</span>}
            {m && !hasValue && <span className="limits">{limitText(m)}</span>}
            {item.status !== 'pending' && item.executedAt && <span>{item.witness ? `${item.witness} · ` : ''}{fmtDateTime(item.executedAt)}</span>}
            {item.notes && <span>Note</span>}
            {item.photoIds.length > 0 && <span>{item.photoIds.length} photo{item.photoIds.length > 1 ? 's' : ''}</span>}
            {linked.map((p) => (
              <span key={p.id} className="punch-link"><SevBadge severity={p.severity} /> {punchCode(p.number)}</span>
            ))}
            {item.status === 'fail' && linked.length === 0 && <span style={{ color: 'var(--fail-text)', fontWeight: 600 }}>Needs a punch item</span>}
          </span>
        </button>
        <div className="result" role="group" aria-label={`Result for ${item.code}`} onPointerDown={() => (pressed.current = item.status)}>
          <button onClick={() => set('pass')} data-on={item.status === 'pass' ? 'pass' : undefined} aria-pressed={item.status === 'pass'} disabled={locked} title="Pass (P)">
            <Check /> Pass
          </button>
          <button onClick={() => set('fail')} data-on={item.status === 'fail' ? 'fail' : undefined} aria-pressed={item.status === 'fail'} disabled={locked} title="Fail (F)">
            <X /> Fail
          </button>
          <button onClick={() => set('na')} data-on={item.status === 'na' ? 'na' : undefined} aria-pressed={item.status === 'na'} disabled={locked} title="Not applicable (N)">
            <Ban /> N/A
          </button>
        </div>
      </div>

      {(open || (item.status === 'fail' && linked.length === 0)) && (
        <div className="item-detail">
          {item.status === 'fail' && linked.length === 0 && (
            <div className="fail-callout full">
              <span className="grow">Failed items must be on the punch list before sign-off.</span>
              <button className="btn btn-sm btn-danger-solid" onClick={onPunch} disabled={locked}>Add to punch list</button>
            </div>
          )}
          {open && (
            <>
              {(item.procedure || item.acceptance) && (
                <>
                  {item.procedure && (
                    <dl><dt className="field-label">Procedure</dt><dd>{item.procedure}</dd></dl>
                  )}
                  {item.acceptance && (
                    <dl><dt className="field-label">Acceptance criteria</dt><dd>{item.acceptance}</dd></dl>
                  )}
                </>
              )}
              {m && <div className="full"><MeasureInput key={String(m.value)} r={r} item={item} disabled={locked} witness={witness} /></div>}
              <div className="full">
                <Field label="Notes">
                  <CommitText key={item.notes} id={`n-${item.id}`} value={item.notes} disabled={locked} placeholder="Observations, readings, revision numbers" onCommit={(notes) => updateItem(r.id, item.id, { notes })} />
                </Field>
              </div>
              <div className="full stack" style={{ gap: 6 }}>
                <span className="field-label">Photos</span>
                <Photos runoffId={r.id} target={{ kind: 'item', id: item.id }} photoIds={item.photoIds} readOnly={locked} />
              </div>
              <div className="full row-wrap">
                {item.status === 'fail' && linked.length > 0 && (
                  <button className="btn btn-sm" onClick={onPunch} disabled={locked}><Plus /> Another punch item</button>
                )}
                {linked.map((p) => (
                  <button key={p.id} className="btn btn-sm" onClick={() => navigate(runoffPath(r.id, 'punch'))}>
                    <SevBadge severity={p.severity} /> {punchCode(p.number)}: {p.title}
                  </button>
                ))}
                <span className="spacer" />
                {item.custom && !locked && (
                  <button className="btn btn-sm btn-danger" onClick={() => removeItem(r.id, item.id)}><Trash /> Remove item</button>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}

function AddItemInline({ runoffId, section }: { runoffId: string; section: Section }) {
  const [title, setTitle] = useState('')
  const [open, setOpen] = useState(false)
  if (!open) {
    return (
      <button className="btn btn-ghost btn-sm" style={{ alignSelf: 'flex-start', marginTop: 8 }} onClick={() => setOpen(true)}>
        <Plus /> Add item to {section.title}
      </button>
    )
  }
  return (
    <form
      className="row"
      style={{ marginTop: 8 }}
      onSubmit={(e) => {
        e.preventDefault()
        if (!title.trim()) return
        addItem(runoffId, section.id, title.trim())
        setTitle('')
      }}
    >
      <input id={`add-${section.id}`} autoFocus className="input input-sm grow" placeholder="Describe the check" value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && setOpen(false)} />
      <button type="submit" className="btn btn-sm btn-primary" disabled={!title.trim()}>Add</button>
      <button type="button" className="btn btn-sm btn-ghost" onClick={() => setOpen(false)}>Done</button>
    </form>
  )
}

function AddSectionDialog({ runoffId, onClose }: { runoffId: string; onClose: () => void }) {
  const [title, setTitle] = useState('')
  const [code, setCode] = useState('')
  const save = () => {
    if (!title.trim()) return
    const c = code.trim() || title.replace(/[^A-Za-z]/g, '').slice(0, 3) || 'CUS'
    addSection(runoffId, title.trim(), c)
    onClose()
  }
  return (
    <Dialog
      title="Add section"
      description="For checks specific to this cell or contract."
      onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn-primary" onClick={save} disabled={!title.trim()}>Add section</button></>}
    >
      <form className="stack" onSubmit={(e) => { e.preventDefault(); save() }}>
        <Field label="Section name"><input id="sec-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Customer-specific requirements" /></Field>
        <Field label="Code" hint="2–4 letters, used in item codes like CUS-01."><input id="sec-code" className="input" value={code} maxLength={4} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="CUS" /></Field>
        <button type="submit" hidden />
      </form>
    </Dialog>
  )
}

export function Protocol({ r, focus }: { r: Runoff; focus?: string }) {
  const locked = isLocked(r)
  const [filter, setFilter] = useState<Filter>('all')
  const [openIds, setOpenIds] = useState<Set<string>>(new Set())
  const [activeId, setActiveId] = useState<string>()
  const [currentSection, setCurrentSection] = useState<string | undefined>(focus ?? r.sections[0]?.id)
  const [punchFor, setPunchFor] = useState<string>()
  const [addingSection, setAddingSection] = useState(false)
  const [witness, setWitness] = useWitness(r.id)

  const visibleSections = useMemo(
    () =>
      r.sections
        .map((s) => ({ ...s, items: s.items.filter((i) => filter === 'all' || i.status === filter) }))
        .filter((s) => filter === 'all' || s.items.length > 0),
    [r.sections, filter],
  )
  const flat = useMemo(() => visibleSections.flatMap((s) => s.items), [visibleSections])

  useEffect(() => {
    if (!focus) return
    document.getElementById(`sec-${focus}`)?.scrollIntoView({ block: 'start' })
  }, [focus])

  // Keyboard execution: J/K or arrows to move, P / F / N to record, Enter to open details.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t.closest('input, textarea, select, [role=dialog]') || e.metaKey || e.ctrlKey || e.altKey) return
      const idx = flat.findIndex((i) => i.id === activeId)
      const move = (d: number) => {
        const next = flat[Math.min(flat.length - 1, Math.max(0, idx + d))]
        if (!next) return
        setActiveId(next.id)
        document.getElementById(`item-${next.id}`)?.scrollIntoView({ block: 'nearest' })
      }
      const key = e.key.toLowerCase()
      if (key === 'j' || e.key === 'ArrowDown') { e.preventDefault(); move(idx < 0 ? 0 : 1) }
      else if (key === 'k' || e.key === 'ArrowUp') { e.preventDefault(); move(idx < 0 ? 0 : -1) }
      else if (idx >= 0 && !locked && (key === 'p' || key === 'f' || key === 'n')) {
        const item = flat[idx]
        const status: ItemStatus = key === 'p' ? 'pass' : key === 'f' ? 'fail' : 'na'
        setItemStatus(r.id, item.id, item.status === status ? 'pending' : status, witness || undefined)
        if (status === 'pass' || status === 'na') move(1)
      } else if (idx >= 0 && e.key === 'Enter' && !t.closest('button, a, [role=button], [role=menuitem]')) {
        const id = flat[idx].id
        setOpenIds((s) => {
          const n = new Set(s)
          if (n.has(id)) n.delete(id)
          else n.add(id)
          return n
        })
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [flat, activeId, locked, r.id, witness])

  // Highlight the section being read as the list scrolls.
  useEffect(() => {
    const onScroll = () => {
      const offset = 140
      let current: string | undefined
      for (const s of visibleSections) {
        const el = document.getElementById(`sec-${s.id}`)
        if (el && el.getBoundingClientRect().top - offset <= 0) current = s.id
      }
      setCurrentSection(current ?? visibleSections[0]?.id)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [visibleSections])

  const jump = (id: string) => {
    setCurrentSection(id)
    document.getElementById(`sec-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const toggle = (id: string) =>
    setOpenIds((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })

  return (
    <div className="protocol">
      <nav className="section-nav" aria-label="Protocol sections">
        {r.sections.map((s) => {
          const c = countItems(s.items)
          return (
            <button key={s.id} onClick={() => jump(s.id)} aria-current={currentSection === s.id}>
              <span className="name">{s.title}</span>
              <span className="frac">{c.executed}/{c.total}</span>
              <ResultBar counts={c} />
            </button>
          )
        })}
        {!locked && (
          <button onClick={() => setAddingSection(true)} style={{ color: 'var(--ink-3)' }}>
            <span className="name"><Plus size={14} style={{ verticalAlign: '-2px' }} /> Add section</span>
          </button>
        )}
      </nav>

      <div style={{ minWidth: 0 }}>
        <div className="filters">
          <div className="seg" role="group" aria-label="Show">
            {([['all', 'All'], ['pending', 'Pending'], ['fail', 'Failed']] as const).map(([k, label]) => (
              <button key={k} aria-pressed={filter === k} onClick={() => setFilter(k)}>{label}</button>
            ))}
          </div>
          <select className="select section-select input-sm" style={{ width: 'auto', flex: '1 1 160px' }} aria-label="Jump to section" value={currentSection} onChange={(e) => jump(e.target.value)}>
            {r.sections.map((s) => <option key={s.id} value={s.id}>{s.code} · {s.title}</option>)}
          </select>
          <span className="spacer" />
          <label className="row" style={{ gap: 8 }}>
            <span className="field-label">Witness</span>
            <input id="witness" className="input input-sm" style={{ width: 96, textTransform: 'uppercase' }} maxLength={4} placeholder="Initials" value={witness} onChange={(e) => setWitness(e.target.value.toUpperCase())} disabled={locked} />
          </label>
        </div>

        {visibleSections.length === 0 && (
          <div className="panel empty">
            <h3>{filter === 'fail' ? 'No failed items' : 'Nothing pending'}</h3>
            <p>{filter === 'fail' ? 'Every executed item has passed or is not applicable.' : 'Every item has a result. Check the sign-off tab for what is left.'}</p>
          </div>
        )}

        {visibleSections.map((s) => {
          const full = r.sections.find((x) => x.id === s.id)!
          const c = countItems(full.items)
          return (
            <section key={s.id} className="section-block" id={`sec-${s.id}`}>
              <div className="section-block-head">
                <h2>{s.title}</h2>
                <span className="mono muted">{s.code}</span>
                <span className="spacer" />
                <span className="muted num" style={{ fontSize: 'var(--fs-sm)' }}>
                  {c.executed}/{c.total}
                  {c.fail > 0 && <span style={{ color: 'var(--fail-text)', fontWeight: 600 }}> · {c.fail} failed</span>}
                </span>
                {s.description && <p>{s.description}</p>}
              </div>
              {s.items.length > 0 ? (
                <div className="items">
                  {s.items.map((item) => (
                    <Item
                      key={item.id}
                      r={r}
                      item={item}
                      active={activeId === item.id}
                      open={openIds.has(item.id)}
                      locked={locked}
                      witness={witness}
                      onActivate={() => setActiveId(item.id)}
                      onToggle={() => toggle(item.id)}
                      onPunch={() => setPunchFor(item.id)}
                    />
                  ))}
                </div>
              ) : (
                <div className="panel empty" style={{ padding: 20 }}><p>No items in this section yet.</p></div>
              )}
              {!locked && filter === 'all' && <AddItemInline runoffId={r.id} section={full} />}
            </section>
          )
        })}

        <div className="shortcuts">
          <span><span className="kbd">J</span> <span className="kbd">K</span> move</span>
          <span><span className="kbd">P</span> pass</span>
          <span><span className="kbd">F</span> fail</span>
          <span><span className="kbd">N</span> N/A</span>
          <span><span className="kbd">Enter</span> details</span>
        </div>
      </div>

      {punchFor && <PunchDialog r={r} fromTestItemId={punchFor} onClose={() => setPunchFor(undefined)} />}
      {addingSection && <AddSectionDialog runoffId={r.id} onClose={() => setAddingSection(false)} />}
    </div>
  )
}

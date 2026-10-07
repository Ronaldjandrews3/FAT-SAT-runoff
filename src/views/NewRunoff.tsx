import { useState } from 'react'
import { Factory, MapPin } from 'lucide-react'
import type { CellInfo, RunoffKind, Targets } from '../lib/types'
import { LIBRARY } from '../lib/templates'
import { createRunoff, defaultSectionCodes, defaultTargets, emptyCell, idealThroughput } from '../lib/factory'
import { useStore } from '../store/store'
import { navigate, runoffPath } from '../router'
import { CellFields, TargetFields } from '../components/DetailsForm'
import { Field } from '../components/ui'
import { toast } from '../components/toast'

const KIND_COPY: Record<RunoffKind, { title: string; body: string; icon: typeof Factory }> = {
  FAT: {
    title: 'Factory acceptance test',
    body: 'At the integrator’s floor, before the cell ships. Proves build quality, safety, function and rate with the customer witnessing.',
    icon: Factory,
  },
  SAT: {
    title: 'Site acceptance test',
    body: 'On the customer’s floor after installation. Re-validates safety, ties the cell into the plant and proves production performance.',
    icon: MapPin,
  },
}

export function NewRunoff({ initialKind }: { initialKind?: RunoffKind }) {
  const [kind, setKind] = useState<RunoffKind>(initialKind ?? 'FAT')
  const [cell, setCell] = useState<CellInfo>(emptyCell)
  const [targets, setTargets] = useState<Targets>(defaultTargets)
  const [sections, setSections] = useState<Record<RunoffKind, string[]>>({ FAT: defaultSectionCodes('FAT'), SAT: defaultSectionCodes('SAT') })
  const [date, setDate] = useState('')
  const [showErrors, setShowErrors] = useState(false)

  const picked = sections[kind]
  const itemCount = LIBRARY[kind].filter((s) => picked.includes(s.code)).reduce((a, s) => a + s.items.length, 0)

  function onTargets(next: Targets) {
    // Keep throughput in step with cycle time until the engineer sets it deliberately.
    const followed = targets.throughput === idealThroughput(targets.cycleTime, targets.partsPerCycle) || targets.throughput === defaultTargets().throughput
    if (followed && (next.cycleTime !== targets.cycleTime || next.partsPerCycle !== targets.partsPerCycle)) {
      next = { ...next, throughput: idealThroughput(next.cycleTime, next.partsPerCycle) }
    }
    setTargets(next)
  }

  function toggle(code: string) {
    setSections((s) => ({ ...s, [kind]: s[kind].includes(code) ? s[kind].filter((c) => c !== code) : [...s[kind], code] }))
  }

  function create() {
    if (!cell.cellName.trim()) {
      setShowErrors(true)
      document.getElementById('cell-cellName')?.focus()
      return
    }
    if (picked.length === 0) {
      toast('Pick at least one protocol section.')
      return
    }
    const r = createRunoff({ kind, cell: { ...cell, cellName: cell.cellName.trim() }, targets, sectionCodes: picked, scheduledDate: date || undefined })
    useStore.getState().add(r)
    navigate(runoffPath(r.id, 'protocol'))
    toast(`${kind} created with ${itemCount} protocol items`)
  }

  return (
    <div className="wizard">
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div className="grow">
          <h1>New runoff</h1>
          <p>Set up the cell, its targets and the protocol. Everything can be edited later.</p>
        </div>
      </div>

      <section className="panel">
        <div className="panel-head"><h2>Test type</h2></div>
        <div className="panel-body">
          <div className="kind-choice" role="radiogroup" aria-label="Test type">
            {(['FAT', 'SAT'] as const).map((k) => {
              const Icon = KIND_COPY[k].icon
              return (
                <button key={k} className="kind-card" role="radio" aria-checked={kind === k} onClick={() => setKind(k)}>
                  <div className="row">
                    <span className={`kind kind-${k} kind-lg`}>{k}</span>
                    <span className="spacer" />
                    <Icon size={18} className="muted" />
                  </div>
                  <h3>{KIND_COPY[k].title}</h3>
                  <p>{KIND_COPY[k].body}</p>
                </button>
              )
            })}
          </div>
          {kind === 'SAT' && (
            <p className="hint" style={{ marginTop: 10 }}>
              Starting an SAT for a cell that already had a FAT here? Use “Start SAT from this FAT” on the FAT instead. It carries over the cell details, team and every open punch item.
            </p>
          )}
        </div>
      </section>

      <section className="panel">
        <div className="panel-head"><h2>Cell</h2></div>
        <div className="panel-body stack">
          <CellFields value={cell} onChange={setCell} showErrors={showErrors} />
          <div className="form-grid">
            <Field label={kind === 'FAT' ? 'FAT date' : 'SAT date'}>
              <input id="runoff-date" className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2>Performance targets</h2>
        </div>
        <div className="panel-body stack">
          <p className="hint">These set the acceptance limits for the performance items and the cycle study. Use the contract values.</p>
          <TargetFields value={targets} onChange={onTargets} />
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2>Protocol</h2>
          <span className="spacer" />
          <span className="muted num" style={{ fontSize: 'var(--fs-sm)' }}>{picked.length} sections · {itemCount} items</span>
        </div>
        <div className="panel-body stack">
          <div className="section-picks">
            {LIBRARY[kind].map((s) => (
              <label key={s.code} className="pick">
                <input type="checkbox" checked={picked.includes(s.code)} onChange={() => toggle(s.code)} />
                <b>{s.title} <span className="mono muted">{s.code}</span></b>
                <small>{s.items.length} items. {s.description}</small>
              </label>
            ))}
          </div>
          <p className="hint">You can add custom sections and items once the runoff is created.</p>
        </div>
      </section>

      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn btn-lg" onClick={() => navigate('/')}>Cancel</button>
        <button className="btn btn-primary btn-lg" onClick={create}>Create {kind}</button>
      </div>
    </div>
  )
}

import type { CellInfo, Targets } from '../lib/types'
import { idealThroughput } from '../lib/factory'
import { Field } from './ui'

const CELL_FIELDS: { key: keyof CellInfo; label: string; placeholder: string; wide?: boolean }[] = [
  { key: 'cellName', label: 'Cell name', placeholder: 'Robotic Weld Cell 3', wide: true },
  { key: 'cellId', label: 'Cell / asset ID', placeholder: 'WC-03' },
  { key: 'customer', label: 'Customer', placeholder: 'Company receiving the cell' },
  { key: 'site', label: 'Site', placeholder: 'City, state' },
  { key: 'integrator', label: 'Integrator', placeholder: 'Company building the cell' },
  { key: 'projectNo', label: 'Project no.', placeholder: 'BA-24117' },
  { key: 'poNo', label: 'PO no.', placeholder: '4500-88213' },
  { key: 'serialNo', label: 'Machine serial no.', placeholder: 'BA24117-01' },
  { key: 'robots', label: 'Robots and motion', placeholder: '2 × 6-axis robots, 2-axis positioner', wide: true },
  { key: 'controls', label: 'Controls platform', placeholder: 'Safety PLC, HMI', wide: true },
]

export function CellFields({ value, onChange, showErrors }: { value: CellInfo; onChange: (v: CellInfo) => void; showErrors?: boolean }) {
  return (
    <div className="form-grid">
      {CELL_FIELDS.map((f) => (
        <Field key={f.key} label={f.label} className={f.wide ? 'span-2' : undefined}>
          <input
            id={`cell-${f.key}`}
            className="input"
            value={value[f.key]}
            placeholder={f.placeholder}
            onChange={(e) => onChange({ ...value, [f.key]: e.target.value })}
            aria-invalid={showErrors && f.key === 'cellName' && !value.cellName.trim() ? true : undefined}
          />
          {showErrors && f.key === 'cellName' && !value.cellName.trim() && <small className="error-text">Give the cell a name so it can be found later.</small>}
        </Field>
      ))}
    </div>
  )
}

function NumberInput({ id, value, unit, step = 'any', onChange }: { id: string; value: number; unit: string; step?: string; onChange: (n: number) => void }) {
  return (
    <div className="input-unit">
      <input id={id} className="input" type="number" inputMode="decimal" min={0} step={step} value={Number.isFinite(value) ? value : ''} onChange={(e) => onChange(e.target.value === '' ? 0 : Number(e.target.value))} />
      <span>{unit}</span>
    </div>
  )
}

export function TargetFields({ value, onChange }: { value: Targets; onChange: (v: Targets) => void }) {
  const ideal = idealThroughput(value.cycleTime, value.partsPerCycle)
  const set = (patch: Partial<Targets>) => onChange({ ...value, ...patch })
  return (
    <div className="form-grid">
      <Field label="Target cycle time" hint="Per cycle, from the quote or spec.">
        <NumberInput id="t-cycle" value={value.cycleTime} unit="s" onChange={(cycleTime) => set({ cycleTime })} />
      </Field>
      <Field label="Parts per cycle">
        <NumberInput id="t-ppc" value={value.partsPerCycle} unit="pcs" step="1" onChange={(partsPerCycle) => set({ partsPerCycle })} />
      </Field>
      <Field label="Target throughput" hint={ideal ? `Ideal at target cycle time: ${ideal} PPH` : undefined}>
        <NumberInput id="t-pph" value={value.throughput} unit="PPH" onChange={(throughput) => set({ throughput })} />
      </Field>
      <Field label="Run-at-rate window">
        <NumberInput id="t-run" value={value.runMinutes} unit="min" step="1" onChange={(runMinutes) => set({ runMinutes })} />
      </Field>
      <Field label="Availability">
        <NumberInput id="t-avail" value={value.availability} unit="%" onChange={(availability) => set({ availability })} />
      </Field>
      <Field label="First-pass yield">
        <NumberInput id="t-fpy" value={value.fpy} unit="%" onChange={(fpy) => set({ fpy })} />
      </Field>
      <Field label="OEE">
        <NumberInput id="t-oee" value={value.oee} unit="%" onChange={(oee) => set({ oee })} />
      </Field>
    </div>
  )
}

import { useState } from 'react'
import { Download, Printer } from 'lucide-react'
import type { ItemStatus, Runoff } from '../lib/types'
import { PHASE_LABEL, allItems, protocolCounts, punchCounts, runoffPhase } from '../lib/readiness'
import { studyResult } from '../lib/stats'
import { protocolCsv, punchCsv } from '../lib/csv'
import { fileSlug } from '../lib/transfer'
import { fmtDate, fmtDateTime, fmtNum, fmtTrim, punchCode } from '../lib/format'
import { CycleChart } from '../components/CycleChart'
import { OverrunSummary } from '../components/CycleReview'
import { cycleOverruns } from '../lib/overruns'
import { PhotoImg } from '../components/Photos'
import { STATUS_LABEL } from '../lib/labels'
import { CAN_SAVE_FILES, saveText } from '../components/save'
import { exportRunoff } from '../store/commands'
import { Nameplate } from './Overview'

const RESULT_WORD: Record<ItemStatus, string> = { pass: 'Pass', fail: 'Fail', na: 'N/A', pending: 'Pending' }

const trim = fmtTrim

function Stamp({ r }: { r: Runoff }) {
  const phase = runoffPhase(r)
  const cls = phase === 'accepted' || phase === 'accepted-exceptions' ? 'stamp-pass' : phase === 'rejected' ? 'stamp-fail' : 'stamp-open'
  return (
    <div className={`stamp ${cls}`}>
      {r.signoff.lockedAt ? PHASE_LABEL[phase] : 'Not signed off'}
      <small>{r.signoff.lockedAt ? fmtDate(r.signoff.lockedAt) : PHASE_LABEL[phase]}</small>
    </div>
  )
}

export function Report({ r }: { r: Runoff }) {
  const [generatedAt] = useState(() => new Date().toISOString())
  const counts = protocolCounts(r)
  const punch = punchCounts(r.punch)
  const result = studyResult(r.study, r.targets)
  const s = result.stats
  const codes = new Map(allItems(r.sections).map((i) => [i.id, i.code]))
  const title = r.kind === 'FAT' ? 'Factory Acceptance Test' : 'Site Acceptance Test'

  const perfRows: [string, string, string, boolean | null][] = s
    ? [
        ['Mean cycle time', `${trim(s.mean)} s`, `≤ ${trim(r.targets.cycleTime)} s`, s.mean <= r.targets.cycleTime],
        ['Throughput', `${fmtNum(result.throughput, 0)} PPH`, `≥ ${fmtNum(r.targets.throughput, 0)} PPH`, (result.throughput ?? 0) >= r.targets.throughput],
        ['Availability', `${fmtNum(result.availability, 1)}%`, `≥ ${trim(r.targets.availability, 1)}%`, (result.availability ?? 0) >= r.targets.availability],
        ['First-pass yield', `${fmtNum(result.fpy, 1)}%`, `≥ ${trim(r.targets.fpy, 1)}%`, (result.fpy ?? 0) >= r.targets.fpy],
        ['OEE', `${fmtNum(result.oee, 1)}%`, `≥ ${trim(r.targets.oee, 1)}%`, (result.oee ?? 0) >= r.targets.oee],
      ]
    : []

  return (
    <>
      <div className="report-actions">
        {CAN_SAVE_FILES && (
          <button className="btn btn-primary" onClick={() => window.print()}>
            <Printer /> Print or save as PDF
          </button>
        )}
        <button className="btn" onClick={() => void saveText(`${fileSlug(r)}-protocol.csv`, protocolCsv(r), 'text/csv', 'Protocol CSV')}><Download /> Protocol CSV</button>
        <button className="btn" onClick={() => void saveText(`${fileSlug(r)}-punch-list.csv`, punchCsv(r), 'text/csv', 'Punch list CSV')}><Download /> Punch list CSV</button>
        <button className="btn" onClick={() => void exportRunoff(r)}><Download /> Runoff file</button>
      </div>

      <article className="paper">
        <div className="report-top">
          <div>
            <div className="label">{title} report</div>
            <h1>{r.cell.cellName}</h1>
            <p style={{ color: 'var(--paper-ink-2)', marginTop: 4 }}>{[r.cell.customer, r.cell.site].filter(Boolean).join(' · ')}</p>
          </div>
          <Stamp r={r} />
        </div>

        <Nameplate r={r} />

        <h2>Summary</h2>
        <table className="table">
          <tbody>
            <tr><td>Protocol items</td><td className="r num">{counts.total}</td><td>Passed</td><td className="r num">{counts.pass}</td><td>Failed</td><td className="r num">{counts.fail}</td></tr>
            <tr><td>N/A</td><td className="r num">{counts.na}</td><td>Pending</td><td className="r num">{counts.pending}</td><td>Executed</td><td className="r num">{Math.round(counts.pct)}%</td></tr>
            <tr><td>Open A</td><td className="r num">{punch.A}</td><td>Open B</td><td className="r num">{punch.B}</td><td>Open C</td><td className="r num">{punch.C}</td></tr>
          </tbody>
        </table>

        {r.team.length > 0 && (
          <>
            <h2>Attendees</h2>
            <table className="table">
              <thead><tr><th>Name</th><th>Company</th><th>Role</th></tr></thead>
              <tbody>{r.team.map((p) => <tr key={p.id}><td>{p.name}</td><td>{p.company}</td><td>{p.role}</td></tr>)}</tbody>
            </table>
          </>
        )}

        <h2>Performance</h2>
        {s ? (
          <>
            <table className="table">
              <thead><tr><th>Measure</th><th className="r">Result</th><th className="r">Target</th><th>Status</th></tr></thead>
              <tbody>
                {perfRows.map(([label, value, target, ok]) => (
                  <tr key={label}>
                    <td>{label}</td><td className="r num">{value}</td><td className="r num">{target}</td>
                    <td><span className={`status-word ${ok ? 'sw-pass' : 'sw-fail'}`}>{ok ? 'Meets' : 'Misses'}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p style={{ margin: '8px 0', color: 'var(--paper-ink-2)' }}>
              {s.n} cycles ({s.rejects} rejects), min {trim(s.min)} s, max {trim(s.max)} s, standard deviation {trim(s.stdev)} s.
              Window {fmtNum(result.windowMinutes, 0)} min with {fmtNum(result.unplannedDowntime, 0)} min unplanned and {fmtNum(result.plannedDowntime, 0)} min planned downtime.
            </p>
            <div className="report-chart">
              <CycleChart cycles={r.study.cycles} target={r.targets.cycleTime} mean={s.mean} interactive={false} height={200} />
              <OverrunSummary analysis={cycleOverruns(r.study.cycles, r.targets.cycleTime)} />
            </div>
          </>
        ) : (
          <p className="muted">No cycle study recorded.</p>
        )}

        <h2>Protocol results</h2>
        {r.sections.map((sec) => (
          <div key={sec.id}>
            <h3>{sec.code} · {sec.title}</h3>
            <table className="table">
              <thead><tr><th style={{ width: 70 }}>Code</th><th>Item</th><th style={{ width: 70 }}>Result</th><th style={{ width: 110 }}>Measured</th><th>Notes</th></tr></thead>
              <tbody>
                {sec.items.map((i) => (
                  <tr key={i.id}>
                    <td className="mono">{i.code}</td>
                    <td>{i.title}</td>
                    <td><span className={`status-word sw-${i.status}`}>{RESULT_WORD[i.status]}</span></td>
                    <td className="num">{i.measure && i.measure.value !== null && i.measure.value !== undefined ? `${trim(i.measure.value)} ${i.measure.unit}` : ''}</td>
                    <td>
                      {i.notes}
                      {i.witness && <span className="muted">{i.notes ? ' · ' : ''}{i.witness} {fmtDate(i.executedAt)}</span>}
                      {i.photoIds.length > 0 && <div className="report-photos">{i.photoIds.map((id) => <PhotoImg key={id} id={id} />)}</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}

        <h2>Punch list</h2>
        {r.punch.length === 0 ? (
          <p className="muted">No punch items.</p>
        ) : (
          <table className="table">
            <thead><tr><th>ID</th><th>Sev</th><th>Item</th><th>Owner</th><th>Due</th><th>Status</th></tr></thead>
            <tbody>
              {[...r.punch].sort((a, b) => a.number - b.number).map((p) => (
                <tr key={p.id}>
                  <td className="mono">{punchCode(p.number)}</td>
                  <td><span className={`sev sev-${p.severity}`}>{p.severity}</span></td>
                  <td>
                    <b style={{ fontWeight: 600 }}>{p.title}</b>
                    <div className="muted" style={{ fontSize: '0.8rem' }}>
                      {[p.category, p.testItemId && codes.get(p.testItemId), p.origin].filter(Boolean).join(' · ')}
                      {p.detail && ` · ${p.detail}`}
                      {p.resolution && ` · Resolution: ${p.resolution}`}
                    </div>
                    {p.photoIds.length > 0 && <div className="report-photos">{p.photoIds.map((id) => <PhotoImg key={id} id={id} />)}</div>}
                  </td>
                  <td>{p.owner}<div className="muted" style={{ fontSize: '0.8rem' }}>{p.responsible}</div></td>
                  <td className="num">{fmtDate(p.due)}</td>
                  <td>{STATUS_LABEL[p.status]}{p.closedAt && <div className="muted" style={{ fontSize: '0.8rem' }}>{fmtDate(p.closedAt)}</div>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <h2>Sign-off</h2>
        <p style={{ marginBottom: 6 }}>
          <b style={{ fontWeight: 600 }}>Disposition:</b> {r.signoff.disposition ? PHASE_LABEL[r.signoff.disposition] : 'Not decided'}
        </p>
        {r.signoff.comments && <p style={{ marginBottom: 16, whiteSpace: 'pre-wrap' }}>{r.signoff.comments}</p>}
        <div className="report-sigs">
          {(['Customer', 'Integrator'] as const).map((role) => {
            const sig = r.signoff.signatures.find((x) => x.role === role)
            return (
              <div key={role}>
                {sig ? <img src={sig.image} alt="" style={{ height: 56, display: 'block', marginBottom: 6 }} /> : <div style={{ height: 62 }} />}
                <div className="report-sig">
                  <b style={{ fontWeight: 600 }}>{sig ? sig.name : `${role} representative`}</b>
                  <div className="muted" style={{ fontSize: '0.8rem' }}>
                    {sig ? `${[sig.title, sig.company].filter(Boolean).join(', ')} · ${fmtDateTime(sig.signedAt)}` : `${role === 'Customer' ? r.cell.customer : r.cell.integrator} · Name, title, date`}
                  </div>
                </div>
              </div>
            )
          })}
        </div>

        <h2>Activity log</h2>
        <table className="table">
          <tbody>
            {r.log.map((l, i) => (
              <tr key={i}><td className="num" style={{ width: 150, color: 'var(--paper-ink-2)' }}>{fmtDateTime(l.at)}</td><td>{l.text}</td></tr>
            ))}
          </tbody>
        </table>
        <p className="muted" style={{ marginTop: 24, fontSize: '0.75rem' }}>
          Generated {fmtDateTime(generatedAt)} · Cell Runoff · {r.kind} {r.cell.projectNo}
        </p>
      </article>
    </>
  )
}

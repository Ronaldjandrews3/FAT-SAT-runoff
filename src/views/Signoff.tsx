import { useCallback, useRef, useState } from 'react'
import { LockOpen } from 'lucide-react'
import type { Disposition, Runoff, SignerRole } from '../lib/types'
import { dispositionRule, isLocked, punchCounts } from '../lib/readiness'
import { fmtDateTime } from '../lib/format'
import { reopen, removeSignature, setSignoffDraft, sign } from '../store/actions'
import { SignaturePad, type SignaturePadHandle } from '../components/SignaturePad'
import { Dialog, Field } from '../components/ui'
import { toast } from '../components/toast'
import { Gates } from './Overview'

const DISPOSITIONS: { id: Disposition; label: string }[] = [
  { id: 'accepted', label: 'Accepted' },
  { id: 'accepted-exceptions', label: 'Accepted with exceptions' },
  { id: 'rejected', label: 'Rejected' },
]

interface SignerDetails {
  name: string
  title: string
  company: string
}

/**
 * The pad and the Sign button. It mounts fresh whenever a signature is removed or the
 * runoff is reopened, so it can never offer to save a blank pad.
 */
function SignPad({ r, role, signer }: { r: Runoff; role: SignerRole; signer: SignerDetails }) {
  const [empty, setEmpty] = useState(true)
  const pad = useRef<SignaturePadHandle>(null)
  const onChange = useCallback((e: boolean) => setEmpty(e), [])
  const rule = r.signoff.disposition ? dispositionRule(r, r.signoff.disposition) : undefined
  const ready = Boolean(rule?.allowed) && signer.name.trim() !== '' && !empty
  return (
    <>
      <SignaturePad ref={pad} onChange={onChange} />
      <div className="row-wrap">
        <span className="hint grow">
          {!rule ? 'Choose a disposition first.' : !rule.allowed ? rule.reason : `Signing confirms the disposition: ${DISPOSITIONS.find((d) => d.id === r.signoff.disposition)?.label}.`}
        </span>
        <button
          className="btn btn-primary"
          disabled={!ready}
          onClick={() => {
            if (!pad.current || pad.current.isEmpty()) return
            sign(r.id, { role, name: signer.name.trim(), title: signer.title.trim(), company: signer.company.trim(), image: pad.current.toDataUrl() })
            toast(`Signed by ${signer.name.trim()}`)
          }}
        >
          Sign as {role.toLowerCase()}
        </button>
      </div>
    </>
  )
}

function SignatureBlock({ r, role }: { r: Runoff; role: SignerRole }) {
  const existing = r.signoff.signatures.find((s) => s.role === role)
  const fromTeam = r.team.find((p) => (role === 'Customer' ? p.company && p.company === r.cell.customer : p.company && p.company === r.cell.integrator))
  const [name, setName] = useState(fromTeam?.name ?? '')
  const [title, setTitle] = useState(fromTeam?.role.replace(/\s*\(witness\)/i, '') ?? '')
  const [company, setCompany] = useState(role === 'Customer' ? r.cell.customer : r.cell.integrator)
  const locked = isLocked(r)

  return (
    <section className="panel">
      <div className="panel-head">
        <h3>{role === 'Customer' ? 'Customer' : 'Integrator'} signature</h3>
      </div>
      <div className="panel-body sig-block">
        {existing ? (
          <>
            <div className="sig-done">
              <img src={existing.image} alt={`Signature of ${existing.name}`} />
              <b>{existing.name}</b>
              <small>{[existing.title, existing.company].filter(Boolean).join(', ')} · {fmtDateTime(existing.signedAt)}</small>
            </div>
            {!locked && (
              <button className="btn btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => removeSignature(r.id, existing.id)}>Remove signature</button>
            )}
          </>
        ) : (
          <>
            <div className="form-grid">
              <Field label="Name"><input id={`sig-name-${role}`} className="input" value={name} onChange={(e) => setName(e.target.value)} /></Field>
              <Field label="Title"><input id={`sig-title-${role}`} className="input" value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
              <Field label="Company" className="span-2"><input id={`sig-company-${role}`} className="input" value={company} onChange={(e) => setCompany(e.target.value)} /></Field>
            </div>
            <SignPad r={r} role={role} signer={{ name, title, company }} />
          </>
        )}
      </div>
    </section>
  )
}

function ReopenDialog({ r, onClose }: { r: Runoff; onClose: () => void }) {
  const [reason, setReason] = useState('')
  return (
    <Dialog
      title="Reopen this runoff?"
      description="Both signatures are removed and the protocol unlocks. The reason is kept in the activity log."
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>Cancel</button>
          <button
            className="btn btn-danger-solid"
            disabled={!reason.trim()}
            onClick={() => {
              reopen(r.id, reason.trim())
              toast('Runoff reopened')
              onClose()
            }}
          >
            Reopen runoff
          </button>
        </>
      }
    >
      <Field label="Reason">
        <textarea id="reopen-reason" className="textarea" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Re-test SAF-04 after muting change" />
      </Field>
    </Dialog>
  )
}

export function Signoff({ r }: { r: Runoff }) {
  const locked = isLocked(r)
  const [comments, setComments] = useState(r.signoff.comments)
  const [reopening, setReopening] = useState(false)
  const open = punchCounts(r.punch)
  const choice = r.signoff.disposition
  const commentsRequired = choice === 'accepted-exceptions' || choice === 'rejected'
  // What was signed cannot change under the first signer: remove the signature to edit it.
  const frozen = locked || r.signoff.signatures.length > 0

  return (
    <div className="signoff">
      <div className="stack" style={{ gap: 18 }}>
        <section className="panel">
          <div className="panel-head"><h2>Gates</h2></div>
          <div className="panel-body"><Gates r={r} /></div>
        </section>

        <section className="panel">
          <div className="panel-head"><h2>Disposition</h2></div>
          <div className="panel-body stack">
            <div className="dispositions" role="radiogroup" aria-label="Disposition">
              {DISPOSITIONS.map((d) => {
                const rule = dispositionRule(r, d.id)
                return (
                  <button
                    key={d.id}
                    className="disposition"
                    role="radio"
                    aria-checked={choice === d.id}
                    disabled={frozen || (!rule.allowed && choice !== d.id)}
                    onClick={() => setSignoffDraft(r.id, { disposition: d.id, comments })}
                  >
                    <span className="radio" />
                    <b>{d.label}</b>
                    <small>{rule.reason}</small>
                  </button>
                )
              })}
            </div>
            <Field label={commentsRequired ? 'Conditions and comments (required)' : 'Comments'}>
              <textarea
                id="signoff-comments"
                className="textarea"
                value={comments}
                disabled={frozen}
                onChange={(e) => setComments(e.target.value)}
                onBlur={() => comments !== r.signoff.comments && setSignoffDraft(r.id, { disposition: choice, comments })}
                placeholder={choice === 'rejected' ? 'What must change before the runoff is repeated' : `Conditions of acceptance, e.g. open B items (${open.B}) closed before ${r.kind === 'FAT' ? 'SAT' : 'final payment'}`}
              />
            </Field>
            {commentsRequired && !comments.trim() && !locked && <p className="error-text">Record the conditions before signing.</p>}
            {frozen && !locked && <p className="hint">Signed by one party. Remove that signature to change the disposition or conditions.</p>}
          </div>
        </section>

        {locked && (
          <section className="panel panel-pad row-wrap">
            <span className="grow ink-2" style={{ fontSize: 'var(--fs-sm)' }}>Signed off and locked {fmtDateTime(r.signoff.lockedAt)}. Reopen only if results must change; signatures are removed.</span>
            <button className="btn btn-danger" onClick={() => setReopening(true)}><LockOpen /> Reopen</button>
          </section>
        )}
      </div>

      <div className="stack" style={{ gap: 18 }} aria-disabled={commentsRequired && !comments.trim()}>
        {commentsRequired && !comments.trim() && !locked ? (
          <section className="panel panel-pad"><p className="hint">Signature blocks appear once the conditions are recorded.</p></section>
        ) : (
          <>
            <SignatureBlock r={r} role="Customer" />
            <SignatureBlock r={r} role="Integrator" />
          </>
        )}
      </div>
      {reopening && <ReopenDialog r={r} onClose={() => setReopening(false)} />}
    </div>
  )
}

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import type { Counts } from '../lib/readiness'
import { PHASE_LABEL } from '../lib/readiness'
import type { RunoffKind, RunoffPhase, Severity } from '../lib/types'
import { SEVERITY_TEXT } from '../lib/labels'
import { useToasts } from './toast'

export function BrandMark() {
  // A cell footprint seen from above: fenced square, robot base, and a part on the infeed.
  return (
    <svg className="brand-mark" viewBox="0 0 26 26" aria-hidden="true">
      <rect x="1.5" y="1.5" width="23" height="23" rx="3" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M1.5 17.5h6" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="15" cy="11" r="4" fill="currentColor" />
      <path d="M15 11l5.5 6.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <rect x="3.5" y="19.5" width="3" height="3" fill="currentColor" />
    </svg>
  )
}

export function KindBadge({ kind, large }: { kind: RunoffKind; large?: boolean }) {
  return (
    <span className={`kind kind-${kind}${large ? ' kind-lg' : ''}`} title={kind === 'FAT' ? 'Factory acceptance test' : 'Site acceptance test'}>
      {kind}
    </span>
  )
}

const PHASE_CLASS: Record<RunoffPhase, string> = {
  'not-started': '',
  'in-progress': 'pill-accent',
  ready: 'pill-warn',
  accepted: 'pill-pass',
  'accepted-exceptions': 'pill-pass',
  rejected: 'pill-fail',
}

export function PhasePill({ phase }: { phase: RunoffPhase }) {
  return <span className={`pill ${PHASE_CLASS[phase]}`}>{PHASE_LABEL[phase]}</span>
}

export function SevBadge({ severity }: { severity: Severity }) {
  return (
    <span className={`sev sev-${severity}`} title={`${severity}: ${SEVERITY_TEXT[severity]}`} aria-label={`Severity ${severity}`}>
      {severity}
    </span>
  )
}

export function ResultBar({ counts, large }: { counts: Counts; large?: boolean }) {
  const w = (n: number) => (counts.total ? `${(n / counts.total) * 100}%` : '0%')
  return (
    <div className={`bar${large ? ' bar-lg' : ''}`} role="img" aria-label={`${counts.pass} passed, ${counts.fail} failed, ${counts.na} not applicable, ${counts.pending} pending`}>
      {counts.pass > 0 && <span className="b-pass" style={{ width: w(counts.pass) }} />}
      {counts.fail > 0 && <span className="b-fail" style={{ width: w(counts.fail) }} />}
      {counts.na > 0 && <span className="b-na" style={{ width: w(counts.na) }} />}
    </div>
  )
}

export function Field({ label, children, hint, className }: { label: string; children: ReactNode; hint?: string; className?: string }) {
  return (
    <label className={`field${className ? ` ${className}` : ''}`}>
      <span>{label}</span>
      {children}
      {hint && <small className="hint">{hint}</small>}
    </label>
  )
}

interface DialogProps {
  title: string
  description?: ReactNode
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  wide?: boolean
}

// Open dialogs, innermost last. Escape closes only the innermost, and the page scroll lock
// is released when the last one closes.
const dialogStack: HTMLElement[] = []

export function Dialog({ title, description, onClose, children, footer, wide }: DialogProps) {
  const ref = useRef<HTMLDivElement>(null)
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  })
  // Runs once per dialog, so a parent re-rendering while someone types never moves focus.
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const prev = document.activeElement as HTMLElement | null
    el.querySelector<HTMLElement>('input:not([type=hidden]), select, textarea, button:not(.dialog-x)')?.focus()
    dialogStack.push(el)
    if (dialogStack.length === 1) document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && dialogStack[dialogStack.length - 1] === el) closeRef.current()
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      dialogStack.splice(dialogStack.indexOf(el), 1)
      if (dialogStack.length === 0) document.body.style.overflow = ''
      prev?.focus?.()
    }
  }, [])
  return createPortal(
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`dialog${wide ? ' dialog-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        <div className="dialog-head">
          <div className="grow">
            <h2>{title}</h2>
            {description && <p>{description}</p>}
          </div>
          <button className="btn btn-ghost btn-icon btn-sm dialog-x" onClick={onClose} aria-label="Close">
            <X />
          </button>
        </div>
        <div className="dialog-body">{children}</div>
        {footer && <div className="dialog-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}

interface ConfirmProps {
  title: string
  body: ReactNode
  confirmLabel: string
  danger?: boolean
  onConfirm: () => void
  onClose: () => void
}

export function Confirm({ title, body, confirmLabel, danger, onConfirm, onClose }: ConfirmProps) {
  return (
    <Dialog
      title={title}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>Cancel</button>
          <button
            className={`btn ${danger ? 'btn-danger-solid' : 'btn-primary'}`}
            onClick={() => {
              onConfirm()
              onClose()
            }}
          >
            {confirmLabel}
          </button>
        </>
      }
    >
      <p className="ink-2">{body}</p>
    </Dialog>
  )
}

export interface MenuItem {
  label: string
  icon?: ReactNode
  onSelect: () => void
  danger?: boolean
  divider?: boolean
}

export function Menu({ trigger, items, label }: { trigger: ReactNode; items: MenuItem[]; label: string }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])
  return (
    <div className="menu-wrap row-menu" ref={ref} onClick={(e) => e.stopPropagation()}>
      <button className="btn btn-ghost btn-icon" aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {trigger}
      </button>
      {open && (
        <div className="menu" role="menu">
          {items.map((item) => (
            <div key={item.label}>
              {item.divider && <hr />}
              <button
                role="menuitem"
                className={item.danger ? 'danger' : undefined}
                onClick={() => {
                  setOpen(false)
                  item.onSelect()
                }}
              >
                {item.icon}
                {item.label}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export function Toasts() {
  const { toasts, dismiss } = useToasts()
  return (
    <div className="toast-wrap" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div className="toast" key={t.id}>
          <span>{t.text}</span>
          {t.action && (
            <button
              onClick={() => {
                t.action?.run()
                dismiss(t.id)
              }}
            >
              {t.action.label}
            </button>
          )}
        </div>
      ))}
    </div>
  )
}

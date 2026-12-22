'use client'

import { useEffect, useId, useRef } from 'react'
import { logOut, type Live } from '@/lib/client'
import { STATUS_BADGES, type ShownStatus } from '@/lib/pass-rules'
import { dateAndTime, statusText } from '@/lib/view'

export function PageHeader(props: { label: string; title: string; children?: React.ReactNode; extra?: React.ReactNode }) {
  return (
    <header className="flex flex-wrap justify-between items-center gap-4 mb-6">
      <div>
        <span className="text-xs font-bold uppercase tracking-wider text-brand-700">HallPass Pro · {props.label}</span>
        <h1 className="text-2xl sm:text-3xl font-bold text-gray-800">{props.title}</h1>
        <p className="text-gray-600 text-sm mt-0.5">{props.children}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {props.extra}
        <a
          href="/account/password"
          className="bg-gray-200 hover:bg-gray-300 text-gray-800 px-5 py-2 rounded-lg font-semibold transition"
        >
          Change Password
        </a>
        <button
          onClick={logOut}
          className="bg-red-500 hover:bg-red-600 text-white px-5 py-2 rounded-lg font-semibold transition"
        >
          Logout
        </button>
      </div>
    </header>
  )
}

/** Says when the page was last up to date, or that it isn't any more. */
export function LiveStatus({ live }: { live: Live<unknown> }) {
  if (live.problem) {
    return (
      <p role="alert" className="mb-4 bg-red-600 text-white px-4 py-3 rounded-lg text-sm font-semibold">
        {live.updatedAt
          ? `Not up to date. This is how it was at ${new Date(live.updatedAt).toLocaleTimeString()}. `
          : 'Could not load this page. '}
        <span className="font-normal">{live.problem} Trying again every few seconds.</span>
      </p>
    )
  }
  return (
    <p className="mb-4 text-xs text-gray-500">
      {live.updatedAt ? `Last updated ${new Date(live.updatedAt).toLocaleTimeString()}` : 'Loading…'}
    </p>
  )
}

export function ErrorNote({ children }: { children: string }) {
  if (!children) return null
  return (
    <p role="alert" className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
      {children}
    </p>
  )
}

export function SuccessNote({ children }: { children: string }) {
  if (!children) return null
  return (
    <p role="status" className="bg-green-50 border border-green-200 text-green-800 px-4 py-3 rounded-lg text-sm">
      {children}
    </p>
  )
}

export function StatusBadge({ status, children }: { status: ShownStatus; children?: string }) {
  return <span className={`badge ${STATUS_BADGES[status]}`}>{children ?? statusText(status)}</span>
}

type FieldProps = {
  label: string
  hint?: string
  children: (id: string) => React.ReactNode
}

export function Field({ label, hint, children }: FieldProps) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="label-text">
        {label}
      </label>
      {children(id)}
      {hint && <p className="text-xs text-gray-500 mt-1">{hint}</p>}
    </div>
  )
}

type TextFieldProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> & {
  label: string
  hint?: string
  value: string
  onChange: (value: string) => void
}

export function TextField({ label, hint, value, onChange, ...input }: TextFieldProps) {
  return (
    <Field label={label} hint={hint}>
      {(id) => <input {...input} id={id} value={value} onChange={(e) => onChange(e.target.value)} className="input-field" />}
    </Field>
  )
}

/** A window on top of the page. Esc closes it, and the keyboard stays inside it. */
export function Dialog(props: { title: string; onClose: () => void; wide?: boolean; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={props.onClose}
      className={`card w-full ${props.wide ? 'max-w-3xl' : 'max-w-md'} backdrop:bg-black/40 text-gray-800`}
    >
      <h3 id={titleId} className="text-xl font-bold text-gray-800 mb-4">
        {props.title}
      </h3>
      {props.children}
    </dialog>
  )
}

export function DialogButtons({ onCancel, children }: { onCancel: () => void; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap gap-2 justify-end pt-2">
      <button type="button" onClick={onCancel} className="btn-secondary">
        {children ? 'Cancel' : 'Close'}
      </button>
      {children}
    </div>
  )
}

export function OnePassword({ name, login, password }: { name: string; login: string; password: string }) {
  return (
    <div className="bg-amber-50 border border-amber-300 rounded-lg p-4 text-sm space-y-2">
      <p>
        One-time password for <strong>{name}</strong> ({login}):
      </p>
      <p className="font-mono text-xl font-bold select-all" data-testid="one-time-password">
        {password}
      </p>
      <p className="text-gray-600">Write it down now. It won&apos;t be shown again. They choose their own at the first login.</p>
    </div>
  )
}

export function AuditLog({ entries }: { entries: { id: string; action: string; details: string; createdAt: string; actor: { name: string } }[] }) {
  return (
    <div className="space-y-2 max-h-80 overflow-y-auto">
      {entries.map((entry) => (
        <div key={entry.id} className="flex flex-wrap justify-between items-center gap-2 text-sm border-b border-gray-100 pb-2">
          <div>
            <span className="inline-block px-2 py-0.5 rounded bg-brand-50 text-brand-700 text-xs font-mono mr-2">
              {entry.action}
            </span>
            <span>{entry.details}</span>
          </div>
          <span className="text-xs text-gray-500">
            {entry.actor.name} · {dateAndTime(entry.createdAt)}
          </span>
        </div>
      ))}
    </div>
  )
}

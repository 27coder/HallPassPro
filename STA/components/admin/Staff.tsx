'use client'

import { useState } from 'react'
import { Dialog, DialogButtons, ErrorNote, Field, LiveStatus, OnePassword, TextField } from '@/components/ui'
import { STAFF_ROLES, type StaffRole } from '@/lib/app-config'
import { useChange, useLive } from '@/lib/client'
import { oneTimeDays } from '@/lib/security/one-time'
import type { StaffView } from '@/lib/view'
import DeskField, { deskOf } from './DeskField'
import LoginHelp from './LoginHelp'

export default function Staff({ userId }: { userId: string }) {
  const live = useLive<StaffView[]>('/api/admin/staff', 60_000)
  const [open, setOpen] = useState<string | null>(null)
  const person = live.data?.find((someone) => someone.id === open)

  return (
    <div className="card">
      <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
        <h2 className="text-xl font-bold text-gray-800">Staff</h2>
        <button onClick={() => setOpen('new')} className="btn-primary text-sm py-2">
          + Add Staff
        </button>
      </div>
      {(!live.data || live.problem) && <LiveStatus live={live} />}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b">
            <tr className="text-left text-gray-600">
              {['Name', 'Role', 'Room', 'Login', 'Action'].map((title) => (
                <th key={title} className="px-4 py-3">
                  {title}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {live.data?.map((someone) => (
              <tr key={someone.id} className={someone.active ? '' : 'text-gray-400'}>
                <td className="px-4 py-3">
                  <p className="font-semibold">{someone.name}</p>
                  <p className="text-xs text-gray-500">{someone.email}</p>
                </td>
                <td className="px-4 py-3">
                  {STAFF_ROLES[someone.role as StaffRole]}
                  {deskOf(someone).name && <p className="text-xs">{deskOf(someone).name}</p>}
                </td>
                <td className="px-4 py-3">{someone.room ?? '—'}</td>
                <td className="px-4 py-3">
                  {!someone.active ? (
                    <span className="badge badge-neutral">Deactivated</span>
                  ) : someone.locked ? (
                    <span className="badge badge-hold">Locked</span>
                  ) : (
                    'OK'
                  )}
                </td>
                <td className="px-4 py-3">
                  <button
                    onClick={() => setOpen(someone.id)}
                    aria-label={`Edit ${someone.name}`}
                    className="bg-brand-600 hover:bg-brand-700 text-white px-3 py-1.5 rounded-lg text-xs font-semibold"
                  >
                    Edit
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {(open === 'new' || person) && (
        <StaffDialog
          key={open}
          person={person}
          isMe={person?.id === userId}
          onClose={() => setOpen(null)}
          refresh={live.refresh}
        />
      )}
    </div>
  )
}

type DialogProps = { person?: StaffView; isMe: boolean; onClose: () => void; refresh: () => void }

function StaffDialog({ person, isMe, onClose, refresh }: DialogProps) {
  const [name, setName] = useState(person?.name ?? '')
  const [email, setEmail] = useState(person?.email ?? '')
  const [role, setRole] = useState((person?.role ?? 'teacher') as StaffRole)
  const [room, setRoom] = useState(person?.room ?? '')
  const [desk, setDesk] = useState((person && deskOf(person).id) ?? '')
  const [password, setPassword] = useState('')
  const { busy, error, change } = useChange()

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const details = { name, email, role, room, destinationId: desk || null }
    if (person) {
      if (!(await change(`/api/admin/staff/${person.id}`, 'PATCH', details))) return
      refresh()
      onClose()
      return
    }
    const added = await change<{ password: string }>('/api/admin/staff', 'POST', details)
    if (!added) return
    setPassword(added.password)
    refresh()
  }

  const setActive = async (active: boolean) => {
    if (!person || !(await change(`/api/admin/staff/${person.id}`, 'PATCH', { active }))) return
    refresh()
    onClose()
  }

  if (password) {
    return (
      <Dialog title="Staff Added" onClose={onClose}>
        <OnePassword name={name} login={email} password={password} days={oneTimeDays(role)} />
        <DialogButtons onCancel={onClose} />
      </Dialog>
    )
  }

  return (
    <Dialog title={person ? `Edit ${person.name}` : 'Add Staff'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <TextField label="Full Name" value={name} onChange={setName} maxLength={80} required />
        <TextField label="Email (their login)" type="email" value={email} onChange={setEmail} autoComplete="off" required />
        <Field label="Role" hint={isMe ? 'Only another admin can change your role.' : undefined}>
          {(id) => (
            <select
              id={id}
              value={role}
              onChange={(e) => setRole(e.target.value as StaffRole)}
              disabled={isMe}
              className="input-field"
            >
              {Object.entries(STAFF_ROLES).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          )}
        </Field>
        <DeskField role={role} value={desk} onChange={setDesk} />
        <TextField label="Room (optional)" value={room} onChange={setRoom} placeholder="e.g., 101" maxLength={30} />
        <ErrorNote>{error}</ErrorNote>
        <DialogButtons onCancel={onClose}>
          {person && !isMe && (
            <button type="button" onClick={() => setActive(!person.active)} disabled={busy} className="btn-secondary text-red-700">
              {person.active ? 'Deactivate' : 'Reactivate'}
            </button>
          )}
          <button type="submit" disabled={busy} className="btn-primary">
            {person ? 'Save' : 'Add Staff'}
          </button>
        </DialogButtons>
      </form>
      {person?.active && !isMe && (
        <div className="mt-4">
          <LoginHelp person={{ ...person, login: person.email, days: oneTimeDays(person.role) }} refresh={refresh} />
        </div>
      )}
    </Dialog>
  )
}

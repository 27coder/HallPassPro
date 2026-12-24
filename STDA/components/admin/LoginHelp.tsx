'use client'

import { useState } from 'react'
import { ErrorNote, OnePassword } from '@/components/ui'
import { useChange } from '@/lib/client'

type Person = { id: string; name: string; login: string; locked: boolean; days: number }

/** For someone who forgot their password, or typed it wrong too often. */
export default function LoginHelp({ person, refresh }: { person: Person; refresh: () => void }) {
  const { busy, error, change } = useChange()
  const [password, setPassword] = useState('')
  const [asking, setAsking] = useState(false)

  const reset = async () => {
    const answer = await change<{ password: string }>(`/api/admin/users/${person.id}/password`, 'POST')
    if (!answer) return
    setPassword(answer.password)
    refresh()
  }
  const unlock = async () => {
    if (await change(`/api/admin/users/${person.id}/unlock`, 'POST')) refresh()
  }

  if (password) return <OnePassword name={person.name} login={person.login} password={password} days={person.days} />
  return (
    <div className="border-t pt-4 space-y-3 text-sm">
      <h4 className="font-semibold text-gray-700">Login</h4>
      {person.locked && (
        <p className="flex flex-wrap items-center gap-2 text-red-700">
          Locked after too many wrong passwords.
          <button type="button" onClick={unlock} disabled={busy} className="btn-secondary">
            Unlock
          </button>
        </p>
      )}
      {asking ? (
        <p className="flex flex-wrap items-center gap-2">
          This logs {person.name} out and makes a new password. Continue?
          <button type="button" onClick={reset} disabled={busy} className="btn-primary">
            Yes, reset it
          </button>
        </p>
      ) : (
        <button type="button" onClick={() => setAsking(true)} className="btn-secondary">
          Reset password
        </button>
      )}
      <ErrorNote>{error}</ErrorNote>
    </div>
  )
}

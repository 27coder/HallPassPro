'use client'

import { useState } from 'react'
import { signIn, signOut } from 'next-auth/react'
import { useRouter } from 'next/navigation'
import { ShowPassword } from '@/components/ui'
import { leaveTo, logOut } from '@/lib/client'

export default function PasswordForm({ mustChange, minLength }: { mustChange: boolean; minLength: number }) {
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [repeated, setRepeated] = useState('')
  const [visible, setVisible] = useState(false)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [done, setDone] = useState(false)
  const router = useRouter()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (!visible && newPassword !== repeated) {
      setError('The two new passwords are not the same.')
      return
    }

    setSaving(true)
    try {
      const res = await fetch('/api/account/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(mustChange ? { newPassword } : { currentPassword, newPassword }),
      })
      if (res.ok) {
        // The change ended every login, this one too. Log in again with the new password.
        const { email } = await res.json()
        const login = await signIn('credentials', { email, password: newPassword, redirect: false })
        if (login?.ok) return leaveTo('/dashboard')
        setDone(true)
        await signOut({ redirect: false })
      } else {
        const data = await res.json().catch(() => null)
        setError(data?.error || 'Could not change the password. Please try again.')
      }
    } catch {
      setError('Could not reach the server. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  const field = (id: string, label: string, value: string, set: (v: string) => void, autoComplete: string) => (
    <div>
      <label htmlFor={id} className="label-text">
        {label}
      </label>
      <input
        id={id}
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={(e) => set(e.target.value)}
        autoComplete={autoComplete}
        className="input-field"
        required
      />
    </div>
  )

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-10">
      <div className="card w-full max-w-md">
        <h1 className="text-2xl font-bold text-gray-800 mb-2">Change password</h1>
        {done ? (
          <div role="status">
            <p className="text-gray-600 text-sm mb-5">
              Your password is changed, and you were logged out everywhere. Log in again with the new one.
            </p>
            {/* A full page load, so nothing from the old login stays in memory. */}
            <button type="button" onClick={() => leaveTo('/login')} className="btn-primary w-full">
              Log In
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <p className="text-gray-600 text-sm">
              {mustChange && <strong className="block mb-1">Choose your own password before you continue.</strong>}
              Use at least {minLength} characters. A few random words work well. You can paste from a password manager.
            </p>
            {!mustChange &&
              field('current', 'Current password', currentPassword, setCurrentPassword, 'current-password')}
            {field('new', 'New password', newPassword, setNewPassword, 'new-password')}
            {/* Whoever can read it doesn't have to type it twice. */}
            {!visible && field('repeat', 'New password again', repeated, setRepeated, 'new-password')}
            <ShowPassword visible={visible} onChange={setVisible} />

            {error && (
              <div role="alert" className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
                {error}
              </div>
            )}

            <button type="submit" disabled={saving} className="btn-primary w-full">
              {saving ? 'Saving...' : 'Change Password'}
            </button>
            <button
              type="button"
              onClick={mustChange ? logOut : () => router.push('/dashboard')}
              className="btn-secondary w-full"
            >
              {mustChange ? 'Logout' : 'Back'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}

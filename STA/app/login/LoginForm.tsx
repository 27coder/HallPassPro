'use client'

import { useState } from 'react'
import { signIn } from 'next-auth/react'
import { useRouter } from 'next/navigation'
import { ShowPassword } from '@/components/ui'
import { loginMessage } from '@/lib/security/login-message'

export type DemoAccount = {
  label: string
  email: string
  password: string
  tone?: 'hold'
}

// [button, label, email] class names
const demoStyles = {
  default: [
    'flex justify-between items-center px-3 py-2 rounded-lg bg-gray-50 hover:bg-indigo-50 border border-gray-200 transition',
    'font-semibold text-gray-700',
    'text-gray-500',
  ],
  hold: [
    'flex justify-between items-center px-3 py-2 rounded-lg bg-red-50 hover:bg-red-100 border border-red-200 transition',
    'font-semibold text-red-700',
    'text-red-500',
  ],
}

export default function LoginForm({ demoAccounts }: { demoAccounts: DemoAccount[] | null }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [visible, setVisible] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const router = useRouter()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    const result = await signIn('credentials', { email, password, redirect: false })
    setLoading(false)

    if (result?.ok) {
      router.push('/dashboard')
    } else {
      setError(loginMessage(result?.error))
    }
  }

  const fillDemo = (demoEmail: string, demoPassword: string) => {
    setEmail(demoEmail)
    setPassword(demoPassword)
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-10">
      <div className="card w-full max-w-md">
        <div className="text-center mb-6">
          <span className="inline-block px-3 py-1 rounded-full bg-indigo-100 text-indigo-700 text-xs font-bold tracking-wide mb-3">
            STA WORKFLOW · STUDENT → TEACHER → ADMIN
          </span>
          <h1 className="text-4xl font-bold bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent">
            HallPass Pro
          </h1>
          <p className="text-gray-500 text-sm mt-2">
            Students request passes, teachers approve them, admins oversee everything.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="label-text">Email</label>
            <input
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="input-field"
              required
            />
          </div>

          <div>
            <label className="label-text">Password</label>
            <input
              type={visible ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="input-field"
              placeholder="••••••••"
              required
            />
          </div>
          <ShowPassword visible={visible} onChange={setVisible} />

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
              {error}
            </div>
          )}

          <button type="submit" disabled={loading} className="btn-primary w-full">
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        {demoAccounts && (
          <div className="mt-6 pt-5 border-t border-gray-200">
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide text-center mb-3">
              Quick Demo Fill
            </p>
            <div className="grid grid-cols-1 gap-2 text-xs">
              {demoAccounts.map((account) => {
                const [button, label, address] = demoStyles[account.tone ?? 'default']
                return (
                  <button
                    key={account.email}
                    type="button"
                    onClick={() => fillDemo(account.email, account.password)}
                    className={button}
                  >
                    <span className={label}>{account.label}</span>
                    <span className={address}>{account.email}</span>
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

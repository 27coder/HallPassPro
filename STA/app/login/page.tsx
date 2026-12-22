'use client'

import { useState } from 'react'
import { signIn } from 'next-auth/react'
import { useRouter } from 'next/navigation'

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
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
      setError('Invalid email or password. Use one of the demo accounts below.')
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
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="input-field"
              placeholder="student@example.com"
              required
            />
          </div>

          <div>
            <label className="label-text">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="input-field"
              placeholder="••••••••"
              required
            />
          </div>

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
              {error}
            </div>
          )}

          <button type="submit" disabled={loading} className="btn-primary w-full">
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-gray-200">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide text-center mb-3">
            Quick Demo Fill
          </p>
          <div className="grid grid-cols-1 gap-2 text-xs">
            <button
              type="button"
              onClick={() => fillDemo('student@example.com', 'student123')}
              className="flex justify-between items-center px-3 py-2 rounded-lg bg-gray-50 hover:bg-indigo-50 border border-gray-200 transition"
            >
              <span className="font-semibold text-gray-700">Student (Alex Morgan)</span>
              <span className="text-gray-500">student@example.com</span>
            </button>
            <button
              type="button"
              onClick={() => fillDemo('jordan@example.com', 'student123')}
              className="flex justify-between items-center px-3 py-2 rounded-lg bg-red-50 hover:bg-red-100 border border-red-200 transition"
            >
              <span className="font-semibold text-red-700">Student On Hold (Jordan Lee)</span>
              <span className="text-red-500">jordan@example.com</span>
            </button>
            <button
              type="button"
              onClick={() => fillDemo('teacher@example.com', 'teacher123')}
              className="flex justify-between items-center px-3 py-2 rounded-lg bg-gray-50 hover:bg-indigo-50 border border-gray-200 transition"
            >
              <span className="font-semibold text-gray-700">Teacher (Ms. Rivera · Rm 101)</span>
              <span className="text-gray-500">teacher@example.com</span>
            </button>
            <button
              type="button"
              onClick={() => fillDemo('admin@example.com', 'admin123')}
              className="flex justify-between items-center px-3 py-2 rounded-lg bg-gray-50 hover:bg-indigo-50 border border-gray-200 transition"
            >
              <span className="font-semibold text-gray-700">Admin (Principal Admin)</span>
              <span className="text-gray-500">admin@example.com</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

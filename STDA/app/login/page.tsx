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
    if (result?.ok) router.push('/dashboard')
    else setError('Invalid email or password.')
  }

  const fill = (e: string, p: string) => {
    setEmail(e)
    setPassword(p)
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-10">
      <div className="card w-full max-w-md">
        <div className="text-center mb-6">
          <span className="inline-block px-3 py-1 rounded-full bg-violet-100 text-violet-700 text-xs font-bold tracking-wide mb-3">
            STDA · STUDENT → TEACHER → DESTINATION → ADMIN
          </span>
          <h1 className="text-4xl font-bold bg-gradient-to-r from-violet-600 to-purple-600 bg-clip-text text-transparent">
            HallPass Pro
          </h1>
          <p className="text-gray-500 text-sm mt-2">
            Two-point chain-of-custody verification with live destination check-in &amp; capacity limits.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="label-text">Email</label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input-field" required />
          </div>
          <div>
            <label className="label-text">Password</label>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="input-field" required />
          </div>
          {error && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">{error}</div>}
          <button type="submit" disabled={loading} className="btn-primary w-full">
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-gray-200">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide text-center mb-3">
            Quick Demo Fill (4 Roles)
          </p>
          <div className="grid grid-cols-1 gap-2 text-xs">
            <button type="button" onClick={() => fill('student@example.com', 'student123')} className="flex justify-between px-3 py-2 rounded-lg bg-gray-50 hover:bg-violet-50 border border-gray-200">
              <span className="font-semibold">Student (Alex Morgan)</span>
              <span className="text-gray-500">student@example.com</span>
            </button>
            <button type="button" onClick={() => fill('teacher@example.com', 'teacher123')} className="flex justify-between px-3 py-2 rounded-lg bg-gray-50 hover:bg-violet-50 border border-gray-200">
              <span className="font-semibold">Teacher (Ms. Rivera)</span>
              <span className="text-gray-500">teacher@example.com</span>
            </button>
            <button type="button" onClick={() => fill('nurse@example.com', 'nurse123')} className="flex justify-between px-3 py-2 rounded-lg bg-violet-50 hover:bg-violet-100 border border-violet-200">
              <span className="font-semibold text-violet-800">Destination: Nurse</span>
              <span className="text-violet-600">nurse@example.com</span>
            </button>
            <button type="button" onClick={() => fill('library@example.com', 'library123')} className="flex justify-between px-3 py-2 rounded-lg bg-violet-50 hover:bg-violet-100 border border-violet-200">
              <span className="font-semibold text-violet-800">Destination: Library</span>
              <span className="text-violet-600">library@example.com</span>
            </button>
            <button type="button" onClick={() => fill('admin@example.com', 'admin123')} className="flex justify-between px-3 py-2 rounded-lg bg-gray-50 hover:bg-violet-50 border border-gray-200">
              <span className="font-semibold">Admin (Principal Admin)</span>
              <span className="text-gray-500">admin@example.com</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

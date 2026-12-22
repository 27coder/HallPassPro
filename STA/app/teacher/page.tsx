'use client'

import { useSession, signOut } from 'next-auth/react'
import { useRouter } from 'next/navigation'
import { useState, useEffect, useCallback } from 'react'

interface Pass {
  id: string
  student: { name: string; grade?: string | null; isOnHold: boolean; holdReason?: string | null; holdUntil?: string | null }
  fromRoom: string
  to: string
  notes?: string | null
  status: string
  createdAt: string
  approvedAt?: string | null
  returnedAt?: string | null
  overrideReason?: string | null
}

function isHoldActive(s: Pass['student']) {
  if (!s.isOnHold) return false
  if (s.holdUntil && new Date(s.holdUntil).getTime() <= Date.now()) return false
  return true
}

function formatElapsed(startIso?: string | null, now = Date.now()) {
  if (!startIso) return '0:00'
  const sec = Math.max(0, Math.floor((now - new Date(startIso).getTime()) / 1000))
  return `${Math.floor(sec / 60)}:${(sec % 60).toString().padStart(2, '0')}`
}

export default function TeacherDashboard() {
  const { data: session, status } = useSession()
  const router = useRouter()
  const [passes, setPasses] = useState<Pass[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [now, setNow] = useState(Date.now())

  useEffect(() => {
    if (status === 'loading') return
    if (!session) router.push('/login')
    else if (session.user.role !== 'teacher') router.push('/dashboard')
  }, [session, status, router])

  const fetchPasses = useCallback(async () => {
    const res = await fetch('/api/passes', { cache: 'no-store' })
    if (res.ok) {
      const data = await res.json()
      if (Array.isArray(data)) setPasses(data)
    }
  }, [])

  useEffect(() => {
    if (session?.user?.role !== 'teacher') return
    fetchPasses()
    const poll = setInterval(fetchPasses, 5000)
    const tick = setInterval(() => setNow(Date.now()), 1000)
    return () => {
      clearInterval(poll)
      clearInterval(tick)
    }
  }, [session, fetchPasses])

  const performAction = async (id: string, action: 'approve' | 'deny' | 'return') => {
    setError('')
    setLoading(true)
    try {
      const res = await fetch(`/api/passes/${id}/${action}`, { method: 'PUT' })
      if (!res.ok) {
        const data = await res.json()
        setError(data.error || `Failed to ${action} pass`)
      } else {
        await fetchPasses()
      }
    } catch {
      setError('Network error. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const handleLogout = async () => {
    await signOut({ redirect: false })
    router.push('/login')
  }

  if (status === 'loading' || !session || session.user.role !== 'teacher') {
    return <div className="min-h-screen flex items-center justify-center text-gray-500">Loading...</div>
  }

  const pending = passes.filter((p) => p.status === 'pending')
  const active = passes.filter((p) => p.status === 'approved' || p.status === 'recalled')
  const recent = passes.filter((p) => p.status === 'returned' || p.status === 'denied').slice(0, 8)

  return (
    <div className="min-h-screen p-6">
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-wrap justify-between items-center gap-4 mb-6">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
              HallPass Pro · STA Teacher
            </span>
            <h1 className="text-3xl font-bold text-gray-800">Teacher Dashboard</h1>
            <p className="text-gray-600 text-sm mt-0.5">Welcome, {session.user.name}</p>
          </div>
          <button onClick={handleLogout} className="bg-red-500 hover:bg-red-600 text-white px-5 py-2 rounded-lg font-semibold transition">
            Logout
          </button>
        </div>

        {error && (
          <div className="mb-6 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
            {error}
          </div>
        )}

        <div className="grid grid-cols-3 gap-4 mb-6">
          <div className="card text-center py-4">
            <p className="text-xs font-semibold uppercase text-gray-500">Pending Requests</p>
            <p className="text-3xl font-bold text-yellow-600 mt-1">{pending.length}</p>
          </div>
          <div className="card text-center py-4">
            <p className="text-xs font-semibold uppercase text-gray-500">Students Out</p>
            <p className="text-3xl font-bold text-green-600 mt-1">{active.length}</p>
          </div>
          <div className="card text-center py-4">
            <p className="text-xs font-semibold uppercase text-gray-500">Overdue (&gt;10m)</p>
            <p className="text-3xl font-bold text-red-600 mt-1">
              {active.filter((p) => p.approvedAt && (now - new Date(p.approvedAt).getTime()) / 60000 >= 10).length}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
          <div className="card">
            <h2 className="text-xl font-bold text-gray-800 mb-4">Pending Student Requests</h2>
            {pending.length === 0 ? (
              <p className="text-gray-500 text-center py-8">No pending requests.</p>
            ) : (
              <div className="space-y-3">
                {pending.map((pass) => {
                  const hold = isHoldActive(pass.student)
                  return (
                    <div
                      key={pass.id}
                      className={`border-2 rounded-lg p-4 ${hold ? 'border-red-300 bg-red-50' : 'border-yellow-200 bg-yellow-50'}`}
                    >
                      <div className="flex justify-between items-start gap-2">
                        <div>
                          <p className="font-bold text-gray-800">{pass.student.name}</p>
                          <p className="text-sm text-gray-600">
                            Room <strong>{pass.fromRoom}</strong> → <strong>{pass.to}</strong>
                          </p>
                        </div>
                        {hold && <span className="badge badge-hold">Admin Hold</span>}
                      </div>
                      {pass.notes && <p className="text-sm text-gray-600 mt-2">Note: {pass.notes}</p>}
                      {hold && (
                        <p className="text-xs text-red-700 mt-2">
                          On hold: {pass.student.holdReason || 'Contact admin to override.'}
                        </p>
                      )}
                      <div className="flex gap-2 mt-4">
                        <button
                          onClick={() => performAction(pass.id, 'approve')}
                          disabled={loading || hold}
                          className="flex-1 bg-green-600 hover:bg-green-700 text-white px-3 py-2 rounded-lg font-semibold text-sm transition disabled:opacity-40"
                        >
                          Approve
                        </button>
                        <button
                          onClick={() => performAction(pass.id, 'deny')}
                          disabled={loading}
                          className="flex-1 bg-red-500 hover:bg-red-600 text-white px-3 py-2 rounded-lg font-semibold text-sm transition disabled:opacity-40"
                        >
                          Deny
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          <div className="card">
            <h2 className="text-xl font-bold text-gray-800 mb-4">Active Passes</h2>
            {active.length === 0 ? (
              <p className="text-gray-500 text-center py-8">All students are in class.</p>
            ) : (
              <div className="space-y-3">
                {active.map((pass) => {
                  const overdue = pass.approvedAt && (now - new Date(pass.approvedAt).getTime()) / 60000 >= 10
                  return (
                    <div
                      key={pass.id}
                      className={`border-2 rounded-lg p-4 ${
                        pass.status === 'recalled'
                          ? 'border-orange-400 bg-orange-50'
                          : overdue
                          ? 'border-red-400 bg-red-50'
                          : 'border-green-200 bg-green-50'
                      }`}
                    >
                      <div className="flex justify-between items-start">
                        <div>
                          <p className="font-bold text-gray-800">{pass.student.name}</p>
                          <p className="text-sm text-gray-600">
                            Room <strong>{pass.fromRoom}</strong> → <strong>{pass.to}</strong>
                          </p>
                          {pass.overrideReason && (
                            <p className="text-xs text-indigo-700 mt-1">Admin override: {pass.overrideReason}</p>
                          )}
                        </div>
                        <span className={`font-mono text-lg font-bold ${overdue ? 'text-red-700' : 'text-green-800'}`}>
                          {formatElapsed(pass.approvedAt, now)}
                        </span>
                      </div>
                      <div className="flex justify-between items-center mt-3">
                        <span className="text-xs font-semibold text-gray-600">
                          {pass.status === 'recalled' ? 'Recalled by Admin' : overdue ? 'Overdue (>10 min)' : 'Out of class'}
                        </span>
                        <button
                          onClick={() => performAction(pass.id, 'return')}
                          disabled={loading}
                          className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-1.5 rounded-lg text-sm font-semibold transition disabled:opacity-50"
                        >
                          Confirm Return
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>

        <div className="card">
          <h2 className="text-xl font-bold text-gray-800 mb-4">Recent Completed & Denied</h2>
          {recent.length === 0 ? (
            <p className="text-gray-500 text-center py-4">No recent history.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 border-b">
                  <tr className="text-left text-gray-600">
                    <th className="px-4 py-2">Student</th>
                    <th className="px-4 py-2">Route</th>
                    <th className="px-4 py-2">Status</th>
                    <th className="px-4 py-2">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {recent.map((pass) => (
                    <tr key={pass.id}>
                      <td className="px-4 py-2.5 font-medium">{pass.student.name}</td>
                      <td className="px-4 py-2.5 text-gray-600">
                        Rm {pass.fromRoom} → {pass.to}
                      </td>
                      <td className="px-4 py-2.5">
                        <span className={`badge ${pass.status === 'returned' ? 'badge-returned' : 'badge-denied'}`}>
                          {pass.status}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-gray-500">{new Date(pass.createdAt).toLocaleTimeString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

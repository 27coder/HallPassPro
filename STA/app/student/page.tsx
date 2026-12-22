'use client'

import { useSession, signOut } from 'next-auth/react'
import { useRouter } from 'next/navigation'
import { useState, useEffect, useCallback } from 'react'

interface Pass {
  id: string
  fromRoom: string
  to: string
  notes?: string | null
  status: string
  createdAt: string
  approvedAt?: string | null
  deniedAt?: string | null
  returnedAt?: string | null
  overrideReason?: string | null
  teacher?: { name: string } | null
}

interface Profile {
  name: string
  grade?: string | null
  activeHold: boolean
  holdReason?: string | null
  holdUntil?: string | null
  teacher?: { name: string; room?: string | null } | null
}

const DESTINATIONS = ['Restroom', 'Nurse', 'Library', 'Water Fountain', 'Counselor', 'Main Office']

function formatElapsed(startIso?: string | null, endIso?: string | null, now = Date.now()) {
  if (!startIso) return '0:00'
  const diff = Math.max(0, Math.floor(((endIso ? new Date(endIso).getTime() : now) - new Date(startIso).getTime()) / 1000))
  return `${Math.floor(diff / 60)}:${(diff % 60).toString().padStart(2, '0')}`
}

export default function StudentDashboard() {
  const { data: session, status } = useSession()
  const router = useRouter()
  const [profile, setProfile] = useState<Profile | null>(null)
  const [passes, setPasses] = useState<Pass[]>([])
  const [fromRoom, setFromRoom] = useState('')
  const [to, setTo] = useState('')
  const [notes, setNotes] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [now, setNow] = useState(Date.now())

  useEffect(() => {
    if (status === 'loading') return
    if (!session) router.push('/login')
    else if (session.user.role !== 'student') router.push('/dashboard')
  }, [session, status, router])

  const fetchData = useCallback(async () => {
    const [meRes, passRes] = await Promise.all([
      fetch('/api/me', { cache: 'no-store' }),
      fetch('/api/passes', { cache: 'no-store' }),
    ])
    if (meRes.ok) {
      const meData: Profile = await meRes.json()
      setProfile(meData)
      if (meData.teacher?.room && !fromRoom) {
        setFromRoom((prev) => prev || meData.teacher?.room || '')
      }
    }
    if (passRes.ok) {
      const data = await passRes.json()
      if (Array.isArray(data)) setPasses(data)
    }
  }, [fromRoom])

  useEffect(() => {
    if (session?.user?.role !== 'student') return
    fetchData()
    const poll = setInterval(fetchData, 5000)
    const tick = setInterval(() => setNow(Date.now()), 1000)
    return () => {
      clearInterval(poll)
      clearInterval(tick)
    }
  }, [session, fetchData])

  const activePass = passes.find((p) => p.status === 'pending' || p.status === 'approved' || p.status === 'recalled')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setSuccess('')
    setLoading(true)
    try {
      const res = await fetch('/api/passes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fromRoom, to, notes }),
      })
      const data = await res.json()
      if (res.ok) {
        setTo('')
        setNotes('')
        setSuccess('Pass request sent to your teacher!')
        fetchData()
      } else {
        setError(data.error || 'Failed to create pass request')
      }
    } catch {
      setError('Network error. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const handleReturn = async (id: string) => {
    setLoading(true)
    const res = await fetch(`/api/passes/${id}/return`, { method: 'PUT' })
    setLoading(false)
    if (res.ok) fetchData()
  }

  const getStatusBadge = (passStatus: string) => {
    switch (passStatus) {
      case 'pending':
        return <span className="badge badge-pending">Pending Approval</span>
      case 'approved':
        return <span className="badge badge-approved">Active</span>
      case 'denied':
        return <span className="badge badge-denied">Denied</span>
      case 'returned':
        return <span className="badge badge-returned">Returned</span>
      case 'recalled':
        return <span className="badge badge-recalled">Recalled — Return Now</span>
      default:
        return <span className="badge bg-gray-100 text-gray-700">{passStatus}</span>
    }
  }

  const handleLogout = async () => {
    await signOut({ redirect: false })
    router.push('/login')
  }

  if (status === 'loading' || !session || session.user.role !== 'student') {
    return <div className="min-h-screen flex items-center justify-center text-gray-500">Loading...</div>
  }

  const isOnHold = profile?.activeHold === true

  return (
    <div className="min-h-screen p-6">
      <div className="max-w-4xl mx-auto">
        <div className="flex flex-wrap justify-between items-center gap-4 mb-6">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
              HallPass Pro · STA Student
            </span>
            <h1 className="text-3xl font-bold text-gray-800">Student Dashboard</h1>
            <p className="text-gray-600 text-sm mt-0.5">
              {profile?.name || session.user.name}
              {profile?.grade ? ` · ${profile.grade} Grade` : ''}
              {profile?.teacher ? ` · Teacher: ${profile.teacher.name}` : ''}
            </p>
          </div>
          <button onClick={handleLogout} className="bg-red-500 hover:bg-red-600 text-white px-5 py-2 rounded-lg font-semibold transition">
            Logout
          </button>
        </div>

        {isOnHold && (
          <div className="mb-6 bg-red-600 text-white rounded-xl p-5 shadow-md">
            <div className="flex items-start gap-3">
              <div className="text-2xl">!</div>
              <div>
                <h2 className="text-lg font-bold">Hall Pass Hold Active</h2>
                <p className="text-red-100 text-sm mt-1">
                  You cannot request new hall passes right now.
                  {profile?.holdReason ? ` Reason: ${profile.holdReason}` : ''}
                </p>
                {profile?.holdUntil && (
                  <p className="text-red-100 text-xs mt-1">
                    Scheduled lift: {new Date(profile.holdUntil).toLocaleString()}
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {activePass && (
          <div
            className={`mb-6 rounded-xl p-6 shadow-md border-2 ${
              activePass.status === 'recalled'
                ? 'bg-orange-50 border-orange-400'
                : activePass.status === 'approved'
                ? 'bg-green-50 border-green-400'
                : 'bg-yellow-50 border-yellow-300'
            }`}
          >
            <div className="flex flex-wrap justify-between items-center gap-4">
              <div>
                <div className="mb-2">{getStatusBadge(activePass.status)}</div>
                <h2 className="text-2xl font-bold text-gray-800">
                  Room {activePass.fromRoom} → {activePass.to}
                </h2>
                {activePass.notes && <p className="text-gray-600 text-sm mt-1">{activePass.notes}</p>}
                {activePass.overrideReason && (
                  <p className="text-xs text-indigo-700 font-medium mt-2">
                    Admin note: {activePass.overrideReason}
                  </p>
                )}
              </div>
              <div className="text-right">
                {activePass.status === 'approved' || activePass.status === 'recalled' ? (
                  <>
                    <p className="text-xs uppercase font-semibold text-gray-500">Time Out</p>
                    <p className="text-4xl font-mono font-bold text-gray-800">
                      {formatElapsed(activePass.approvedAt, null, now)}
                    </p>
                    {activePass.status === 'recalled' ? (
                      <p className="mt-3 text-sm font-semibold text-orange-800">
                        Go back to class. Your teacher will confirm your return.
                      </p>
                    ) : (
                      <button
                        onClick={() => handleReturn(activePass.id)}
                        disabled={loading}
                        className="mt-3 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg text-sm font-semibold transition"
                      >
                        I&apos;m Back in Class
                      </button>
                    )}
                  </>
                ) : (
                  <p className="text-sm font-medium text-yellow-800">Waiting for teacher approval...</p>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="card mb-8">
          <h2 className="text-xl font-bold text-gray-800 mb-4">Request a Hall Pass</h2>
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm mb-4">
              {error}
            </div>
          )}
          {success && (
            <div className="bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded-lg text-sm mb-4">
              {success}
            </div>
          )}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="label-text">From Room</label>
                <input
                  type="text"
                  placeholder="e.g., 101"
                  value={fromRoom}
                  onChange={(e) => setFromRoom(e.target.value)}
                  className="input-field"
                  disabled={isOnHold || Boolean(activePass)}
                  required
                />
              </div>
              <div>
                <label className="label-text">Destination</label>
                <input
                  type="text"
                  placeholder="e.g., Library, Nurse"
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                  className="input-field"
                  disabled={isOnHold || Boolean(activePass)}
                  required
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {DESTINATIONS.map((d) => (
                <button
                  key={d}
                  type="button"
                  disabled={isOnHold || Boolean(activePass)}
                  onClick={() => setTo(d)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold border transition ${
                    to === d
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-indigo-50'
                  } disabled:opacity-40`}
                >
                  {d}
                </button>
              ))}
            </div>

            <div>
              <label className="label-text">Reason / Notes (optional)</label>
              <textarea
                placeholder="Why do you need to leave class?"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="input-field resize-none"
                rows={2}
                disabled={isOnHold || Boolean(activePass)}
              />
            </div>

            <button
              type="submit"
              disabled={loading || isOnHold || Boolean(activePass)}
              className="btn-primary w-full"
            >
              {isOnHold
                ? 'Blocked — Admin Hold Active'
                : activePass
                ? 'Finish Your Current Pass First'
                : loading
                ? 'Submitting...'
                : 'Request Pass'}
            </button>
          </form>
        </div>

        <div className="card">
          <h2 className="text-xl font-bold text-gray-800 mb-4">My Pass History</h2>
          {passes.length === 0 ? (
            <p className="text-gray-500 text-center py-8">No hall passes yet.</p>
          ) : (
            <div className="space-y-3">
              {passes.map((pass) => (
                <div key={pass.id} className="border border-gray-200 rounded-lg p-4 flex flex-wrap justify-between items-center gap-3">
                  <div>
                    <p className="font-semibold text-gray-800">
                      Room {pass.fromRoom} → {pass.to}
                    </p>
                    {pass.notes && <p className="text-sm text-gray-600">{pass.notes}</p>}
                    <p className="text-xs text-gray-500 mt-1">
                      {new Date(pass.createdAt).toLocaleString()}
                      {pass.approvedAt && pass.returnedAt
                        ? ` · Duration: ${formatElapsed(pass.approvedAt, pass.returnedAt)}`
                        : ''}
                    </p>
                    {pass.overrideReason && (
                      <p className="text-xs text-indigo-600 mt-1">Admin override: {pass.overrideReason}</p>
                    )}
                  </div>
                  {getStatusBadge(pass.status)}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

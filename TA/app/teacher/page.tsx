'use client'

import { useSession, signOut } from 'next-auth/react'
import { useRouter } from 'next/navigation'
import { useState, useEffect, useCallback } from 'react'

interface Student {
  id: string
  name: string
  studentNumber: string
  grade?: string | null
  activeHold: boolean
  holdReason?: string | null
  teacher?: { room?: string | null } | null
  passes: Array<{ id: string; to: string; status: string }>
}

interface Pass {
  id: string
  student: { name: string; studentNumber: string }
  fromRoom: string
  to: string
  notes?: string | null
  maxDurationMin: number
  status: string
  issuedAt: string
  returnedAt?: string | null
  overrideReason?: string | null
}

const DESTINATIONS = ['Restroom', 'Nurse', 'Library', 'Water Fountain', 'Counselor', 'Main Office']

function formatElapsed(startIso: string, now = Date.now()) {
  const sec = Math.max(0, Math.floor((now - new Date(startIso).getTime()) / 1000))
  return `${Math.floor(sec / 60)}:${(sec % 60).toString().padStart(2, '0')}`
}

export default function TeacherDashboard() {
  const { data: session, status } = useSession()
  const router = useRouter()
  const [students, setStudents] = useState<Student[]>([])
  const [passes, setPasses] = useState<Pass[]>([])
  const [studentId, setStudentId] = useState('')
  const [fromRoom, setFromRoom] = useState('')
  const [to, setTo] = useState('')
  const [notes, setNotes] = useState('')
  const [maxDurationMin, setMaxDurationMin] = useState(10)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [now, setNow] = useState(Date.now())

  useEffect(() => {
    if (status === 'loading') return
    if (!session) router.push('/login')
    else if (session.user.role !== 'teacher') router.push('/dashboard')
  }, [session, status, router])

  const fetchAll = useCallback(async () => {
    const [sRes, pRes] = await Promise.all([
      fetch('/api/students', { cache: 'no-store' }),
      fetch('/api/passes', { cache: 'no-store' }),
    ])
    if (sRes.ok) {
      const data: Student[] = await sRes.json()
      setStudents(data)
      if (!fromRoom && data[0]?.teacher?.room) {
        setFromRoom(data[0].teacher.room)
      }
    }
    if (pRes.ok) {
      const data = await pRes.json()
      if (Array.isArray(data)) setPasses(data)
    }
  }, [fromRoom])

  useEffect(() => {
    if (session?.user?.role !== 'teacher') return
    fetchAll()
    const poll = setInterval(fetchAll, 5000)
    const tick = setInterval(() => setNow(Date.now()), 1000)
    return () => {
      clearInterval(poll)
      clearInterval(tick)
    }
  }, [session, fetchAll])

  const handleIssue = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setSuccess('')
    setLoading(true)
    try {
      const res = await fetch('/api/passes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentId, fromRoom, to, notes, maxDurationMin }),
      })
      const data = await res.json()
      if (res.ok) {
        setStudentId('')
        setTo('')
        setNotes('')
        setSuccess('Hall pass issued and timer started!')
        fetchAll()
      } else {
        setError(data.error || 'Could not issue pass')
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
    if (res.ok) fetchAll()
  }

  const handleLogout = async () => {
    await signOut({ redirect: false })
    router.push('/login')
  }

  if (status === 'loading' || !session || session.user.role !== 'teacher') {
    return <div className="min-h-screen flex items-center justify-center text-gray-500">Loading...</div>
  }

  const activePasses = passes.filter((p) => p.status === 'active' || p.status === 'recalled')
  const recentPasses = passes.filter((p) => p.status === 'returned' || p.status === 'revoked').slice(0, 8)
  const selectedStudent = students.find((s) => s.id === studentId)

  return (
    <div className="min-h-screen p-6">
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-wrap justify-between items-center gap-4 mb-6">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-700">
              HallPass Pro · TA Teacher
            </span>
            <h1 className="text-3xl font-bold text-gray-800">Issue & Track Hall Passes</h1>
            <p className="text-gray-600 text-sm mt-0.5">Welcome, {session.user.name} · Direct issue mode (no student requests)</p>
          </div>
          <button onClick={handleLogout} className="bg-red-500 hover:bg-red-600 text-white px-5 py-2 rounded-lg font-semibold transition">
            Logout
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 mb-6">
          {/* Issue Pass Form */}
          <div className="card lg:col-span-3">
            <h2 className="text-xl font-bold text-gray-800 mb-4">Create Pass for Student</h2>
            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm mb-4">
                {error}
              </div>
            )}
            {success && (
              <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-lg text-sm mb-4">
                {success}
              </div>
            )}
            <form onSubmit={handleIssue} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="label-text">Student</label>
                  <select
                    value={studentId}
                    onChange={(e) => setStudentId(e.target.value)}
                    className="input-field"
                    required
                  >
                    <option value="">Select a student...</option>
                    {students.map((s) => (
                      <option
                        key={s.id}
                        value={s.id}
                        disabled={s.activeHold || s.passes.length > 0}
                      >
                        {s.name} ({s.studentNumber})
                        {s.activeHold ? ' — ON HOLD' : s.passes.length > 0 ? ' — ALREADY OUT' : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label-text">From Room</label>
                  <input
                    type="text"
                    value={fromRoom}
                    onChange={(e) => setFromRoom(e.target.value)}
                    placeholder="e.g., 101"
                    className="input-field"
                    required
                  />
                </div>
              </div>

              {selectedStudent?.activeHold && (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded p-2">
                  Hold active: {selectedStudent.holdReason || 'Contact admin to lift or override.'}
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="label-text">Destination</label>
                  <input
                    type="text"
                    value={to}
                    onChange={(e) => setTo(e.target.value)}
                    placeholder="e.g., Nurse, Library"
                    className="input-field"
                    required
                  />
                </div>
                <div>
                  <label className="label-text">Time Limit (min)</label>
                  <input
                    type="number"
                    min={2}
                    max={60}
                    value={maxDurationMin}
                    onChange={(e) => setMaxDurationMin(Number(e.target.value))}
                    className="input-field"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {DESTINATIONS.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setTo(d)}
                    className={`px-3 py-1 rounded-full text-xs font-semibold border transition ${
                      to === d
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-emerald-50'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>

              <div>
                <label className="label-text">Notes (optional)</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional teacher note..."
                  className="input-field"
                />
              </div>

              <button type="submit" disabled={loading || !studentId} className="btn-primary w-full">
                {loading ? 'Issuing Pass...' : 'Issue Active Pass Now'}
              </button>
            </form>
          </div>

          {/* Roster Panel */}
          <div className="card lg:col-span-2">
            <h2 className="text-xl font-bold text-gray-800 mb-4">My Roster ({students.length})</h2>
            <div className="space-y-2.5 max-h-96 overflow-y-auto">
              {students.map((s) => {
                const isOut = s.passes.length > 0
                return (
                  <div
                    key={s.id}
                    className={`p-3 rounded-lg border flex justify-between items-center gap-2 ${
                      s.activeHold
                        ? 'bg-red-50 border-red-200'
                        : isOut
                        ? 'bg-emerald-50 border-emerald-200'
                        : 'bg-gray-50 border-gray-200'
                    }`}
                  >
                    <div>
                      <p className="font-semibold text-sm text-gray-800">{s.name}</p>
                      <p className="text-xs text-gray-500">
                        {s.studentNumber} {s.grade ? `· ${s.grade}` : ''}
                      </p>
                    </div>
                    {s.activeHold ? (
                      <span className="badge badge-hold">HOLD</span>
                    ) : isOut ? (
                      <span className="badge badge-active">Out: {s.passes[0].to}</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setStudentId(s.id)}
                        className="text-xs font-semibold text-emerald-700 hover:underline"
                      >
                        Select
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        </div>

        {/* Active Passes */}
        <div className="card mb-6">
          <h2 className="text-xl font-bold text-gray-800 mb-4">Active Passes ({activePasses.length})</h2>
          {activePasses.length === 0 ? (
            <p className="text-gray-500 text-center py-6">All students are currently in class.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {activePasses.map((pass) => {
                const overdue = (now - new Date(pass.issuedAt).getTime()) / 60000 >= pass.maxDurationMin
                return (
                  <div
                    key={pass.id}
                    className={`border-2 rounded-lg p-4 ${
                      pass.status === 'recalled'
                        ? 'border-orange-400 bg-orange-50'
                        : overdue
                        ? 'border-red-400 bg-red-50'
                        : 'border-emerald-200 bg-emerald-50'
                    }`}
                  >
                    <div className="flex justify-between items-start">
                      <div>
                        <p className="font-bold text-gray-800">{pass.student.name}</p>
                        <p className="text-sm text-gray-600">
                          Rm <strong>{pass.fromRoom}</strong> → <strong>{pass.to}</strong> (limit {pass.maxDurationMin}m)
                        </p>
                        {pass.notes && <p className="text-xs text-gray-600 mt-1">{pass.notes}</p>}
                        {pass.overrideReason && (
                          <p className="text-xs text-orange-700 font-medium mt-1">Admin: {pass.overrideReason}</p>
                        )}
                      </div>
                      <span className={`font-mono text-xl font-bold ${overdue ? 'text-red-700' : 'text-emerald-800'}`}>
                        {formatElapsed(pass.issuedAt, now)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center mt-3">
                      <span className="text-xs font-semibold text-gray-600">
                        {pass.status === 'recalled'
                          ? 'Recalled by Admin'
                          : overdue
                          ? `Overdue (>${pass.maxDurationMin}m)`
                          : 'Out of class'}
                      </span>
                      <button
                        onClick={() => handleReturn(pass.id)}
                        disabled={loading}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-1.5 rounded-lg text-sm font-semibold"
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

        {/* History */}
        <div className="card">
          <h2 className="text-xl font-bold text-gray-800 mb-4">Recent Passes</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b">
                <tr className="text-left text-gray-600">
                  <th className="px-4 py-2">Student</th>
                  <th className="px-4 py-2">Route</th>
                  <th className="px-4 py-2">Status</th>
                  <th className="px-4 py-2">Issued</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {recentPasses.map((pass) => (
                  <tr key={pass.id}>
                    <td className="px-4 py-2.5 font-medium">{pass.student.name}</td>
                    <td className="px-4 py-2.5 text-gray-600">
                      Rm {pass.fromRoom} → {pass.to}
                    </td>
                    <td className="px-4 py-2.5">
                      <span className={`badge ${pass.status === 'returned' ? 'badge-returned' : 'badge-revoked'}`}>
                        {pass.status}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-gray-500">{new Date(pass.issuedAt).toLocaleTimeString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}

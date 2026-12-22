'use client'

import { signOut } from 'next-auth/react'
import { useState, useEffect, useCallback } from 'react'

interface Pass {
  id: string
  student: { id: string; name: string; studentNumber: string; isOnHold: boolean }
  teacher: { name: string; room?: string | null }
  fromRoom: string
  to: string
  notes?: string | null
  maxDurationMin: number
  status: string
  issuedAt: string
  returnedAt?: string | null
  overrideReason?: string | null
}

interface Student {
  id: string
  name: string
  studentNumber: string
  grade?: string | null
  activeHold: boolean
  holdReason?: string | null
  holdUntil?: string | null
  teacher?: { name: string; room?: string | null } | null
  _count: { passes: number }
}

interface Insights {
  kpis: {
    total: number
    active: number
    returned: number
    revoked: number
    recalled: number
    overrides: number
    onHold: number
    avgDurationMin: number
  }
  overduePasses: Array<{ id: string; studentName: string; fromRoom: string; to: string; minutesOut: number; limit: number }>
  topDestinations: Array<{ name: string; count: number }>
  topStudents: Array<{ name: string; total: number; overdue: number; revoked: number; onHold: boolean }>
  teacherBreakdown: Array<{ name: string; issued: number; active: number }>
  peakHours: Array<{ hour: number; label: string; count: number }>
  auditLogs: Array<{ id: string; action: string; details: string; createdAt: string; actor: { name: string } }>
}

export default function AdminScreen() {
  const [tab, setTab] = useState<'passes' | 'insights' | 'holds'>('passes')
  const [passes, setPasses] = useState<Pass[]>([])
  const [students, setStudents] = useState<Student[]>([])
  const [insights, setInsights] = useState<Insights | null>(null)
  const [filterStatus, setFilterStatus] = useState('all')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(false)

  // Override modal
  const [overridePass, setOverridePass] = useState<Pass | null>(null)
  const [overrideStatus, setOverrideStatus] = useState<'active' | 'recalled' | 'revoked' | 'returned'>('recalled')
  const [overrideReason, setOverrideReason] = useState('')
  const [overrideError, setOverrideError] = useState('')

  // Hold modal
  const [holdStudent, setHoldStudent] = useState<Student | null>(null)
  const [holdReason, setHoldReason] = useState('')
  const [holdUntil, setHoldUntil] = useState('')

  // Add student modal
  const [showAddStudent, setShowAddStudent] = useState(false)
  const [newName, setNewName] = useState('')
  const [newNumber, setNewNumber] = useState('')
  const [newGrade, setNewGrade] = useState('')

  const fetchAll = useCallback(async () => {
    const [pRes, sRes, iRes] = await Promise.all([
      fetch('/api/passes', { cache: 'no-store' }),
      fetch('/api/students', { cache: 'no-store' }),
      fetch('/api/admin/insights', { cache: 'no-store' }),
    ])
    if (pRes.ok) {
      const d = await pRes.json()
      if (Array.isArray(d)) setPasses(d)
    }
    if (sRes.ok) {
      const d = await sRes.json()
      if (Array.isArray(d)) setStudents(d)
    }
    if (iRes.ok) setInsights(await iRes.json())
  }, [])

  useEffect(() => {
    fetchAll()
    const poll = setInterval(fetchAll, 5000)
    return () => clearInterval(poll)
  }, [fetchAll])

  const submitOverride = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!overridePass) return
    setLoading(true)
    setOverrideError('')
    const res = await fetch(`/api/passes/${overridePass.id}/override`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: overrideStatus, reason: overrideReason }),
    })
    setLoading(false)
    if (res.ok) {
      setOverridePass(null)
      setOverrideReason('')
      fetchAll()
    } else {
      const data = await res.json().catch(() => null)
      setOverrideError(data?.error || 'Could not change the pass. Please try again.')
    }
  }

  const placeHold = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!holdStudent) return
    setLoading(true)
    const res = await fetch('/api/admin/holds', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studentId: holdStudent.id,
        isOnHold: true,
        reason: holdReason,
        // The picker gives local time with no zone. Convert here, because the server runs in UTC.
        holdUntil: holdUntil ? new Date(holdUntil).toISOString() : null,
      }),
    })
    setLoading(false)
    if (res.ok) {
      setHoldStudent(null)
      setHoldReason('')
      setHoldUntil('')
      fetchAll()
    }
  }

  const liftHold = async (studentId: string) => {
    setLoading(true)
    await fetch('/api/admin/holds', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ studentId, isOnHold: false }),
    })
    setLoading(false)
    fetchAll()
  }

  const addStudent = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    const res = await fetch('/api/students', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newName, studentNumber: newNumber, grade: newGrade }),
    })
    setLoading(false)
    if (res.ok) {
      setShowAddStudent(false)
      setNewName('')
      setNewNumber('')
      setNewGrade('')
      fetchAll()
    }
  }

  const handleLogout = async () => {
    await signOut({ redirect: false })
    // A full page load, so nothing from this session stays in memory.
    window.location.assign('/login')
  }

  const filteredPasses = passes.filter((p) => {
    if (filterStatus !== 'all' && p.status !== filterStatus) return false
    if (search.trim()) {
      const q = search.toLowerCase()
      return (
        p.student.name.toLowerCase().includes(q) ||
        p.to.toLowerCase().includes(q) ||
        p.fromRoom.toLowerCase().includes(q) ||
        p.teacher.name.toLowerCase().includes(q)
      )
    }
    return true
  })

  const maxDest = Math.max(1, ...(insights?.topDestinations.map((d) => d.count) || [1]))
  const maxHour = Math.max(1, ...(insights?.peakHours.map((h) => h.count) || [1]))

  return (
    <div className="min-h-screen p-6">
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-wrap justify-between items-center gap-4 mb-6">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-700">
              HallPass Pro · TA Admin Console
            </span>
            <h1 className="text-3xl font-bold text-gray-800">Admin Oversight & Insights</h1>
            <p className="text-gray-600 text-sm mt-0.5">Monitor teacher-issued passes, place holds, and override decisions</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a href="/account/password" className="bg-gray-200 hover:bg-gray-300 text-gray-800 px-5 py-2 rounded-lg font-semibold transition">
              Change Password
            </a>
            <button onClick={handleLogout} className="bg-red-500 hover:bg-red-600 text-white px-5 py-2 rounded-lg font-semibold transition">
              Logout
            </button>
          </div>
        </div>

        {insights && insights.overduePasses.length > 0 && (
          <div className="mb-6 bg-red-50 border-2 border-red-300 rounded-xl p-4 flex flex-wrap justify-between items-center gap-3">
            <div>
              <p className="font-bold text-red-800">
                {insights.overduePasses.length} Overdue Pass{insights.overduePasses.length > 1 ? 'es' : ''}
              </p>
              <p className="text-sm text-red-700">
                {insights.overduePasses
                  .map((o) => `${o.studentName} (${o.to}, ${o.minutesOut}m / ${o.limit}m limit)`)
                  .join(' · ')}
              </p>
            </div>
            <button
              onClick={() => {
                setTab('passes')
                setFilterStatus('active')
              }}
              className="bg-red-600 hover:bg-red-700 text-white px-4 py-1.5 rounded-lg text-sm font-semibold"
            >
              View Active
            </button>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 mb-6">
          <div className="card p-4 text-center">
            <p className="text-xs text-gray-500 font-semibold">Total</p>
            <p className="text-2xl font-bold text-emerald-700">{insights?.kpis.total ?? passes.length}</p>
          </div>
          <div className="card p-4 text-center">
            <p className="text-xs text-gray-500 font-semibold">Active Now</p>
            <p className="text-2xl font-bold text-emerald-600">{insights?.kpis.active ?? 0}</p>
          </div>
          <div className="card p-4 text-center">
            <p className="text-xs text-gray-500 font-semibold">Revoked</p>
            <p className="text-2xl font-bold text-red-600">{insights?.kpis.revoked ?? 0}</p>
          </div>
          <div className="card p-4 text-center">
            <p className="text-xs text-gray-500 font-semibold">Avg Time</p>
            <p className="text-2xl font-bold text-teal-600">{insights?.kpis.avgDurationMin ?? 0}m</p>
          </div>
          <div className="card p-4 text-center">
            <p className="text-xs text-gray-500 font-semibold">On Hold</p>
            <p className="text-2xl font-bold text-red-700">{insights?.kpis.onHold ?? 0}</p>
          </div>
          <div className="card p-4 text-center">
            <p className="text-xs text-gray-500 font-semibold">Overrides</p>
            <p className="text-2xl font-bold text-orange-600">{insights?.kpis.overrides ?? 0}</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 mb-6">
          {[
            { id: 'passes', label: 'Passes & Overrides' },
            { id: 'insights', label: 'Insights & Analytics' },
            { id: 'holds', label: `Roster & Holds (${insights?.kpis.onHold ?? 0})` },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id as any)}
              className={`px-5 py-2.5 rounded-lg font-semibold text-sm transition ${
                tab === t.id
                  ? 'bg-emerald-600 text-white shadow'
                  : 'bg-white text-gray-700 hover:bg-emerald-50 border border-gray-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'passes' && (
          <div className="card">
            <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
              <h2 className="text-xl font-bold text-gray-800">All Issued Passes</h2>
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  placeholder="Search student, teacher, room..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm"
                />
                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value)}
                  className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm bg-white"
                >
                  <option value="all">All Statuses</option>
                  <option value="active">Active</option>
                  <option value="recalled">Recalled</option>
                  <option value="revoked">Revoked</option>
                  <option value="returned">Returned</option>
                </select>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 border-b">
                  <tr className="text-left text-gray-600">
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Route</th>
                    <th className="px-4 py-3">Issued By</th>
                    <th className="px-4 py-3">Limit</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filteredPasses.map((pass) => (
                    <tr key={pass.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3 font-semibold">
                        {pass.student.name}
                        {pass.student.isOnHold && <span className="ml-2 badge badge-hold">HOLD</span>}
                      </td>
                      <td className="px-4 py-3 text-gray-600">
                        Rm {pass.fromRoom} → {pass.to}
                        {pass.overrideReason && (
                          <p className="text-xs text-orange-700 font-medium">Override: {pass.overrideReason}</p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-gray-600">{pass.teacher.name}</td>
                      <td className="px-4 py-3 text-gray-600">{pass.maxDurationMin}m</td>
                      <td className="px-4 py-3">
                        <span
                          className={`badge ${
                            pass.status === 'active'
                              ? 'badge-active'
                              : pass.status === 'returned'
                              ? 'badge-returned'
                              : pass.status === 'recalled'
                              ? 'badge-recalled'
                              : 'badge-revoked'
                          }`}
                        >
                          {pass.status}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <button
                          onClick={() => {
                            setOverridePass(pass)
                            setOverrideError('')
                            setOverrideStatus(
                              pass.status === 'not confirmed' ? 'returned' : pass.status === 'active' ? 'recalled' : 'active'
                            )
                            setOverrideReason('')
                          }}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-lg text-xs font-semibold"
                        >
                          Override
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'insights' && insights && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="card">
                <h3 className="text-lg font-bold text-gray-800 mb-4">Top Destinations</h3>
                <div className="space-y-3">
                  {insights.topDestinations.map((d) => (
                    <div key={d.name}>
                      <div className="flex justify-between text-sm mb-1">
                        <span className="font-medium text-gray-700">{d.name}</span>
                        <span className="font-bold text-emerald-700">{d.count}</span>
                      </div>
                      <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-emerald-500 to-teal-600 rounded-full"
                          style={{ width: `${(d.count / maxDest) * 100}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="card">
                <h3 className="text-lg font-bold text-gray-800 mb-4">Activity by Hour</h3>
                <div className="flex items-end gap-2 h-40 pt-4">
                  {insights.peakHours.map((h) => (
                    <div key={h.hour} className="flex-1 flex flex-col items-center gap-1">
                      <span className="text-xs font-semibold text-gray-600">{h.count > 0 ? h.count : ''}</span>
                      <div className="w-full bg-gray-100 rounded-t h-24 flex items-end overflow-hidden">
                        <div
                          className="w-full bg-emerald-500 rounded-t"
                          style={{ height: `${h.count > 0 ? Math.max(12, (h.count / maxHour) * 100) : 0}%` }}
                        />
                      </div>
                      <span className="text-xs text-gray-500">{h.label}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="card">
                <h3 className="text-lg font-bold text-gray-800 mb-4">Most Active Students</h3>
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-b">
                    <tr className="text-left text-gray-600">
                      <th className="px-3 py-2">Student</th>
                      <th className="px-3 py-2 text-center">Total</th>
                      <th className="px-3 py-2 text-center">Overdue</th>
                      <th className="px-3 py-2 text-center">Revoked</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {insights.topStudents.map((s) => (
                      <tr key={s.name}>
                        <td className="px-3 py-2 font-medium">
                          {s.name}
                          {s.onHold && <span className="ml-2 badge badge-hold">HOLD</span>}
                        </td>
                        <td className="px-3 py-2 text-center font-bold text-emerald-700">{s.total}</td>
                        <td className="px-3 py-2 text-center text-orange-600">{s.overdue}</td>
                        <td className="px-3 py-2 text-center text-red-600">{s.revoked}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="card">
                <h3 className="text-lg font-bold text-gray-800 mb-4">Teacher Issuance</h3>
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-b">
                    <tr className="text-left text-gray-600">
                      <th className="px-3 py-2">Teacher</th>
                      <th className="px-3 py-2 text-center">Passes Issued</th>
                      <th className="px-3 py-2 text-center">Active Right Now</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {insights.teacherBreakdown.map((t) => (
                      <tr key={t.name}>
                        <td className="px-3 py-2 font-medium">{t.name}</td>
                        <td className="px-3 py-2 text-center font-bold text-emerald-700">{t.issued}</td>
                        <td className="px-3 py-2 text-center">{t.active}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="card">
              <h3 className="text-lg font-bold text-gray-800 mb-4">Audit Log</h3>
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {insights.auditLogs.map((log) => (
                  <div key={log.id} className="flex flex-wrap justify-between items-center text-sm border-b border-gray-100 pb-2">
                    <div>
                      <span className="inline-block px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 text-xs font-mono mr-2">
                        {log.action}
                      </span>
                      <span>{log.details}</span>
                    </div>
                    <span className="text-xs text-gray-500">
                      {log.actor.name} · {new Date(log.createdAt).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'holds' && (
          <div className="card">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-bold text-gray-800">Student Roster & Holds</h2>
              <button onClick={() => setShowAddStudent(true)} className="btn-primary text-sm py-2">
                + Add Student
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 border-b">
                  <tr className="text-left text-gray-600">
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Teacher</th>
                    <th className="px-4 py-3">Passes</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {students.map((s) => (
                    <tr key={s.id}>
                      <td className="px-4 py-3">
                        <p className="font-semibold">{s.name}</p>
                        <p className="text-xs text-gray-500">
                          {s.studentNumber} {s.grade ? `· ${s.grade}` : ''}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-gray-600">{s.teacher?.name || 'Unassigned'}</td>
                      <td className="px-4 py-3 font-semibold">{s._count.passes}</td>
                      <td className="px-4 py-3">
                        {s.activeHold ? (
                          <div>
                            <span className="badge badge-hold">ON HOLD</span>
                            {s.holdReason && <p className="text-xs text-red-700 mt-1">{s.holdReason}</p>}
                          </div>
                        ) : (
                          <span className="badge badge-active">Clear</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {s.activeHold ? (
                          <button
                            onClick={() => liftHold(s.id)}
                            disabled={loading}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-lg text-xs font-semibold"
                          >
                            Lift Hold
                          </button>
                        ) : (
                          <button
                            onClick={() => {
                              setHoldStudent(s)
                              setHoldReason('')
                              setHoldUntil('')
                            }}
                            className="bg-red-600 hover:bg-red-700 text-white px-3 py-1.5 rounded-lg text-xs font-semibold"
                          >
                            Place Hold
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {overridePass && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50">
          <form onSubmit={submitOverride} className="card w-full max-w-md space-y-4">
            <h3 className="text-xl font-bold text-gray-800">Admin Override</h3>
            <p className="text-sm text-gray-600">
              {overridePass.student.name} · Rm {overridePass.fromRoom} → {overridePass.to} (currently{' '}
              <strong>{overridePass.status}</strong>)
            </p>
            <div>
              <label className="label-text">New Status</label>
              <select
                value={overrideStatus}
                onChange={(e) => setOverrideStatus(e.target.value as any)}
                className="input-field"
              >
                <option value="recalled">Recall Active Pass (return now)</option>
                <option value="revoked">Revoke Pass</option>
                <option value="returned">Force Mark Returned</option>
                <option value="active">Re-activate Pass</option>
              </select>
            </div>
            <div>
              <label className="label-text">Reason</label>
              <textarea
                value={overrideReason}
                onChange={(e) => setOverrideReason(e.target.value)}
                className="input-field"
                rows={3}
                required
              />
            </div>
            {overrideError && (
              <p role="alert" className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
                {overrideError}
              </p>
            )}
            <div className="flex gap-2 justify-end">
              <button type="button" onClick={() => setOverridePass(null)} className="btn-secondary">
                Cancel
              </button>
              <button type="submit" disabled={loading} className="btn-primary">
                Apply Override
              </button>
            </div>
          </form>
        </div>
      )}

      {holdStudent && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50">
          <form onSubmit={placeHold} className="card w-full max-w-md space-y-4">
            <h3 className="text-xl font-bold text-gray-800">Place Hold on {holdStudent.name}</h3>
            <div>
              <label className="label-text">Reason</label>
              <textarea
                value={holdReason}
                onChange={(e) => setHoldReason(e.target.value)}
                className="input-field"
                rows={3}
                required
              />
            </div>
            <div>
              <label className="label-text">Expires At (optional)</label>
              <input
                type="datetime-local"
                value={holdUntil}
                onChange={(e) => setHoldUntil(e.target.value)}
                className="input-field"
              />
            </div>
            <div className="flex gap-2 justify-end">
              <button type="button" onClick={() => setHoldStudent(null)} className="btn-secondary">
                Cancel
              </button>
              <button type="submit" disabled={loading} className="bg-red-600 hover:bg-red-700 text-white px-5 py-2.5 rounded-lg font-semibold">
                Confirm Hold
              </button>
            </div>
          </form>
        </div>
      )}

      {showAddStudent && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50">
          <form onSubmit={addStudent} className="card w-full max-w-md space-y-4">
            <h3 className="text-xl font-bold text-gray-800">Add Roster Student</h3>
            <div>
              <label className="label-text">Full Name</label>
              <input value={newName} onChange={(e) => setNewName(e.target.value)} className="input-field" required />
            </div>
            <div>
              <label className="label-text">Student ID</label>
              <input value={newNumber} onChange={(e) => setNewNumber(e.target.value)} placeholder="S-3001" className="input-field" required />
            </div>
            <div>
              <label className="label-text">Grade (optional)</label>
              <input value={newGrade} onChange={(e) => setNewGrade(e.target.value)} placeholder="10th" className="input-field" />
            </div>
            <div className="flex gap-2 justify-end">
              <button type="button" onClick={() => setShowAddStudent(false)} className="btn-secondary">
                Cancel
              </button>
              <button type="submit" disabled={loading} className="btn-primary">
                Add Student
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

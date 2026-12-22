'use client'

import { signOut } from 'next-auth/react'
import { useState, useEffect, useCallback } from 'react'

interface Pass {
  id: string
  student: { id: string; name: string; grade?: string | null; isOnHold: boolean; holdUntil?: string | null }
  teacher?: { name: string; room?: string | null } | null
  overriddenBy?: { name: string } | null
  fromRoom: string
  to: string
  notes?: string | null
  status: string
  createdAt: string
  approvedAt?: string | null
  returnedAt?: string | null
  overrideReason?: string | null
}

interface HoldStudent {
  id: string
  name: string
  email: string
  grade?: string | null
  isOnHold: boolean
  activeHold: boolean
  holdReason?: string | null
  holdUntil?: string | null
  teacher?: { name: string; room?: string | null } | null
  holdBy?: { name: string } | null
  _count: { passes: number }
}

interface Insights {
  kpis: {
    total: number
    pending: number
    active: number
    denied: number
    returned: number
    recalled: number
    overrides: number
    onHold: number
    avgDurationMin: number
  }
  overduePasses: Array<{ id: string; studentName: string; fromRoom: string; to: string; minutesOut: number }>
  topDestinations: Array<{ name: string; count: number }>
  topStudents: Array<{ name: string; total: number; denied: number; overdue: number; onHold: boolean }>
  teacherBreakdown: Array<{ name: string; approved: number; denied: number; total: number }>
  peakHours: Array<{ hour: number; label: string; count: number }>
  auditLogs: Array<{ id: string; action: string; details: string; createdAt: string; actor: { name: string } }>
}

export default function AdminScreen() {
  const [tab, setTab] = useState<'passes' | 'insights' | 'holds'>('passes')
  const [passes, setPasses] = useState<Pass[]>([])
  const [students, setStudents] = useState<HoldStudent[]>([])
  const [insights, setInsights] = useState<Insights | null>(null)
  const [filterStatus, setFilterStatus] = useState('all')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(false)

  // Override modal state
  const [overridePass, setOverridePass] = useState<Pass | null>(null)
  const [overrideStatus, setOverrideStatus] = useState<'approved' | 'denied' | 'recalled' | 'returned'>('approved')
  const [overrideReason, setOverrideReason] = useState('')
  const [overrideError, setOverrideError] = useState('')

  // Hold modal state
  const [holdStudent, setHoldStudent] = useState<HoldStudent | null>(null)
  const [holdReason, setHoldReason] = useState('')
  const [holdUntil, setHoldUntil] = useState('')

  const fetchAll = useCallback(async () => {
    const [pRes, hRes, iRes] = await Promise.all([
      fetch('/api/passes', { cache: 'no-store' }),
      fetch('/api/admin/holds', { cache: 'no-store' }),
      fetch('/api/admin/insights', { cache: 'no-store' }),
    ])
    if (pRes.ok) {
      const data = await pRes.json()
      if (Array.isArray(data)) setPasses(data)
    }
    if (hRes.ok) {
      const data = await hRes.json()
      if (Array.isArray(data)) setStudents(data)
    }
    if (iRes.ok) {
      setInsights(await iRes.json())
    }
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

  const getBadge = (passStatus: string) => {
    const map: Record<string, string> = {
      pending: 'badge-pending',
      approved: 'badge-approved',
      denied: 'badge-denied',
      returned: 'badge-returned',
      recalled: 'badge-recalled',
    }
    return <span className={`badge ${map[passStatus] || 'bg-gray-100 text-gray-700'}`}>{passStatus}</span>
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
        (p.teacher?.name || '').toLowerCase().includes(q)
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
            <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
              HallPass Pro · STA Admin Console
            </span>
            <h1 className="text-3xl font-bold text-gray-800">Admin Oversight & Insights</h1>
            <p className="text-gray-600 text-sm mt-0.5">Full visibility, teacher overrides, student holds, and analytics</p>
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

        {/* Overdue Alert */}
        {insights && insights.overduePasses.length > 0 && (
          <div className="mb-6 bg-red-50 border-2 border-red-300 rounded-xl p-4 flex flex-wrap justify-between items-center gap-3">
            <div>
              <p className="font-bold text-red-800">
                {insights.overduePasses.length} Overdue Hall Pass{insights.overduePasses.length > 1 ? 'es' : ''} (&gt;10 min)
              </p>
              <p className="text-sm text-red-700">
                {insights.overduePasses
                  .map((o) => `${o.studentName} (${o.to}, ${o.minutesOut}m)`)
                  .join(' · ')}
              </p>
            </div>
            <button
              onClick={() => {
                setTab('passes')
                setFilterStatus('approved')
              }}
              className="bg-red-600 hover:bg-red-700 text-white px-4 py-1.5 rounded-lg text-sm font-semibold"
            >
              Review Active
            </button>
          </div>
        )}

        {/* KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 mb-6">
          <div className="card p-4 text-center">
            <p className="text-xs text-gray-500 font-semibold">Total</p>
            <p className="text-2xl font-bold text-indigo-600">{insights?.kpis.total ?? passes.length}</p>
          </div>
          <div className="card p-4 text-center">
            <p className="text-xs text-gray-500 font-semibold">Pending</p>
            <p className="text-2xl font-bold text-yellow-600">{insights?.kpis.pending ?? 0}</p>
          </div>
          <div className="card p-4 text-center">
            <p className="text-xs text-gray-500 font-semibold">Active</p>
            <p className="text-2xl font-bold text-green-600">{insights?.kpis.active ?? 0}</p>
          </div>
          <div className="card p-4 text-center">
            <p className="text-xs text-gray-500 font-semibold">Denied</p>
            <p className="text-2xl font-bold text-red-600">{insights?.kpis.denied ?? 0}</p>
          </div>
          <div className="card p-4 text-center">
            <p className="text-xs text-gray-500 font-semibold">Avg Time</p>
            <p className="text-2xl font-bold text-blue-600">{insights?.kpis.avgDurationMin ?? 0}m</p>
          </div>
          <div className="card p-4 text-center">
            <p className="text-xs text-gray-500 font-semibold">On Hold</p>
            <p className="text-2xl font-bold text-red-700">{insights?.kpis.onHold ?? 0}</p>
          </div>
          <div className="card p-4 text-center">
            <p className="text-xs text-gray-500 font-semibold">Overrides</p>
            <p className="text-2xl font-bold text-purple-600">{insights?.kpis.overrides ?? 0}</p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex gap-2 mb-6">
          {[
            { id: 'passes', label: 'Passes & Overrides' },
            { id: 'insights', label: 'Insights & Analytics' },
            { id: 'holds', label: `Student Holds (${insights?.kpis.onHold ?? 0})` },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id as any)}
              className={`px-5 py-2.5 rounded-lg font-semibold text-sm transition ${
                tab === t.id
                  ? 'bg-indigo-600 text-white shadow'
                  : 'bg-white text-gray-700 hover:bg-indigo-50 border border-gray-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'passes' && (
          <div className="card">
            <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
              <h2 className="text-xl font-bold text-gray-800">All Hall Passes</h2>
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  placeholder="Search student, room, teacher..."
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
                  <option value="pending">Pending</option>
                  <option value="approved">Active</option>
                  <option value="denied">Denied</option>
                  <option value="recalled">Recalled</option>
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
                    <th className="px-4 py-3">Teacher</th>
                    <th className="px-4 py-3">Notes</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filteredPasses.map((pass) => (
                    <tr key={pass.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3 font-semibold text-gray-800">
                        {pass.student.name}
                        {pass.student.isOnHold && <span className="ml-2 badge badge-hold">HOLD</span>}
                      </td>
                      <td className="px-4 py-3 text-gray-600">
                        Rm {pass.fromRoom} → {pass.to}
                      </td>
                      <td className="px-4 py-3 text-gray-600">{pass.teacher?.name || '—'}</td>
                      <td className="px-4 py-3 text-gray-600 max-w-xs">
                        {pass.notes || '—'}
                        {pass.overrideReason && (
                          <p className="text-xs text-purple-700 font-medium mt-0.5">
                            Override: {pass.overrideReason}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">{getBadge(pass.status)}</td>
                      <td className="px-4 py-3">
                        <button
                          onClick={() => {
                            setOverridePass(pass)
                            setOverrideError('')
                            setOverrideStatus(
                              pass.status === 'not confirmed' ? 'returned' : pass.status === 'denied' || pass.status === 'pending' ? 'approved' : 'recalled'
                            )
                            setOverrideReason('')
                          }}
                          className="bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 rounded-lg text-xs font-semibold transition"
                        >
                          Override
                        </button>
                      </td>
                    </tr>
                  ))}
                  {filteredPasses.length === 0 && (
                    <tr>
                      <td colSpan={6} className="text-center text-gray-500 py-8">
                        No matching passes.
                      </td>
                    </tr>
                  )}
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
                        <span className="font-bold text-indigo-600">{d.count}</span>
                      </div>
                      <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-blue-500 to-indigo-600 rounded-full"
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
                          className="w-full bg-indigo-500 rounded-t transition-all"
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
                      <th className="px-3 py-2 text-center">Denied</th>
                      <th className="px-3 py-2 text-center">Overdue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {insights.topStudents.map((s) => (
                      <tr key={s.name}>
                        <td className="px-3 py-2 font-medium">
                          {s.name}
                          {s.onHold && <span className="ml-2 badge badge-hold">HOLD</span>}
                        </td>
                        <td className="px-3 py-2 text-center font-bold text-indigo-600">{s.total}</td>
                        <td className="px-3 py-2 text-center text-red-600">{s.denied}</td>
                        <td className="px-3 py-2 text-center text-orange-600">{s.overdue}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="card">
                <h3 className="text-lg font-bold text-gray-800 mb-4">Teacher Activity</h3>
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-b">
                    <tr className="text-left text-gray-600">
                      <th className="px-3 py-2">Teacher</th>
                      <th className="px-3 py-2 text-center">Total</th>
                      <th className="px-3 py-2 text-center">Approved</th>
                      <th className="px-3 py-2 text-center">Denied</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {insights.teacherBreakdown.map((t) => (
                      <tr key={t.name}>
                        <td className="px-3 py-2 font-medium">{t.name}</td>
                        <td className="px-3 py-2 text-center font-bold">{t.total}</td>
                        <td className="px-3 py-2 text-center text-green-600">{t.approved}</td>
                        <td className="px-3 py-2 text-center text-red-600">{t.denied}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="card">
              <h3 className="text-lg font-bold text-gray-800 mb-4">Audit Log (Overrides, Holds & Actions)</h3>
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {insights.auditLogs.map((log) => (
                  <div key={log.id} className="flex flex-wrap justify-between items-center text-sm border-b border-gray-100 pb-2">
                    <div>
                      <span className="inline-block px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 text-xs font-mono mr-2">
                        {log.action}
                      </span>
                      <span className="text-gray-800">{log.details}</span>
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
            <h2 className="text-xl font-bold text-gray-800 mb-4">Manage Student Hall Pass Holds</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 border-b">
                  <tr className="text-left text-gray-600">
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Teacher</th>
                    <th className="px-4 py-3">Total Passes</th>
                    <th className="px-4 py-3">Hold Status</th>
                    <th className="px-4 py-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {students.map((s) => (
                    <tr key={s.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-gray-800">{s.name}</p>
                        <p className="text-xs text-gray-500">
                          {s.grade ? `${s.grade} · ` : ''}{s.email}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-gray-600">{s.teacher?.name || '—'}</td>
                      <td className="px-4 py-3 text-gray-700 font-semibold">{s._count.passes}</td>
                      <td className="px-4 py-3">
                        {s.activeHold ? (
                          <div>
                            <span className="badge badge-hold">ON HOLD</span>
                            {s.holdReason && <p className="text-xs text-red-700 mt-1">{s.holdReason}</p>}
                            {s.holdUntil && (
                              <p className="text-xs text-gray-500">Until: {new Date(s.holdUntil).toLocaleString()}</p>
                            )}
                          </div>
                        ) : (
                          <span className="badge badge-approved">Clear</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {s.activeHold ? (
                          <button
                            onClick={() => liftHold(s.id)}
                            disabled={loading}
                            className="bg-green-600 hover:bg-green-700 text-white px-3 py-1.5 rounded-lg text-xs font-semibold"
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

      {/* Override Modal */}
      {overridePass && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50">
          <form onSubmit={submitOverride} className="card w-full max-w-md space-y-4">
            <h3 className="text-xl font-bold text-gray-800">Admin Override</h3>
            <p className="text-sm text-gray-600">
              {overridePass.student.name} · Room {overridePass.fromRoom} → {overridePass.to} (currently{' '}
              <strong>{overridePass.status}</strong>)
            </p>
            <div>
              <label className="label-text">New Status</label>
              <select
                value={overrideStatus}
                onChange={(e) => setOverrideStatus(e.target.value as any)}
                className="input-field"
              >
                <option value="approved">Force Approve (bypass teacher / hold)</option>
                <option value="denied">Force Deny</option>
                <option value="recalled">Recall Active Pass (return now)</option>
                <option value="returned">Force Mark Returned</option>
              </select>
            </div>
            <div>
              <label className="label-text">Override Reason (logged in audit trail)</label>
              <textarea
                value={overrideReason}
                onChange={(e) => setOverrideReason(e.target.value)}
                placeholder="e.g., Medical clearance approved by nurse"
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

      {/* Place Hold Modal */}
      {holdStudent && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50">
          <form onSubmit={placeHold} className="card w-full max-w-md space-y-4">
            <h3 className="text-xl font-bold text-gray-800">Place Hold on {holdStudent.name}</h3>
            <div>
              <label className="label-text">Reason</label>
              <textarea
                value={holdReason}
                onChange={(e) => setHoldReason(e.target.value)}
                placeholder="e.g., Repeated overdue returns"
                className="input-field"
                rows={3}
                required
              />
            </div>
            <div>
              <label className="label-text">Expires At (optional — leave blank for manual lift)</label>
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
    </div>
  )
}

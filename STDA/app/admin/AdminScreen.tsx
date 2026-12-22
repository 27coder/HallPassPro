'use client'

import { signOut } from 'next-auth/react'
import { useState, useEffect, useCallback } from 'react'

interface Pass {
  id: string
  student: { name: string; isOnHold: boolean }
  teacher?: { name: string } | null
  destination: { name: string; room: string }
  fromRoom: string
  destinationNote?: string | null
  status: string
  overrideReason?: string | null
}

interface HoldStudent {
  id: string
  name: string
  email: string
  grade?: string | null
  activeHold: boolean
  holdReason?: string | null
  teacher?: { name: string } | null
  _count: { passes: number }
}

interface Insights {
  kpis: {
    total: number
    pending: number
    inTransitOut: number
    atDestination: number
    returning: number
    returned: number
    onHold: number
    overrides: number
    avgTransitOutMin: number
    avgVisitMin: number
    avgTransitBackMin: number
  }
  transitAlerts: Array<{ id: string; studentName: string; destinationName: string; leg: string; minutes: number }>
  destinations: Array<{ id: string; name: string; room: string; capacity: number; occupancy: number; isOpen: boolean }>
  auditLogs: Array<{ id: string; action: string; details: string; createdAt: string; actor: { name: string } }>
}

export default function AdminScreen() {
  const [tab, setTab] = useState<'passes' | 'insights' | 'holds'>('passes')
  const [passes, setPasses] = useState<Pass[]>([])
  const [students, setStudents] = useState<HoldStudent[]>([])
  const [insights, setInsights] = useState<Insights | null>(null)
  const [loading, setLoading] = useState(false)

  const [overridePass, setOverridePass] = useState<Pass | null>(null)
  const [overrideStatus, setOverrideStatus] = useState('recalled')
  const [overrideReason, setOverrideReason] = useState('')
  const [overrideError, setOverrideError] = useState('')

  const [holdStudent, setHoldStudent] = useState<HoldStudent | null>(null)
  const [holdReason, setHoldReason] = useState('')

  const fetchAll = useCallback(async () => {
    const [pRes, hRes, iRes] = await Promise.all([
      fetch('/api/passes', { cache: 'no-store' }),
      fetch('/api/admin/holds', { cache: 'no-store' }),
      fetch('/api/admin/insights', { cache: 'no-store' }),
    ])
    if (pRes.ok) {
      const d = await pRes.json()
      if (Array.isArray(d)) setPasses(d)
    }
    if (hRes.ok) {
      const d = await hRes.json()
      if (Array.isArray(d)) setStudents(d)
    }
    if (iRes.ok) setInsights(await iRes.json())
  }, [])

  useEffect(() => {
    fetchAll()
    const poll = setInterval(fetchAll, 4000)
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
    await fetch('/api/admin/holds', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ studentId: holdStudent.id, isOnHold: true, reason: holdReason }),
    })
    setLoading(false)
    setHoldStudent(null)
    setHoldReason('')
    fetchAll()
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

  const handleLogout = async () => {
    await signOut({ redirect: false })
    // A full page load, so nothing from this session stays in memory.
    window.location.assign('/login')
  }

  return (
    <div className="min-h-screen p-6">
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-wrap justify-between items-center gap-4 mb-6">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-violet-700">
              HallPass Pro · STDA Admin Console
            </span>
            <h1 className="text-3xl font-bold text-gray-800">Chain-of-Custody Command Center</h1>
            <p className="text-gray-600 text-sm">3-leg transit analytics, live occupancy, overrides &amp; student holds</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a href="/account/password" className="bg-gray-200 hover:bg-gray-300 text-gray-800 px-5 py-2 rounded-lg font-semibold transition">
              Change Password
            </a>
            <button onClick={handleLogout} className="bg-red-500 hover:bg-red-600 text-white px-5 py-2 rounded-lg font-semibold">
              Logout
            </button>
          </div>
        </div>

        {insights && insights.transitAlerts.length > 0 && (
          <div className="mb-6 bg-red-50 border-2 border-red-300 rounded-xl p-4">
            <p className="font-bold text-red-800">
              {insights.transitAlerts.length} Transit Alert{insights.transitAlerts.length > 1 ? 's' : ''} (&gt;3 min between checkpoints)
            </p>
            <p className="text-sm text-red-700 mt-0.5">
              {insights.transitAlerts
                .map((a) => `${a.studentName} (${a.leg}: ${a.destinationName}, ${a.minutes}m)`)
                .join(' · ')}
            </p>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 mb-6">
          <div className="card p-4 text-center">
            <p className="text-xs text-gray-500 font-semibold">In Transit Out</p>
            <p className="text-2xl font-bold text-amber-600">{insights?.kpis.inTransitOut ?? 0}</p>
          </div>
          <div className="card p-4 text-center">
            <p className="text-xs text-gray-500 font-semibold">At Destination</p>
            <p className="text-2xl font-bold text-violet-700">{insights?.kpis.atDestination ?? 0}</p>
          </div>
          <div className="card p-4 text-center">
            <p className="text-xs text-gray-500 font-semibold">Returning</p>
            <p className="text-2xl font-bold text-sky-600">{insights?.kpis.returning ?? 0}</p>
          </div>
          <div className="card p-4 text-center">
            <p className="text-xs text-gray-500 font-semibold">Avg Transit Out</p>
            <p className="text-2xl font-bold text-amber-700">{insights?.kpis.avgTransitOutMin ?? 0}m</p>
          </div>
          <div className="card p-4 text-center">
            <p className="text-xs text-gray-500 font-semibold">Avg Visit</p>
            <p className="text-2xl font-bold text-violet-700">{insights?.kpis.avgVisitMin ?? 0}m</p>
          </div>
          <div className="card p-4 text-center">
            <p className="text-xs text-gray-500 font-semibold">Avg Return</p>
            <p className="text-2xl font-bold text-sky-700">{insights?.kpis.avgTransitBackMin ?? 0}m</p>
          </div>
        </div>

        <div className="flex gap-2 mb-6">
          {[
            { id: 'passes', label: 'All Passes & Overrides' },
            { id: 'insights', label: 'Destinations & Audit Log' },
            { id: 'holds', label: `Student Holds (${insights?.kpis.onHold ?? 0})` },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id as any)}
              className={`px-5 py-2.5 rounded-lg font-semibold text-sm transition ${
                tab === t.id
                  ? 'bg-violet-600 text-white shadow'
                  : 'bg-white text-gray-700 hover:bg-violet-50 border border-gray-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'passes' && (
          <div className="card overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b">
                <tr className="text-left text-gray-600">
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">From → Destination</th>
                  <th className="px-4 py-3">Stage</th>
                  <th className="px-4 py-3">Notes</th>
                  <th className="px-4 py-3">Override</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {passes.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3 font-semibold">{p.student.name}</td>
                    <td className="px-4 py-3 text-gray-600">
                      Rm {p.fromRoom} → {p.destination.name} ({p.destination.room})
                    </td>
                    <td className="px-4 py-3">
                      <span className="badge badge-arrived">{p.status.replace(/_/g, ' ')}</span>
                    </td>
                    <td className="px-4 py-3 text-gray-600">
                      {p.destinationNote || '—'}
                      {p.overrideReason && <p className="text-xs text-purple-700 font-medium">Override: {p.overrideReason}</p>}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => {
                          setOverridePass(p)
                          setOverrideError('')
                          setOverrideStatus(
                            p.status === 'not confirmed' ? 'returned' : p.status === 'pending' ? 'in_transit_out' : 'recalled'
                          )
                          setOverrideReason('')
                        }}
                        className="bg-violet-600 hover:bg-violet-700 text-white px-3 py-1.5 rounded-lg text-xs font-semibold"
                      >
                        Override
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'insights' && insights && (
          <div className="space-y-6">
            <div className="card">
              <h2 className="text-xl font-bold text-gray-800 mb-4">Live Destination Occupancy</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {insights.destinations.map((d) => (
                  <div key={d.id} className="border rounded-xl p-4">
                    <div className="flex justify-between items-center mb-2">
                      <span className="font-bold text-gray-800">{d.name}</span>
                      <span className={`badge ${d.isOpen ? 'badge-returned' : 'badge-denied'}`}>
                        {d.isOpen ? 'Open' : 'Closed'}
                      </span>
                    </div>
                    <p className="text-xs text-gray-500 mb-2">Room {d.room}</p>
                    <p className="text-2xl font-bold text-violet-700">
                      {d.occupancy} / {d.capacity}
                    </p>
                    <div className="h-2 bg-gray-100 rounded-full mt-2 overflow-hidden">
                      <div
                        className="h-full bg-violet-600"
                        style={{ width: `${Math.min(100, (d.occupancy / d.capacity) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="card">
              <h2 className="text-xl font-bold text-gray-800 mb-4">Audit Log</h2>
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {insights.auditLogs.map((log) => (
                  <div key={log.id} className="flex flex-wrap justify-between items-center text-sm border-b border-gray-100 pb-2">
                    <div>
                      <span className="inline-block px-2 py-0.5 rounded bg-violet-50 text-violet-700 text-xs font-mono mr-2">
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
          <div className="card overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b">
                <tr className="text-left text-gray-600">
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Passes</th>
                  <th className="px-4 py-3">Hold Status</th>
                  <th className="px-4 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {students.map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-3 font-semibold">{s.name}</td>
                    <td className="px-4 py-3">{s._count.passes}</td>
                    <td className="px-4 py-3">
                      {s.activeHold ? (
                        <div>
                          <span className="badge badge-hold">ON HOLD</span>
                          <p className="text-xs text-red-700 mt-1">{s.holdReason}</p>
                        </div>
                      ) : (
                        <span className="badge badge-returned">Clear</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {s.activeHold ? (
                        <button onClick={() => liftHold(s.id)} disabled={loading} className="bg-green-600 text-white px-3 py-1.5 rounded-lg text-xs font-semibold">
                          Lift Hold
                        </button>
                      ) : (
                        <button onClick={() => { setHoldStudent(s); setHoldReason('') }} className="bg-red-600 text-white px-3 py-1.5 rounded-lg text-xs font-semibold">
                          Place Hold
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {overridePass && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50">
          <form onSubmit={submitOverride} className="card w-full max-w-md space-y-4">
            <h3 className="text-xl font-bold">Admin Override</h3>
            <p className="text-sm text-gray-600">
              {overridePass.student.name} → {overridePass.destination.name} ({overridePass.status})
            </p>
            <select value={overrideStatus} onChange={(e) => setOverrideStatus(e.target.value)} className="input-field">
              <option value="in_transit_out">Approve / Set In Transit Out</option>
              <option value="at_destination">Force Check In at Destination</option>
              <option value="returning">Force Send Back (Returning)</option>
              <option value="returned">Force Mark Returned</option>
              <option value="recalled">Recall Immediately</option>
              <option value="denied">Force Deny</option>
            </select>
            <textarea
              value={overrideReason}
              onChange={(e) => setOverrideReason(e.target.value)}
              placeholder="Override reason..."
              className="input-field"
              rows={3}
              required
            />
            {overrideError && (
              <p role="alert" className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
                {overrideError}
              </p>
            )}
            <div className="flex gap-2 justify-end">
              <button type="button" onClick={() => setOverridePass(null)} className="btn-secondary">Cancel</button>
              <button type="submit" disabled={loading} className="btn-primary">Apply</button>
            </div>
          </form>
        </div>
      )}

      {holdStudent && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50">
          <form onSubmit={placeHold} className="card w-full max-w-md space-y-4">
            <h3 className="text-xl font-bold">Place Hold on {holdStudent.name}</h3>
            <textarea
              value={holdReason}
              onChange={(e) => setHoldReason(e.target.value)}
              placeholder="Reason for hold..."
              className="input-field"
              rows={3}
              required
            />
            <div className="flex gap-2 justify-end">
              <button type="button" onClick={() => setHoldStudent(null)} className="btn-secondary">Cancel</button>
              <button type="submit" disabled={loading} className="bg-red-600 text-white px-5 py-2.5 rounded-lg font-semibold">Confirm Hold</button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

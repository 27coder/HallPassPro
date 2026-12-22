'use client'

import { useSession, signOut } from 'next-auth/react'
import { useRouter } from 'next/navigation'
import { useState, useEffect, useCallback } from 'react'

interface Pass {
  id: string
  student: { name: string; isOnHold: boolean; holdUntil?: string | null; holdReason?: string | null }
  destination: { name: string; room: string }
  fromRoom: string
  notes?: string | null
  destinationNote?: string | null
  status: string
  approvedAt?: string | null
  arrivedAt?: string | null
  departedDestAt?: string | null
}

function fmt(start?: string | null, now = Date.now()) {
  if (!start) return '0:00'
  const sec = Math.max(0, Math.floor((now - new Date(start).getTime()) / 1000))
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
    const poll = setInterval(fetchPasses, 4000)
    const tick = setInterval(() => setNow(Date.now()), 1000)
    return () => {
      clearInterval(poll)
      clearInterval(tick)
    }
  }, [session, fetchPasses])

  const act = async (id: string, action: 'approve' | 'deny' | 'return') => {
    setError('')
    setLoading(true)
    const res = await fetch(`/api/passes/${id}/${action}`, { method: 'PUT' })
    setLoading(false)
    if (!res.ok) {
      const d = await res.json()
      setError(d.error || 'Action failed')
    } else {
      fetchPasses()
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
  const inTransitOut = passes.filter((p) => p.status === 'in_transit_out')
  const atDest = passes.filter((p) => p.status === 'at_destination')
  const returning = passes.filter((p) => p.status === 'returning' || p.status === 'recalled')

  return (
    <div className="min-h-screen p-6">
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-wrap justify-between items-center gap-4 mb-6">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-violet-700">
              HallPass Pro · STDA Teacher
            </span>
            <h1 className="text-3xl font-bold text-gray-800">Live Trip Verification Board</h1>
            <p className="text-gray-600 text-sm">See exactly who is walking, who arrived, and who is heading back</p>
          </div>
          <button onClick={handleLogout} className="bg-red-500 hover:bg-red-600 text-white px-5 py-2 rounded-lg font-semibold">
            Logout
          </button>
        </div>

        {error && <div className="mb-4 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">{error}</div>}

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {/* Column 1: Pending */}
          <div className="card p-4">
            <h2 className="font-bold text-gray-800 mb-3 flex justify-between">
              <span>1. Pending</span>
              <span className="badge badge-pending">{pending.length}</span>
            </h2>
            <div className="space-y-3">
              {pending.map((p) => (
                <div key={p.id} className="p-3 rounded-lg border-2 border-yellow-200 bg-yellow-50">
                  <p className="font-bold text-sm">{p.student.name}</p>
                  <p className="text-xs text-gray-600">→ {p.destination.name}</p>
                  {p.notes && <p className="text-xs text-gray-600 mt-1">{p.notes}</p>}
                  <div className="flex gap-2 mt-3">
                    <button onClick={() => act(p.id, 'approve')} disabled={loading} className="flex-1 bg-violet-600 hover:bg-violet-700 text-white py-1.5 rounded text-xs font-semibold">
                      Approve
                    </button>
                    <button onClick={() => act(p.id, 'deny')} disabled={loading} className="flex-1 bg-red-500 hover:bg-red-600 text-white py-1.5 rounded text-xs font-semibold">
                      Deny
                    </button>
                  </div>
                </div>
              ))}
              {pending.length === 0 && <p className="text-xs text-gray-400 text-center py-6">None waiting</p>}
            </div>
          </div>

          {/* Column 2: In Transit Out */}
          <div className="card p-4">
            <h2 className="font-bold text-gray-800 mb-3 flex justify-between">
              <span>2. In Transit Out</span>
              <span className="badge badge-transit">{inTransitOut.length}</span>
            </h2>
            <div className="space-y-3">
              {inTransitOut.map((p) => {
                const late = p.approvedAt && (now - new Date(p.approvedAt).getTime()) / 60000 >= 3
                return (
                  <div key={p.id} className={`p-3 rounded-lg border-2 ${late ? 'border-red-400 bg-red-50' : 'border-amber-200 bg-amber-50'}`}>
                    <div className="flex justify-between">
                      <p className="font-bold text-sm">{p.student.name}</p>
                      <span className={`font-mono text-xs font-bold ${late ? 'text-red-700' : 'text-amber-800'}`}>
                        {fmt(p.approvedAt, now)}
                      </span>
                    </div>
                    <p className="text-xs text-gray-600">Walking to {p.destination.name}</p>
                    {late && <p className="text-[11px] font-bold text-red-700 mt-1">Transit alert (&gt;3m no check-in)</p>}
                  </div>
                )
              })}
              {inTransitOut.length === 0 && <p className="text-xs text-gray-400 text-center py-6">No one in transit</p>}
            </div>
          </div>

          {/* Column 3: Checked In at Destination */}
          <div className="card p-4">
            <h2 className="font-bold text-gray-800 mb-3 flex justify-between">
              <span>3. At Destination</span>
              <span className="badge badge-arrived">{atDest.length}</span>
            </h2>
            <div className="space-y-3">
              {atDest.map((p) => (
                <div key={p.id} className="p-3 rounded-lg border-2 border-violet-200 bg-violet-50">
                  <div className="flex justify-between">
                    <p className="font-bold text-sm">{p.student.name}</p>
                    <span className="font-mono text-xs font-bold text-violet-800">{fmt(p.arrivedAt, now)}</span>
                  </div>
                  <p className="text-xs text-gray-600">Checked in at {p.destination.name}</p>
                </div>
              ))}
              {atDest.length === 0 && <p className="text-xs text-gray-400 text-center py-6">None checked in</p>}
            </div>
          </div>

          {/* Column 4: Returning */}
          <div className="card p-4">
            <h2 className="font-bold text-gray-800 mb-3 flex justify-between">
              <span>4. Returning</span>
              <span className="badge badge-returning">{returning.length}</span>
            </h2>
            <div className="space-y-3">
              {returning.map((p) => (
                <div key={p.id} className="p-3 rounded-lg border-2 border-sky-200 bg-sky-50">
                  <div className="flex justify-between">
                    <p className="font-bold text-sm">{p.student.name}</p>
                    <span className="font-mono text-xs font-bold text-sky-800">{fmt(p.departedDestAt, now)}</span>
                  </div>
                  <p className="text-xs text-gray-600">Leaving {p.destination.name}</p>
                  {p.destinationNote && <p className="text-xs text-sky-800 mt-1">Note: {p.destinationNote}</p>}
                  <button
                    onClick={() => act(p.id, 'return')}
                    disabled={loading}
                    className="w-full mt-2 bg-green-600 hover:bg-green-700 text-white py-1.5 rounded text-xs font-semibold"
                  >
                    Confirm Back in Class
                  </button>
                </div>
              ))}
              {returning.length === 0 && <p className="text-xs text-gray-400 text-center py-6">None returning</p>}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

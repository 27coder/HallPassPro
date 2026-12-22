'use client'

import { useSession, signOut } from 'next-auth/react'
import { useRouter } from 'next/navigation'
import { useState, useEffect, useCallback } from 'react'

interface DestInfo {
  id: string
  name: string
  room: string
  capacity: number
  maxVisitMin: number
  isOpen: boolean
}

interface Pass {
  id: string
  student: { name: string; grade?: string | null }
  teacher?: { name: string; room?: string | null } | null
  fromRoom: string
  notes?: string | null
  destinationNote?: string | null
  status: string
  approvedAt?: string | null
  arrivedAt?: string | null
}

function fmt(start?: string | null, now = Date.now()) {
  if (!start) return '0:00'
  const sec = Math.max(0, Math.floor((now - new Date(start).getTime()) / 1000))
  return `${Math.floor(sec / 60)}:${(sec % 60).toString().padStart(2, '0')}`
}

export default function DestinationDashboard() {
  const { data: session, status } = useSession()
  const router = useRouter()
  const [dest, setDest] = useState<DestInfo | null>(null)
  const [passes, setPasses] = useState<Pass[]>([])
  const [noteById, setNoteById] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(false)
  const [now, setNow] = useState(Date.now())

  useEffect(() => {
    if (status === 'loading') return
    if (!session) router.push('/login')
    else if (session.user.role !== 'destination') router.push('/dashboard')
  }, [session, status, router])

  const fetchAll = useCallback(async () => {
    const [meRes, pRes] = await Promise.all([
      fetch('/api/me', { cache: 'no-store' }),
      fetch('/api/passes', { cache: 'no-store' }),
    ])
    if (meRes.ok) {
      const m = await meRes.json()
      setDest(m.destination)
    }
    if (pRes.ok) {
      const d = await pRes.json()
      if (Array.isArray(d)) setPasses(d)
    }
  }, [])

  useEffect(() => {
    if (session?.user?.role !== 'destination') return
    fetchAll()
    const poll = setInterval(fetchAll, 4000)
    const tick = setInterval(() => setNow(Date.now()), 1000)
    return () => {
      clearInterval(poll)
      clearInterval(tick)
    }
  }, [session, fetchAll])

  const checkIn = async (id: string) => {
    setLoading(true)
    await fetch(`/api/passes/${id}/checkin`, { method: 'PUT' })
    setLoading(false)
    fetchAll()
  }

  const sendBack = async (id: string) => {
    setLoading(true)
    await fetch(`/api/passes/${id}/sendback`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ destinationNote: noteById[id] || '' }),
    })
    setLoading(false)
    fetchAll()
  }

  const toggleOpen = async () => {
    if (!dest) return
    setLoading(true)
    await fetch('/api/destinations', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isOpen: !dest.isOpen }),
    })
    setLoading(false)
    fetchAll()
  }

  const handleLogout = async () => {
    await signOut({ redirect: false })
    router.push('/login')
  }

  if (status === 'loading' || !session || session.user.role !== 'destination') {
    return <div className="min-h-screen flex items-center justify-center text-gray-500">Loading...</div>
  }

  const incoming = passes.filter((p) => p.status === 'in_transit_out')
  const checkedIn = passes.filter((p) => p.status === 'at_destination' || p.status === 'recalled')
  const occupancy = incoming.length + checkedIn.length

  return (
    <div className="min-h-screen p-6">
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-wrap justify-between items-center gap-4 mb-6">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-violet-700">
              HallPass Pro · STDA Destination Desk
            </span>
            <h1 className="text-3xl font-bold text-gray-800">
              {dest?.name || 'Destination'} Check-In Desk {dest?.room ? `(${dest.room})` : ''}
            </h1>
            <p className="text-gray-600 text-sm">
              Capacity: <strong>{occupancy} / {dest?.capacity ?? '—'}</strong> · Welcome, {session.user.name}
            </p>
          </div>
          <div className="flex gap-2">
            {dest && (
              <button
                onClick={toggleOpen}
                disabled={loading}
                className={`px-4 py-2 rounded-lg font-semibold text-sm text-white ${
                  dest.isOpen ? 'bg-amber-500 hover:bg-amber-600' : 'bg-green-600 hover:bg-green-700'
                }`}
              >
                {dest.isOpen ? 'Close to New Passes' : 'Re-Open Location'}
              </button>
            )}
            <button onClick={handleLogout} className="bg-red-500 hover:bg-red-600 text-white px-5 py-2 rounded-lg font-semibold">
              Logout
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="card">
            <h2 className="text-xl font-bold text-gray-800 mb-4">
              Incoming Students ({incoming.length})
            </h2>
            {incoming.length === 0 ? (
              <p className="text-gray-500 text-center py-8">No students heading here right now.</p>
            ) : (
              <div className="space-y-3">
                {incoming.map((p) => {
                  const late = p.approvedAt && (now - new Date(p.approvedAt).getTime()) / 60000 >= 3
                  return (
                    <div key={p.id} className={`p-4 rounded-xl border-2 ${late ? 'border-red-400 bg-red-50' : 'border-amber-200 bg-amber-50'}`}>
                      <div className="flex justify-between items-start">
                        <div>
                          <p className="font-bold text-gray-800">{p.student.name}</p>
                          <p className="text-xs text-gray-600">
                            From Room {p.fromRoom} ({p.teacher?.name || 'Teacher'})
                          </p>
                          {p.notes && <p className="text-xs text-gray-700 mt-1">Reason: {p.notes}</p>}
                        </div>
                        <span className={`font-mono text-lg font-bold ${late ? 'text-red-700' : 'text-amber-800'}`}>
                          {fmt(p.approvedAt, now)}
                        </span>
                      </div>
                      <button
                        onClick={() => checkIn(p.id)}
                        disabled={loading}
                        className="mt-3 w-full bg-violet-600 hover:bg-violet-700 text-white py-2 rounded-lg font-semibold text-sm"
                      >
                        Check In Student (Arrived)
                      </button>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          <div className="card">
            <h2 className="text-xl font-bold text-gray-800 mb-4">
              Currently Checked In ({checkedIn.length})
            </h2>
            {checkedIn.length === 0 ? (
              <p className="text-gray-500 text-center py-8">No students currently checked in.</p>
            ) : (
              <div className="space-y-3">
                {checkedIn.map((p) => (
                  <div key={p.id} className="p-4 rounded-xl border-2 border-violet-200 bg-violet-50">
                    <div className="flex justify-between items-start">
                      <div>
                        <p className="font-bold text-gray-800">{p.student.name}</p>
                        <p className="text-xs text-gray-600">Return to Room {p.fromRoom}</p>
                      </div>
                      <span className="font-mono text-lg font-bold text-violet-800">{fmt(p.arrivedAt, now)}</span>
                    </div>
                    <input
                      type="text"
                      placeholder="Optional note for teacher (e.g., Ice pack given)..."
                      value={noteById[p.id] || ''}
                      onChange={(e) => setNoteById((prev) => ({ ...prev, [p.id]: e.target.value }))}
                      className="input-field mt-3 text-sm py-2"
                    />
                    <button
                      onClick={() => sendBack(p.id)}
                      disabled={loading}
                      className="mt-2 w-full bg-sky-600 hover:bg-sky-700 text-white py-2 rounded-lg font-semibold text-sm"
                    >
                      Send Back to Room {p.fromRoom}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

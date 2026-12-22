'use client'

import { useSession, signOut } from 'next-auth/react'
import { useRouter } from 'next/navigation'
import { useState, useEffect, useCallback } from 'react'

interface Destination {
  id: string
  name: string
  room: string
  capacity: number
  occupancy: number
  isOpen: boolean
}

interface Pass {
  id: string
  fromRoom: string
  notes?: string | null
  destinationNote?: string | null
  status: string
  createdAt: string
  approvedAt?: string | null
  arrivedAt?: string | null
  departedDestAt?: string | null
  returnedAt?: string | null
  destination: { name: string; room: string }
}

interface Profile {
  name: string
  grade?: string | null
  activeHold: boolean
  holdReason?: string | null
  teacher?: { name: string; room?: string | null } | null
}

const STEPS = ['pending', 'in_transit_out', 'at_destination', 'returning', 'returned']
const STEP_LABELS = ['Requested', 'In Transit', 'Checked In', 'Returning', 'Returned']

export default function StudentDashboard() {
  const { data: session, status } = useSession()
  const router = useRouter()
  const [profile, setProfile] = useState<Profile | null>(null)
  const [destinations, setDestinations] = useState<Destination[]>([])
  const [passes, setPasses] = useState<Pass[]>([])
  const [fromRoom, setFromRoom] = useState('')
  const [destinationId, setDestinationId] = useState('')
  const [notes, setNotes] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (status === 'loading') return
    if (!session) router.push('/login')
    else if (session.user.role !== 'student') router.push('/dashboard')
  }, [session, status, router])

  const fetchAll = useCallback(async () => {
    const [meRes, dRes, pRes] = await Promise.all([
      fetch('/api/me', { cache: 'no-store' }),
      fetch('/api/destinations', { cache: 'no-store' }),
      fetch('/api/passes', { cache: 'no-store' }),
    ])
    if (meRes.ok) {
      const m: Profile = await meRes.json()
      setProfile(m)
      if (!fromRoom && m.teacher?.room) setFromRoom(m.teacher.room)
    }
    if (dRes.ok) setDestinations(await dRes.json())
    if (pRes.ok) {
      const d = await pRes.json()
      if (Array.isArray(d)) setPasses(d)
    }
  }, [fromRoom])

  useEffect(() => {
    if (session?.user?.role !== 'student') return
    fetchAll()
    const poll = setInterval(fetchAll, 4000)
    return () => clearInterval(poll)
  }, [session, fetchAll])

  const activePass = passes.find((p) =>
    ['pending', 'in_transit_out', 'at_destination', 'returning', 'recalled'].includes(p.status)
  )

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    const res = await fetch('/api/passes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fromRoom, destinationId, notes }),
    })
    const data = await res.json()
    setLoading(false)
    if (res.ok) {
      setDestinationId('')
      setNotes('')
      fetchAll()
    } else {
      setError(data.error || 'Could not request pass')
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
  const activeStepIdx = activePass ? STEPS.indexOf(activePass.status) : -1

  return (
    <div className="min-h-screen p-6">
      <div className="max-w-4xl mx-auto">
        <div className="flex flex-wrap justify-between items-center gap-4 mb-6">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-violet-700">
              HallPass Pro · STDA Student
            </span>
            <h1 className="text-3xl font-bold text-gray-800">My Chain-of-Custody Pass</h1>
            <p className="text-gray-600 text-sm">{profile?.name || session.user.name} · Check in with destination staff upon arrival</p>
          </div>
          <button onClick={handleLogout} className="bg-red-500 hover:bg-red-600 text-white px-5 py-2 rounded-lg font-semibold">
            Logout
          </button>
        </div>

        {isOnHold && (
          <div className="mb-6 bg-red-600 text-white rounded-xl p-5 shadow">
            <h2 className="font-bold text-lg">Hall Pass Hold Active</h2>
            <p className="text-red-100 text-sm mt-1">{profile?.holdReason || 'Contact an administrator.'}</p>
          </div>
        )}

        {activePass && (
          <div className="card mb-6 border-2 border-violet-300">
            <div className="flex flex-wrap justify-between items-center gap-2 mb-4">
              <div>
                <h2 className="text-xl font-bold text-gray-800">
                  Room {activePass.fromRoom} → {activePass.destination.name} ({activePass.destination.room})
                </h2>
                {activePass.destinationNote && (
                  <p className="text-sm text-violet-700 mt-1">Destination note: {activePass.destinationNote}</p>
                )}
              </div>
              <span className="badge badge-arrived">{activePass.status.replace(/_/g, ' ')}</span>
            </div>
            {/* 5-step progress tracker */}
            <div className="grid grid-cols-5 gap-2 text-center mt-4">
              {STEP_LABELS.map((label, i) => (
                <div key={label} className="flex flex-col items-center">
                  <div
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold mb-1 ${
                      i <= activeStepIdx ? 'bg-violet-600 text-white' : 'bg-gray-200 text-gray-500'
                    }`}
                  >
                    {i + 1}
                  </div>
                  <span className={`text-[11px] font-semibold ${i <= activeStepIdx ? 'text-violet-700' : 'text-gray-400'}`}>
                    {label}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="card mb-6">
          <h2 className="text-xl font-bold text-gray-800 mb-4">Request Pass to Verified Destination</h2>
          {error && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm mb-4">{error}</div>}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="label-text">From Room</label>
              <input
                value={fromRoom}
                onChange={(e) => setFromRoom(e.target.value)}
                className="input-field max-w-xs"
                disabled={isOnHold || Boolean(activePass)}
                required
              />
            </div>

            <div>
              <label className="label-text">Choose Destination (Live Capacity)</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {destinations.map((d) => {
                  const full = d.occupancy >= d.capacity
                  const disabled = isOnHold || Boolean(activePass) || !d.isOpen || full
                  return (
                    <button
                      key={d.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => setDestinationId(d.id)}
                      className={`p-3 rounded-xl border-2 text-left transition ${
                        destinationId === d.id
                          ? 'border-violet-600 bg-violet-50'
                          : 'border-gray-200 bg-white hover:border-violet-300'
                      } disabled:opacity-50 disabled:cursor-not-allowed`}
                    >
                      <div className="flex justify-between items-center">
                        <span className="font-bold text-gray-800">{d.name}</span>
                        <span
                          className={`badge ${
                            !d.isOpen ? 'badge-denied' : full ? 'badge-transit' : 'badge-returned'
                          }`}
                        >
                          {!d.isOpen ? 'Closed' : full ? `Full ${d.occupancy}/${d.capacity}` : `${d.occupancy}/${d.capacity}`}
                        </span>
                      </div>
                      <p className="text-xs text-gray-500 mt-1">Room {d.room}</p>
                    </button>
                  )
                })}
              </div>
            </div>

            <div>
              <label className="label-text">Reason (optional)</label>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Brief reason..."
                className="input-field"
                disabled={isOnHold || Boolean(activePass)}
              />
            </div>

            <button
              type="submit"
              disabled={loading || isOnHold || Boolean(activePass) || !destinationId}
              className="btn-primary w-full"
            >
              {isOnHold ? 'Blocked — Admin Hold Active' : activePass ? 'Complete Current Pass First' : 'Request Pass'}
            </button>
          </form>
        </div>

        <div className="card">
          <h2 className="text-xl font-bold text-gray-800 mb-4">Pass History</h2>
          <div className="space-y-2">
            {passes.map((p) => (
              <div key={p.id} className="border rounded-lg p-3 flex flex-wrap justify-between items-center gap-2">
                <div>
                  <p className="font-semibold text-gray-800">
                    Rm {p.fromRoom} → {p.destination.name}
                  </p>
                  <p className="text-xs text-gray-500">{new Date(p.createdAt).toLocaleString()}</p>
                </div>
                <span className="badge badge-arrived">{p.status.replace(/_/g, ' ')}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

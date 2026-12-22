'use client'

import { useState } from 'react'
import type { Desk } from '@/components/desk'
import { Dialog, DialogButtons, ErrorNote, LiveStatus, TextField } from '@/components/ui'
import { useChange, useLive } from '@/lib/client'

export default function Destinations() {
  const live = useLive<Desk[]>('/api/destinations')
  const { busy, error, change } = useChange()
  const [open, setOpen] = useState<Desk | 'new' | null>(null)

  const setIsOpen = async (desk: Desk) => {
    if (await change(`/api/destinations/${desk.id}`, 'PATCH', { isOpen: !desk.isOpen })) live.refresh()
  }

  return (
    <div className="card">
      <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
        <h2 className="text-xl font-bold text-gray-800">Destinations & Live Occupancy</h2>
        <button onClick={() => setOpen('new')} className="btn-primary text-sm py-2">
          + Add Destination
        </button>
      </div>
      {(!live.data || live.problem) && <LiveStatus live={live} />}
      <ErrorNote>{error}</ErrorNote>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-2">
        {live.data?.map((desk) => (
          <div key={desk.id} className="border border-gray-200 rounded-xl p-4">
            <div className="flex justify-between items-center gap-2 mb-1">
              <h3 className="font-bold text-gray-800">{desk.name}</h3>
              <span className={`badge ${desk.isOpen ? 'badge-returned' : 'badge-denied'}`}>{desk.isOpen ? 'Open' : 'Closed'}</span>
            </div>
            <p className="text-xs text-gray-500 mb-2">
              Room {desk.room} · visits up to {desk.maxVisitMin} min
            </p>
            <p className="text-2xl font-bold text-violet-700">
              {desk.occupancy} / {desk.capacity}
            </p>
            <div className="h-2 bg-gray-100 rounded-full mt-2 overflow-hidden">
              <div className="h-full bg-violet-600" style={{ width: `${Math.min(100, (desk.occupancy / desk.capacity) * 100)}%` }} />
            </div>
            <div className="flex gap-2 mt-3">
              <button onClick={() => setOpen(desk)} aria-label={`Edit ${desk.name}`} className="btn-secondary text-xs flex-1">
                Edit
              </button>
              <button
                onClick={() => setIsOpen(desk)}
                disabled={busy}
                aria-label={`${desk.isOpen ? 'Close' : 'Open'} ${desk.name}`}
                className="btn-secondary text-xs flex-1"
              >
                {desk.isOpen ? 'Close' : 'Open'}
              </button>
            </div>
          </div>
        ))}
      </div>
      {open && <DeskDialog desk={open === 'new' ? undefined : open} onClose={() => setOpen(null)} refresh={live.refresh} />}
    </div>
  )
}

function DeskDialog({ desk, onClose, refresh }: { desk?: Desk; onClose: () => void; refresh: () => void }) {
  const [name, setName] = useState(desk?.name ?? '')
  const [room, setRoom] = useState(desk?.room ?? '')
  const [capacity, setCapacity] = useState(String(desk?.capacity ?? 4))
  const [visit, setVisit] = useState(String(desk?.maxVisitMin ?? 15))
  const { busy, error, change } = useChange()

  const run = async (url: string, method: string, body?: unknown) => {
    if (!(await change(url, method, body))) return
    refresh()
    onClose()
  }
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const details = { name, room, capacity: Number(capacity), maxVisitMin: Number(visit) }
    if (desk) run(`/api/destinations/${desk.id}`, 'PATCH', details)
    else run('/api/destinations', 'POST', details)
  }

  return (
    <Dialog title={desk ? `Edit ${desk.name}` : 'Add Destination'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <TextField label="Name" value={name} onChange={setName} placeholder="e.g., Gym" maxLength={40} required />
        <TextField label="Room" value={room} onChange={setRoom} placeholder="e.g., G-100" maxLength={30} required />
        <div className="grid grid-cols-2 gap-4">
          <TextField label="Students at once" type="number" min={1} max={100} value={capacity} onChange={setCapacity} required />
          <TextField label="Longest visit (min)" type="number" min={1} max={240} value={visit} onChange={setVisit} required />
        </div>
        <ErrorNote>{error}</ErrorNote>
        <DialogButtons onCancel={onClose}>
          {desk && (
            <button
              type="button"
              onClick={() => run(`/api/destinations/${desk.id}`, 'DELETE')}
              disabled={busy}
              className="btn-secondary text-red-700"
            >
              Remove
            </button>
          )}
          <button type="submit" disabled={busy} className="btn-primary">
            {desk ? 'Save' : 'Add Destination'}
          </button>
        </DialogButtons>
      </form>
    </Dialog>
  )
}

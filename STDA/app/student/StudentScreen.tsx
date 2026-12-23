'use client'

import { useState } from 'react'
import type { Desk } from '@/components/desk'
import { HoldBanner, MyHistory, useWhere, type Me } from '@/components/student'
import { ErrorNote, LiveStatus, PageHeader, StatusBadge, TextField } from '@/components/ui'
import { useChange, useLive } from '@/lib/client'
import { OPEN_STATUSES } from '@/lib/pass-rules'
import type { PassView } from '@/lib/view'

const STEPS = [
  { status: 'pending', label: 'Requested' },
  { status: 'in_transit_out', label: 'In Transit' },
  { status: 'at_destination', label: 'Checked In' },
  { status: 'returning', label: 'Returning' },
  { status: 'returned', label: 'Returned' },
]

export default function StudentScreen({ userName }: { userName: string }) {
  const live = useLive<PassView[]>('/api/passes')
  const { data: me } = useLive<Me>('/api/me', 15_000)
  const desks = useLive<Desk[]>('/api/destinations')
  const where = useWhere(me)
  const [destinationId, setDestinationId] = useState('')
  const [notes, setNotes] = useState('')
  const { busy, error, change } = useChange()

  const passes = live.data ?? []
  const open = passes.find((pass) => (OPEN_STATUSES as string[]).includes(pass.status))
  const onHold = me?.onHold === true
  const blocked = onHold || open !== undefined

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const { teacherId, fromRoom } = where
    if (!(await change('/api/passes', 'POST', { teacherId, fromRoom, destinationId, notes }))) return
    setDestinationId('')
    setNotes('')
    void live.refresh()
    void desks.refresh()
  }

  return (
    <div className="min-h-screen p-4 sm:p-6">
      <div className="max-w-4xl mx-auto">
        <PageHeader label="STDA Student" title="My Chain-of-Custody Pass">
          {me?.name ?? userName} · Check in with destination staff upon arrival
        </PageHeader>
        <LiveStatus live={live} />
        <HoldBanner me={me} />
        {open && <Progress pass={open} />}

        <div className="card mb-6 p-4 sm:p-6">
          <h2 className="text-xl font-bold text-gray-800 mb-4">Request Pass to Verified Destination</h2>
          <form onSubmit={submit} className="space-y-4">
            {where.fields(blocked)}
            <div>
              <p className="label-text">Choose Destination (Live Capacity)</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {desks.data?.map((desk) => (
                  <DeskButton
                    key={desk.id}
                    desk={desk}
                    chosen={desk.id === destinationId}
                    blocked={blocked}
                    choose={() => setDestinationId(desk.id)}
                  />
                ))}
              </div>
            </div>
            <TextField
              label="Reason (optional)"
              value={notes}
              onChange={setNotes}
              placeholder="Keep it short, with no medical details"
              maxLength={300}
              disabled={blocked}
            />
            <ErrorNote>{error}</ErrorNote>
            <button type="submit" disabled={busy || blocked || !destinationId} className="btn-primary w-full">
              {onHold ? 'Blocked — Admin Hold Active' : open ? 'Complete Current Pass First' : 'Request Pass'}
            </button>
          </form>
        </div>

        <MyHistory passes={passes} />
      </div>
    </div>
  )
}

type DeskButtonProps = { desk: Desk; chosen: boolean; blocked: boolean; choose: () => void }

function DeskButton({ desk, chosen, blocked, choose }: DeskButtonProps) {
  const full = desk.occupancy >= desk.capacity
  const space = `${desk.occupancy}/${desk.capacity}`
  return (
    <button
      type="button"
      disabled={blocked || !desk.isOpen || full}
      aria-pressed={chosen}
      onClick={choose}
      className={`p-3 rounded-xl border-2 text-left transition ${
        chosen ? 'border-violet-600 bg-violet-50' : 'border-gray-200 bg-white hover:border-violet-300'
      } disabled:opacity-50 disabled:cursor-not-allowed`}
    >
      <span className="flex justify-between items-center">
        <span className="font-bold text-gray-800">{desk.name}</span>
        <span className={`badge ${!desk.isOpen ? 'badge-denied' : full ? 'badge-transit' : 'badge-returned'}`}>
          {!desk.isOpen ? 'Closed' : full ? `Full ${space}` : space}
        </span>
      </span>
      <span className="block text-xs text-gray-500 mt-1">Room {desk.room}</span>
    </button>
  )
}

function Progress({ pass }: { pass: PassView }) {
  const step = STEPS.findIndex(({ status }) => status === pass.status)
  return (
    <div className={`card mb-6 border-2 ${pass.status === 'recalled' ? 'border-orange-400 bg-orange-50' : 'border-violet-300'}`}>
      <div className="flex flex-wrap justify-between items-center gap-2 mb-4">
        <div>
          <h2 className="text-xl font-bold text-gray-800">
            Room {pass.fromRoom} → {pass.to} ({pass.toRoom})
          </h2>
          {pass.status === 'pending' && (
            <p className="text-sm text-yellow-800 mt-1">Waiting for {pass.teacher?.name ?? 'a teacher'} to approve...</p>
          )}
          {pass.deskNote && <p className="text-sm text-violet-700 mt-1">Destination note: {pass.deskNote}</p>}
          {pass.overrideReason && <p className="text-sm text-violet-700 mt-1">Admin note: {pass.overrideReason}</p>}
        </div>
        <StatusBadge status={pass.status} />
      </div>
      {pass.status === 'recalled' ? (
        <p className="font-semibold text-orange-800">Go back to class now. Your teacher will confirm your return.</p>
      ) : (
        <div className="grid grid-cols-5 gap-1 sm:gap-2 text-center mt-4">
          {STEPS.map(({ label }, i) => (
            <div key={label} className="flex flex-col items-center">
              <div
                className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold mb-1 ${
                  i <= step ? 'bg-violet-600 text-white' : 'bg-gray-200 text-gray-500'
                }`}
              >
                {i + 1}
              </div>
              <span className={`text-[11px] font-semibold ${i <= step ? 'text-violet-700' : 'text-gray-500'}`}>{label}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

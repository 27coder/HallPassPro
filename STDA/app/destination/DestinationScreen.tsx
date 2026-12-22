'use client'

import { useState } from 'react'
import type { Desk } from '@/components/desk'
import { ErrorNote, LiveStatus, PageHeader } from '@/components/ui'
import { useChange, useLive, useNow } from '@/lib/client'
import { overdue, type Action } from '@/lib/pass-rules'
import { elapsed, type PassView } from '@/lib/view'

export default function DestinationScreen({ userName, deskId }: { userName: string; deskId: string | null }) {
  const live = useLive<PassView[]>('/api/passes')
  const desks = useLive<Desk[]>('/api/destinations')
  const { busy, error, change } = useChange()
  const now = useNow()

  const desk = desks.data?.find(({ id }) => id === deskId)
  const passes = live.data ?? []
  const incoming = passes.filter((pass) => pass.status === 'in_transit_out')
  const checkedIn = passes.filter((pass) => pass.status === 'at_destination' || pass.status === 'recalled')

  const act = async (passId: string, action: Action, note?: string) => {
    await change(`/api/passes/${passId}/${action}`, 'PUT', { note })
    void live.refresh()
    void desks.refresh()
  }
  const toggleOpen = async () => {
    if (desk && (await change(`/api/destinations/${desk.id}`, 'PATCH', { isOpen: !desk.isOpen }))) void desks.refresh()
  }

  const toggle = desk && (
    <button
      onClick={toggleOpen}
      disabled={busy}
      className={`px-4 py-2 rounded-lg font-semibold text-sm text-white ${
        desk.isOpen ? 'bg-amber-600 hover:bg-amber-700' : 'bg-green-600 hover:bg-green-700'
      }`}
    >
      {desk.isOpen ? 'Close to New Passes' : 'Re-Open Location'}
    </button>
  )

  return (
    <div className="min-h-screen p-4 sm:p-6">
      <div className="max-w-6xl mx-auto">
        <PageHeader
          label="STDA Destination Desk"
          title={desk ? `${desk.name} Check-In Desk (${desk.room})` : 'Check-In Desk'}
          extra={toggle}
        >
          {desk && (
            <>
              Capacity: <strong>{`${desk.occupancy} / ${desk.capacity}`}</strong> ·{' '}
            </>
          )}
          Welcome, {userName}
        </PageHeader>
        <LiveStatus live={live} />
        <div className="mb-4 space-y-3 empty:hidden">
          <ErrorNote>{error}</ErrorNote>
          <ErrorNote>{desks.data && !desk ? 'You have no desk at the moment. Please ask an admin.' : ''}</ErrorNote>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="card p-4 sm:p-6">
            <h2 className="text-xl font-bold text-gray-800 mb-4">Incoming Students ({incoming.length})</h2>
            {incoming.length === 0 && <p className="text-gray-500 text-center py-8">No students heading here right now.</p>}
            <div className="space-y-3">
              {incoming.map((pass) => {
                const late = overdue(pass, now) !== null
                return (
                  <div
                    key={pass.id}
                    className={`p-4 rounded-xl border-2 ${late ? 'border-red-400 bg-red-50' : 'border-amber-200 bg-amber-50'}`}
                  >
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <p className="font-bold text-gray-800">{pass.student.name}</p>
                        <p className="text-xs text-gray-600">
                          From Room {pass.fromRoom} ({pass.teacher?.name ?? 'no teacher'})
                        </p>
                        {pass.notes && <p className="text-xs text-gray-700 mt-1">Reason: {pass.notes}</p>}
                      </div>
                      <span className={`font-mono text-lg font-bold ${late ? 'text-red-700' : 'text-amber-800'}`}>
                        {elapsed(pass.startedAt, now)}
                      </span>
                    </div>
                    <button
                      onClick={() => act(pass.id, 'checkin')}
                      disabled={busy}
                      className="mt-3 w-full bg-violet-600 hover:bg-violet-700 text-white py-2.5 rounded-lg font-semibold text-sm"
                    >
                      Check In Student (Arrived)
                    </button>
                  </div>
                )
              })}
            </div>
          </div>

          <div className="card p-4 sm:p-6">
            <h2 className="text-xl font-bold text-gray-800 mb-4">Currently Checked In ({checkedIn.length})</h2>
            {checkedIn.length === 0 && <p className="text-gray-500 text-center py-8">No students currently checked in.</p>}
            <div className="space-y-3">
              {checkedIn.map((pass) => (
                <CheckedIn key={pass.id} pass={pass} now={now} busy={busy} sendBack={(note) => act(pass.id, 'sendback', note)} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

type CheckedInProps = { pass: PassView; now: number; busy: boolean; sendBack: (note: string) => void }

function CheckedIn({ pass, now, busy, sendBack }: CheckedInProps) {
  const [note, setNote] = useState('')
  const late = overdue(pass, now)
  const recalled = pass.status === 'recalled'
  const color = recalled ? 'border-orange-400 bg-orange-50' : late ? 'border-red-400 bg-red-50' : 'border-violet-200 bg-violet-50'
  return (
    <div className={`p-4 rounded-xl border-2 ${color}`}>
      <div className="flex justify-between items-start gap-2">
        <div>
          <p className="font-bold text-gray-800">{pass.student.name}</p>
          <p className="text-xs text-gray-600">Return to Room {pass.fromRoom}</p>
          {recalled && <p className="text-xs font-semibold text-orange-800 mt-1">Recalled by Admin: send back now</p>}
          {late && <p className="text-xs font-semibold text-red-700 mt-1">Longer than {late.limit} min</p>}
        </div>
        <span className={`font-mono text-lg font-bold ${late ? 'text-red-700' : 'text-violet-800'}`}>
          {elapsed(pass.startedAt, now)}
        </span>
      </div>
      <input
        type="text"
        aria-label={`Note about ${pass.student.name}`}
        placeholder="Optional note for the teacher, with no medical details"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        maxLength={250}
        className="input-field mt-3 text-sm py-2"
      />
      <button
        onClick={() => sendBack(note)}
        disabled={busy}
        className="mt-2 w-full bg-sky-600 hover:bg-sky-700 text-white py-2.5 rounded-lg font-semibold text-sm"
      >
        Send Back to Room {pass.fromRoom}
      </button>
    </div>
  )
}

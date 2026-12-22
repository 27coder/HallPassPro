'use client'

import { useState } from 'react'
import { useLive } from '@/lib/client'
import { dateAndTime, elapsed, type PassView } from '@/lib/view'
import OlderPasses from './OlderPasses'
import { Field, StatusBadge, TextField } from './ui'

// Parts of the student screen that are the same in STA and STDA.

export type Me = {
  name: string
  grade: string | null
  teacherId: string | null
  teacher: string | null
  onHold: boolean
  holdReason: string | null
  holdUntil: string | null
}

export function HoldBanner({ me }: { me: Me | null }) {
  if (!me?.onHold) return null
  return (
    <div className="mb-6 bg-red-600 text-white rounded-xl p-5 shadow-md">
      <h2 className="text-lg font-bold">Hall Pass Hold Active</h2>
      <p className="text-red-100 text-sm mt-1">
        You cannot request new hall passes right now.{me.holdReason && ` Reason: ${me.holdReason}`}
      </p>
      {me.holdUntil && <p className="text-red-100 text-xs mt-1">Until {dateAndTime(me.holdUntil)}</p>}
    </div>
  )
}

/** The teacher the student is with, and the room. It starts with their own teacher. */
export function useWhere(me: Me | null) {
  const teachers = useLive<{ id: string; name: string; room: string | null }[]>('/api/teachers', 300_000)
  const [chosen, setChosen] = useState<string | null>(null)
  const [typedRoom, setTypedRoom] = useState<string | null>(null)

  const teacher = teachers.data?.find(({ id }) => id === (chosen ?? me?.teacherId))
  const teacherId = teacher?.id ?? ''
  const fromRoom = typedRoom ?? teacher?.room ?? ''

  const fields = (disabled: boolean) => (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <Field label="Teacher You're With">
        {(id) => (
          <select
            id={id}
            value={teacherId}
            onChange={(e) => {
              setChosen(e.target.value)
              setTypedRoom(null)
            }}
            className="input-field"
            disabled={disabled}
            required
          >
            <option value="">Choose a teacher</option>
            {teachers.data?.map(({ id, name, room }) => (
              <option key={id} value={id}>
                {name} {room && `(Rm ${room})`}
              </option>
            ))}
          </select>
        )}
      </Field>
      <TextField
        label="From Room"
        value={fromRoom}
        onChange={setTypedRoom}
        placeholder="e.g., 101"
        maxLength={30}
        disabled={disabled}
        required
      />
    </div>
  )
  return { teacherId, fromRoom, fields }
}

export function MyHistory({ passes }: { passes: PassView[] }) {
  return (
    <div className="card p-4 sm:p-6">
      <h2 className="text-xl font-bold text-gray-800 mb-4">My Pass History</h2>
      {passes.length > 0 ? <List passes={passes} /> : <p className="text-gray-500 text-center py-4">No passes today.</p>}
      <OlderPasses>
        {(older) => (
          <>
            <h3 className="font-bold text-gray-800 mt-6 mb-2">Before Today</h3>
            <List passes={older} />
          </>
        )}
      </OlderPasses>
    </div>
  )
}

function List({ passes }: { passes: PassView[] }) {
  return (
    <div className="space-y-3">
      {passes.map((pass) => (
        <div key={pass.id} className="border border-gray-200 rounded-lg p-4 flex flex-wrap justify-between items-center gap-3">
          <div>
            <p className="font-semibold text-gray-800">
              Room {pass.fromRoom} → {pass.to}
            </p>
            {pass.notes && <p className="text-sm text-gray-600">{pass.notes}</p>}
            <p className="text-xs text-gray-500 mt-1">
              {dateAndTime(pass.createdAt)}
              {pass.teacher && ` · ${pass.teacher.name}`}
              {pass.outSince && pass.returnedAt && ` · Duration: ${elapsed(pass.outSince, Date.parse(pass.returnedAt))}`}
            </p>
            {pass.overrideReason && <p className="text-xs text-brand-700 mt-1">Admin override: {pass.overrideReason}</p>}
          </div>
          <StatusBadge status={pass.status} />
        </div>
      ))}
    </div>
  )
}

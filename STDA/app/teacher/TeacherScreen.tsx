'use client'

import { useState } from 'react'
import FindStudent from '@/components/FindStudent'
import PassHistory from '@/components/PassHistory'
import { ErrorNote, LiveStatus, PageHeader } from '@/components/ui'
import { useChange, useLive, useNow } from '@/lib/client'
import { OPEN_STATUSES, overdue, type Action } from '@/lib/pass-rules'
import { elapsed, type PassView } from '@/lib/view'

const COLUMNS = [
  {
    title: '1. Pending',
    statuses: ['pending'],
    badge: 'badge-pending',
    box: 'border-yellow-200 bg-yellow-50',
    line: (pass: PassView) => `→ ${pass.to}`,
    empty: 'None waiting',
  },
  {
    title: '2. In Transit Out',
    statuses: ['in_transit_out'],
    badge: 'badge-transit',
    box: 'border-amber-200 bg-amber-50',
    line: (pass: PassView) => `Walking to ${pass.to}`,
    empty: 'No one in transit',
  },
  {
    title: '3. At Destination',
    statuses: ['at_destination'],
    badge: 'badge-arrived',
    box: 'border-violet-200 bg-violet-50',
    line: (pass: PassView) => `Checked in at ${pass.to}`,
    empty: 'None checked in',
  },
  {
    title: '4. Returning',
    statuses: ['returning', 'recalled'],
    badge: 'badge-returning',
    box: 'border-sky-200 bg-sky-50',
    line: (pass: PassView) => (pass.status === 'recalled' ? 'Recalled by Admin' : `Leaving ${pass.to}`),
    empty: 'None returning',
  },
]

export default function TeacherScreen() {
  const live = useLive<PassView[]>('/api/passes')
  const { busy, error, change } = useChange()
  const [version, setVersion] = useState(0)
  const now = useNow()

  const act = async (passId: string, action: Action) => {
    await change(`/api/passes/${passId}/${action}`, 'PUT')
    // Also after an error: someone else may have been first.
    setVersion((old) => old + 1)
    void live.refresh()
  }
  const passes = live.data ?? []
  const finished = passes.filter((pass) => !(OPEN_STATUSES as string[]).includes(pass.status))

  return (
    <div className="min-h-screen p-4 sm:p-6">
      <div className="max-w-7xl mx-auto">
        <PageHeader label="STDA Teacher" title="Live Trip Verification Board">
          See exactly who is walking, who arrived, and who is heading back
        </PageHeader>
        <LiveStatus live={live} />
        {error && (
          <div className="mb-4">
            <ErrorNote>{error}</ErrorNote>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
          {COLUMNS.map((column) => {
            const inColumn = passes.filter((pass) => column.statuses.includes(pass.status))
            return (
              <div key={column.title} className="card p-4">
                <h2 className="font-bold text-gray-800 mb-3 flex justify-between">
                  <span>{column.title}</span>
                  <span className={`badge ${column.badge}`}>{inColumn.length}</span>
                </h2>
                <div className="space-y-3">
                  {inColumn.map((pass) => (
                    <Card key={pass.id} pass={pass} now={now} busy={busy} act={act} box={column.box} line={column.line(pass)} />
                  ))}
                  {inColumn.length === 0 && <p className="text-xs text-gray-500 text-center py-6">{column.empty}</p>}
                </div>
              </div>
            )
          })}
        </div>

        <FindStudent version={version} busy={busy} act={act} />
        <PassHistory passes={finished} />
      </div>
    </div>
  )
}

type CardProps = {
  pass: PassView
  now: number
  busy: boolean
  act: (passId: string, action: Action) => void
  box: string
  line: string
}

function Card({ pass, now, busy, act, box, line }: CardProps) {
  const late = overdue(pass, now)
  const { onHold } = pass.student
  const pending = pass.status === 'pending'
  const color =
    late || (pending && onHold) ? 'border-red-400 bg-red-50' : pass.status === 'recalled' ? 'border-orange-400 bg-orange-50' : box
  const button = (action: Action, label: string, look: string, disabled = busy) => (
    <button
      onClick={() => act(pass.id, action)}
      disabled={disabled}
      className={`flex-1 ${look} text-white py-2 rounded-lg text-sm font-semibold disabled:opacity-40`}
    >
      {label}
    </button>
  )

  return (
    <div className={`p-3 rounded-lg border-2 ${color}`}>
      <div className="flex justify-between gap-2">
        <p className="font-bold text-sm">{pass.student.name}</p>
        {pass.startedAt && (
          <span className={`font-mono text-sm font-bold ${late ? 'text-red-700' : 'text-gray-700'}`}>
            {elapsed(pass.startedAt, now)}
          </span>
        )}
        {pending && onHold && <span className="badge badge-hold">Hold</span>}
      </div>
      <p className="text-xs text-gray-600">{line}</p>
      {pending && pass.notes && <p className="text-xs text-gray-600 mt-1">{pass.notes}</p>}
      {pending && onHold && <p className="text-xs text-red-700 mt-1">Only an admin can approve this one.</p>}
      {pass.deskNote && <p className="text-xs text-sky-800 mt-1">Note: {pass.deskNote}</p>}
      {pass.overrideReason && <p className="text-xs text-violet-700 mt-1">Admin: {pass.overrideReason}</p>}
      {late && (
        <p className="text-[11px] font-bold text-red-700 mt-1">
          Over {late.limit} min {late.note}
        </p>
      )}
      <div className="flex gap-2 mt-3 empty:hidden">
        {pending && button('approve', 'Approve', 'bg-violet-600 hover:bg-violet-700', busy || onHold)}
        {pending && button('deny', 'Deny', 'bg-red-600 hover:bg-red-700')}
        {(pass.status === 'returning' || pass.status === 'recalled') &&
          button('return', 'Confirm Back in Class', 'bg-green-600 hover:bg-green-700')}
      </div>
    </div>
  )
}

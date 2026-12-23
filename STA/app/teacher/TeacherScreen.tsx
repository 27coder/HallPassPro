'use client'

import { useState } from 'react'
import FindStudent from '@/components/FindStudent'
import PassHistory from '@/components/PassHistory'
import { ErrorNote, LiveStatus, PageHeader } from '@/components/ui'
import { useChange, useLive, useNow } from '@/lib/client'
import { OPEN_STATUSES, overdue, type Action } from '@/lib/pass-rules'
import { elapsed, type PassView } from '@/lib/view'

export default function TeacherScreen({ userName }: { userName: string }) {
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
  const pending = passes.filter((pass) => pass.status === 'pending')
  const active = passes.filter((pass) => pass.status === 'approved' || pass.status === 'recalled')
  const finished = passes.filter((pass) => !(OPEN_STATUSES as string[]).includes(pass.status))
  const numbers = [
    { label: 'Pending', value: pending.length, color: 'text-yellow-600' },
    { label: 'Students Out', value: active.length, color: 'text-green-600' },
    { label: 'Overdue', value: active.filter((pass) => overdue(pass, now)).length, color: 'text-red-600' },
  ]

  return (
    <div className="min-h-screen p-4 sm:p-6">
      <div className="max-w-6xl mx-auto">
        <PageHeader label="STA Teacher" title="Teacher Dashboard">
          Welcome, {userName}
        </PageHeader>
        <LiveStatus live={live} />
        {error && (
          <div className="mb-6">
            <ErrorNote>{error}</ErrorNote>
          </div>
        )}

        <div className="grid grid-cols-3 gap-2 sm:gap-4 mb-6">
          {numbers.map(({ label, value, color }) => (
            <div key={label} className="card text-center p-3 sm:py-4">
              <p className="text-xs font-semibold uppercase text-gray-500">{label}</p>
              <p className={`text-3xl font-bold mt-1 ${color}`}>{value}</p>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
          <div className="card p-4 sm:p-6">
            <h2 className="text-xl font-bold text-gray-800 mb-4">Pending Student Requests</h2>
            {pending.length === 0 && <p className="text-gray-500 text-center py-8">No pending requests.</p>}
            <div className="space-y-3">
              {pending.map((pass) => (
                <Request key={pass.id} pass={pass} busy={busy} act={act} />
              ))}
            </div>
          </div>

          <div className="card p-4 sm:p-6">
            <h2 className="text-xl font-bold text-gray-800 mb-4">Active Passes</h2>
            {active.length === 0 && <p className="text-gray-500 text-center py-8">None of your students are out.</p>}
            <div className="space-y-3">
              {active.map((pass) => (
                <Out key={pass.id} pass={pass} now={now} busy={busy} act={act} />
              ))}
            </div>
          </div>
        </div>

        <FindStudent version={version} busy={busy} act={act} />
        <PassHistory passes={finished} />
      </div>
    </div>
  )
}

type CardProps = { pass: PassView; busy: boolean; act: (passId: string, action: Action) => void }

const Route = ({ pass }: { pass: PassView }) => (
  <p className="text-sm text-gray-600">
    Room <strong>{pass.fromRoom}</strong> → <strong>{pass.to}</strong>
  </p>
)

function Request({ pass, busy, act }: CardProps) {
  const { onHold } = pass.student
  return (
    <div className={`border-2 rounded-lg p-4 ${onHold ? 'border-red-300 bg-red-50' : 'border-yellow-200 bg-yellow-50'}`}>
      <div className="flex justify-between items-start gap-2">
        <div>
          <p className="font-bold text-gray-800">{pass.student.name}</p>
          <Route pass={pass} />
        </div>
        {onHold && <span className="badge badge-hold">Admin Hold</span>}
      </div>
      {pass.notes && <p className="text-sm text-gray-600 mt-2">Note: {pass.notes}</p>}
      {onHold && <p className="text-xs text-red-700 mt-2">Only an admin can approve this one.</p>}
      <div className="flex gap-2 mt-4">
        <button
          onClick={() => act(pass.id, 'approve')}
          disabled={busy || onHold}
          className="flex-1 bg-green-600 hover:bg-green-700 text-white px-3 py-2.5 rounded-lg font-semibold text-sm transition disabled:opacity-40"
        >
          Approve
        </button>
        <button
          onClick={() => act(pass.id, 'deny')}
          disabled={busy}
          className="flex-1 bg-red-600 hover:bg-red-700 text-white px-3 py-2.5 rounded-lg font-semibold text-sm transition disabled:opacity-40"
        >
          Deny
        </button>
      </div>
    </div>
  )
}

function Out({ pass, now, busy, act }: CardProps & { now: number }) {
  const late = overdue(pass, now) !== null
  const recalled = pass.status === 'recalled'
  const color = recalled
    ? 'border-orange-400 bg-orange-50'
    : late
      ? 'border-red-400 bg-red-50'
      : 'border-green-200 bg-green-50'
  return (
    <div className={`border-2 rounded-lg p-4 ${color}`}>
      <div className="flex justify-between items-start gap-2">
        <div>
          <p className="font-bold text-gray-800">{pass.student.name}</p>
          <Route pass={pass} />
          {pass.overrideReason && <p className="text-xs text-indigo-700 mt-1">Admin override: {pass.overrideReason}</p>}
        </div>
        <span className={`font-mono text-lg font-bold ${late ? 'text-red-700' : 'text-green-800'}`}>
          {elapsed(pass.startedAt, now)}
        </span>
      </div>
      <div className="flex justify-between items-center gap-2 mt-3">
        <span className="text-xs font-semibold text-gray-600">
          {recalled ? 'Recalled by Admin' : late ? `Overdue (>${pass.limitMin} min)` : 'Out of class'}
        </span>
        <button
          onClick={() => act(pass.id, 'return')}
          disabled={busy}
          className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg text-sm font-semibold transition disabled:opacity-50"
        >
          Confirm Return
        </button>
      </div>
    </div>
  )
}

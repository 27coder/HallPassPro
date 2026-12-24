'use client'

import type { PassStatus } from '@prisma/client'
import { useState } from 'react'
import OlderPasses from '@/components/OlderPasses'
import { Dialog, DialogButtons, ErrorNote, Field, StatusBadge } from '@/components/ui'
import { STUDENTS_LOG_IN } from '@/lib/app-config'
import { useChange } from '@/lib/client'
import { OPEN_STATUSES, OVERRIDE_LABELS, OVERRIDES, STATUS_BADGES, type ShownStatus } from '@/lib/pass-rules'
import { dateAndTime, statusText, timeOfDay, type PassView } from '@/lib/view'

const matches = (pass: PassView, q: string) =>
  [pass.student.name, pass.to, pass.fromRoom, pass.teacher?.name ?? ''].some((words) => words.toLowerCase().includes(q))

/** A pass from an earlier day can't be opened again. */
const choicesFor = (pass: PassView, isOlder: boolean) =>
  OVERRIDES[pass.status].filter((status) => !isOlder || !OPEN_STATUSES.includes(status))

export default function Passes({ passes, refresh }: { passes: PassView[]; refresh: () => void }) {
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<ShownStatus | ''>('')
  const [selected, setSelected] = useState<{ pass: PassView; isOlder: boolean } | null>(null)
  const [version, setVersion] = useState(0)

  const q = search.trim()
  const shown = passes.filter((pass) => (!status || pass.status === status) && matches(pass, q.toLowerCase()))
  const filter = new URLSearchParams({ ...(q && { q }), ...(status && { status }) }).toString()

  return (
    <div className="card">
      <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
        <h2 className="text-xl font-bold text-gray-800">Today&apos;s Passes</h2>
        <div className="flex flex-wrap gap-2">
          <input
            type="search"
            placeholder="Search student, teacher, room..."
            aria-label="Search passes"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm"
          />
          <select
            aria-label="Status"
            value={status}
            onChange={(e) => setStatus(e.target.value as ShownStatus | '')}
            className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm bg-white"
          >
            <option value="">All Statuses</option>
            {Object.keys(STATUS_BADGES).map((value) => (
              <option key={value} value={value}>
                {statusText(value as ShownStatus)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {shown.length > 0 ? (
        <Table passes={shown} isOlder={false} onOverride={(pass) => setSelected({ pass, isOlder: false })} time={timeOfDay} />
      ) : (
        <p className="text-gray-500 text-center py-6">No passes today{filter && ' that match'}.</p>
      )}

      <OlderPasses key={`${filter} ${version}`} filter={filter}>
        {(older) => (
          <>
            <h3 className="text-lg font-bold text-gray-800 mt-8 mb-3">Before Today</h3>
            <Table passes={older} isOlder onOverride={(pass) => setSelected({ pass, isOlder: true })} time={dateAndTime} />
          </>
        )}
      </OlderPasses>

      {selected && (
        <Override
          pass={selected.pass}
          choices={choicesFor(selected.pass, selected.isOlder)}
          onClose={() => setSelected(null)}
          onDone={() => {
            // The older list doesn't refresh itself. Start it again to show the change.
            if (selected.isOlder) setVersion(version + 1)
            setSelected(null)
            refresh()
          }}
        />
      )}
    </div>
  )
}

type TableProps = {
  passes: PassView[]
  isOlder: boolean
  onOverride: (pass: PassView) => void
  time: (when: string) => string
}

function Table({ passes, isOlder, onOverride, time }: TableProps) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-gray-50 border-b">
          <tr className="text-left text-gray-600">
            {['Student', 'Route', 'Teacher', 'Time', 'Status', 'Action'].map((title) => (
              <th key={title} className="px-4 py-3">
                {title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {passes.map((pass) => (
            <tr key={pass.id} className="hover:bg-gray-50">
              <td className="px-4 py-3 font-semibold">
                {pass.student.name}
                {pass.student.onHold && <span className="ml-2 badge badge-hold">HOLD</span>}
              </td>
              <td className="px-4 py-3 text-gray-600">
                Rm {pass.fromRoom} → {pass.to}
                {pass.deskNote && <p className="text-xs">Note: {pass.deskNote}</p>}
                {pass.overrideReason && (
                  <p className="text-xs text-orange-700 font-medium">Override: {pass.overrideReason}</p>
                )}
              </td>
              <td className="px-4 py-3 text-gray-600">{pass.teacher?.name ?? '—'}</td>
              <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{time(pass.createdAt)}</td>
              <td className="px-4 py-3">
                <StatusBadge status={pass.status} />
              </td>
              <td className="px-4 py-3">
                {choicesFor(pass, isOlder).length > 0 && (
                  <button
                    onClick={() => onOverride(pass)}
                    className="bg-brand-600 hover:bg-brand-700 text-white px-3 py-1.5 rounded-lg text-xs font-semibold"
                  >
                    Override
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

type OverrideProps = { pass: PassView; choices: PassStatus[]; onClose: () => void; onDone: () => void }

function Override({ pass, choices, onClose, onDone }: OverrideProps) {
  const [status, setStatus] = useState(choices[0])
  const [reason, setReason] = useState('')
  const { busy, error, change } = useChange()

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (await change(`/api/passes/${pass.id}/override`, 'PUT', { status, reason })) onDone()
  }

  return (
    <Dialog title="Admin Override" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-gray-600">
          {pass.student.name} · Rm {pass.fromRoom} → {pass.to} (currently <strong>{statusText(pass.status)}</strong>)
        </p>
        <Field label="New Status">
          {(id) => (
            <select
              id={id}
              value={status}
              onChange={(e) => setStatus(e.target.value as typeof status)}
              className="input-field"
            >
              {choices.map((value) => (
                <option key={value} value={value}>
                  {OVERRIDE_LABELS[value]}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Reason" hint={`${STUDENTS_LOG_IN ? 'The student and the teacher' : 'The teacher'} can read this. It is also in the audit log.`}>
          {(id) => (
            <textarea
              id={id}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="input-field"
              rows={3}
              maxLength={250}
              required
            />
          )}
        </Field>
        <ErrorNote>{error}</ErrorNote>
        <DialogButtons onCancel={onClose}>
          <button type="submit" disabled={busy} className="btn-primary">
            Apply Override
          </button>
        </DialogButtons>
      </form>
    </Dialog>
  )
}

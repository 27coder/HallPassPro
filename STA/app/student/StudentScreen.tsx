'use client'

import { useState } from 'react'
import { HoldBanner, MyHistory, useWhere, type Me } from '@/components/student'
import { ErrorNote, Field, LiveStatus, PageHeader, StatusBadge, SuccessNote, TextField } from '@/components/ui'
import { useChange, useLive, useNow } from '@/lib/client'
import { OPEN_STATUSES } from '@/lib/pass-rules'
import { elapsed, type PassView } from '@/lib/view'

export default function StudentScreen({ userName }: { userName: string }) {
  const live = useLive<PassView[]>('/api/passes')
  const { data: me } = useLive<Me>('/api/me', 15_000)
  const places = useLive<{ id: string; name: string }[]>('/api/destinations', 300_000)
  const where = useWhere(me)
  const [to, setTo] = useState('')
  const [notes, setNotes] = useState('')
  const [success, setSuccess] = useState('')
  const requesting = useChange()
  const returning = useChange()

  const passes = live.data ?? []
  const open = passes.find((pass) => (OPEN_STATUSES as string[]).includes(pass.status))
  const onHold = me?.onHold === true
  const blocked = onHold || open !== undefined

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSuccess('')
    const { teacherId, fromRoom } = where
    if (!(await requesting.change('/api/passes', 'POST', { teacherId, fromRoom, to, notes }))) return
    setTo('')
    setNotes('')
    setSuccess('Pass request sent to your teacher!')
    void live.refresh()
  }

  const comeBack = async (passId: string) => {
    if (!(await returning.change(`/api/passes/${passId}/return`, 'PUT'))) return
    setSuccess('')
    void live.refresh()
  }

  return (
    <div className="min-h-screen p-4 sm:p-6">
      <div className="max-w-4xl mx-auto">
        <PageHeader label="STA Student" title="Student Dashboard">
          {me?.name ?? userName}
          {me?.grade && ` · ${me.grade} Grade`}
          {me?.teacher && ` · Teacher: ${me.teacher}`}
        </PageHeader>
        <LiveStatus live={live} />
        <HoldBanner me={me} />
        {open && <OpenPass pass={open} busy={returning.busy} error={returning.error} comeBack={() => comeBack(open.id)} />}

        <div className="card mb-8 p-4 sm:p-6">
          <h2 className="text-xl font-bold text-gray-800 mb-4">Request a Hall Pass</h2>
          <form onSubmit={submit} className="space-y-4">
            <ErrorNote>{requesting.error}</ErrorNote>
            <SuccessNote>{success}</SuccessNote>
            {where.fields(blocked)}
            <div>
              <TextField
                label="Destination"
                value={to}
                onChange={setTo}
                placeholder="Choose below, or type"
                maxLength={40}
                disabled={blocked}
                required
              />
              <div className="flex flex-wrap gap-2 mt-2">
                {places.data?.map(({ id, name }) => (
                  <button
                    key={id}
                    type="button"
                    disabled={blocked}
                    onClick={() => setTo(name)}
                    className={`px-3 py-1.5 rounded-full text-sm font-semibold border transition ${
                      to === name
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-indigo-50'
                    } disabled:opacity-40`}
                  >
                    {name}
                  </button>
                ))}
              </div>
            </div>
            <Field label="Reason / Notes (optional)">
              {(id) => (
                <textarea
                  id={id}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Keep it short, with no medical details"
                  className="input-field resize-none"
                  rows={2}
                  maxLength={300}
                  disabled={blocked}
                />
              )}
            </Field>
            <button type="submit" disabled={requesting.busy || blocked} className="btn-primary w-full">
              {onHold
                ? 'Blocked — Admin Hold Active'
                : open
                  ? 'Finish Your Current Pass First'
                  : requesting.busy
                    ? 'Submitting...'
                    : 'Request Pass'}
            </button>
          </form>
        </div>

        <MyHistory passes={passes} />
      </div>
    </div>
  )
}

const COLORS: Record<string, string> = {
  pending: 'bg-yellow-50 border-yellow-300',
  approved: 'bg-green-50 border-green-400',
  recalled: 'bg-orange-50 border-orange-400',
}
const WORDS: Record<string, string> = {
  pending: 'Pending Approval',
  approved: 'Active',
  recalled: 'Recalled — Return Now',
}

type OpenPassProps = { pass: PassView; busy: boolean; error: string; comeBack: () => void }

function OpenPass({ pass, busy, error, comeBack }: OpenPassProps) {
  const now = useNow()
  return (
    <div className={`mb-6 rounded-xl p-6 shadow-md border-2 ${COLORS[pass.status]}`}>
      <div className="flex flex-wrap justify-between items-center gap-4">
        <div>
          <div className="mb-2">
            <StatusBadge status={pass.status}>{WORDS[pass.status]}</StatusBadge>
          </div>
          <h2 className="text-2xl font-bold text-gray-800">
            Room {pass.fromRoom} → {pass.to}
          </h2>
          {pass.notes && <p className="text-gray-600 text-sm mt-1">{pass.notes}</p>}
          {pass.overrideReason && (
            <p className="text-xs text-indigo-700 font-medium mt-2">Admin note: {pass.overrideReason}</p>
          )}
        </div>
        {pass.status === 'pending' ? (
          <p className="text-sm font-medium text-yellow-800">
            Waiting for {pass.teacher?.name ?? 'a teacher'} to approve...
          </p>
        ) : (
          <div className="text-right">
            <p className="text-xs uppercase font-semibold text-gray-500">Time Out</p>
            <p className="text-4xl font-mono font-bold text-gray-800">{elapsed(pass.startedAt, now)}</p>
            {pass.status === 'recalled' ? (
              <p className="mt-3 text-sm font-semibold text-orange-800">
                Go back to class. Your teacher will confirm your return.
              </p>
            ) : (
              <button
                onClick={comeBack}
                disabled={busy}
                className="mt-3 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg text-sm font-semibold transition"
              >
                I&apos;m Back in Class
              </button>
            )}
          </div>
        )}
      </div>
      <ErrorNote>{error}</ErrorNote>
    </div>
  )
}

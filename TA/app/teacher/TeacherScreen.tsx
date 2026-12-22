'use client'

import { useState } from 'react'
import PassHistory from '@/components/PassHistory'
import StudentSearch from '@/components/StudentSearch'
import { ErrorNote, LiveStatus, PageHeader, SuccessNote, TextField } from '@/components/ui'
import { useChange, useLive, useNow } from '@/lib/client'
import { overdue } from '@/lib/pass-rules'
import { elapsed, type FoundStudent, type PassView } from '@/lib/view'

export default function TeacherScreen({ userName, ownRoom }: { userName: string; ownRoom: string }) {
  const live = useLive<PassView[]>('/api/passes')
  const roster = useLive<FoundStudent[]>('/api/students', 10_000)
  const places = useLive<{ id: string; name: string }[]>('/api/destinations', 300_000)
  const now = useNow()

  const [student, setStudent] = useState<FoundStudent | null>(null)
  const [fromRoom, setFromRoom] = useState(ownRoom)
  const [to, setTo] = useState('')
  const [notes, setNotes] = useState('')
  const [limit, setLimit] = useState('10')
  const [success, setSuccess] = useState('')
  const [version, setVersion] = useState(0)
  const issuing = useChange()
  const returning = useChange()

  const refresh = () => {
    setVersion((old) => old + 1)
    void live.refresh()
    void roster.refresh()
  }

  const issue = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!student) return
    setSuccess('')
    const pass = { studentId: student.id, fromRoom, to, notes, maxDurationMin: Number(limit) }
    if (!(await issuing.change('/api/passes', 'POST', pass))) return
    setSuccess(`${student.name} has a pass to ${to}. The timer is running.`)
    setStudent(null)
    setTo('')
    setNotes('')
    refresh()
  }

  const confirmReturn = async (passId: string) => {
    if (await returning.change(`/api/passes/${passId}/return`, 'PUT')) refresh()
  }

  const choose = (chosen: FoundStudent) => {
    setStudent(chosen)
    setSuccess('')
    issuing.setError('')
  }

  // The same for a student in the search and in the roster.
  const studentButton = (found: FoundStudent, close?: () => void) =>
    found.pass ? (
      <span className="flex items-center gap-2">
        <span className="badge badge-active">Out</span>
        <button
          type="button"
          onClick={() => confirmReturn(found.pass!.id)}
          disabled={returning.busy}
          className="text-xs font-semibold text-emerald-700 hover:underline py-1"
        >
          Confirm Return
        </button>
      </span>
    ) : found.onHold ? (
      <span className="badge badge-hold">HOLD</span>
    ) : (
      <button
        type="button"
        onClick={() => {
          choose(found)
          close?.()
        }}
        className="text-sm font-semibold text-emerald-700 hover:underline px-2 py-1"
      >
        Select
      </button>
    )

  const passes = live.data ?? []
  const active = passes.filter((pass) => pass.status === 'active' || pass.status === 'recalled')
  const finished = passes.filter((pass) => pass.status === 'returned' || pass.status === 'revoked')

  return (
    <div className="min-h-screen p-4 sm:p-6">
      <div className="max-w-6xl mx-auto">
        <PageHeader label="TA Teacher" title="Issue & Track Hall Passes">
          Welcome, {userName} · Direct issue mode (no student requests)
        </PageHeader>
        <LiveStatus live={live} />

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 mb-6">
          <div className="card lg:col-span-3 p-4 sm:p-6">
            <h2 className="text-xl font-bold text-gray-800 mb-4">Create Pass for Student</h2>
            <form onSubmit={issue} className="space-y-4">
              <SuccessNote>{success}</SuccessNote>
              {student ? (
                <div className="flex justify-between items-center gap-3 bg-emerald-50 border border-emerald-300 rounded-lg px-4 py-3">
                  <p>
                    <strong>{student.name}</strong> <span className="text-sm text-gray-600">{student.code}</span>
                  </p>
                  <button type="button" onClick={() => setStudent(null)} className="text-sm font-semibold text-emerald-800 hover:underline">
                    Change
                  </button>
                </div>
              ) : (
                <div>
                  <p className="label-text">Student (anyone in the school)</p>
                  <StudentSearch version={version}>{studentButton}</StudentSearch>
                </div>
              )}

              <div>
                <TextField label="Destination" value={to} onChange={setTo} placeholder="Choose below, or type" maxLength={40} required />
                <div className="flex flex-wrap gap-2 mt-2">
                  {places.data?.map(({ id, name }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setTo(name)}
                      className={`px-3 py-1.5 rounded-full text-sm font-semibold border transition ${
                        to === name
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-emerald-50'
                      }`}
                    >
                      {name}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <TextField label="From Room" value={fromRoom} onChange={setFromRoom} placeholder="e.g., 101" maxLength={30} required />
                <TextField label="Time Limit (min)" type="number" min={2} max={60} value={limit} onChange={setLimit} required />
              </div>
              <TextField label="Notes (optional)" value={notes} onChange={setNotes} placeholder="Short, with no medical details" maxLength={300} />

              <ErrorNote>{issuing.error}</ErrorNote>
              <button type="submit" disabled={issuing.busy || !student || !to} className="btn-primary w-full">
                {issuing.busy ? 'Issuing Pass...' : student ? 'Issue Active Pass Now' : 'Choose a student first'}
              </button>
            </form>
          </div>

          <div className="card lg:col-span-2 p-4 sm:p-6">
            <h2 className="text-xl font-bold text-gray-800 mb-4">My Roster {roster.data && `(${roster.data.length})`}</h2>
            {roster.problem && <ErrorNote>{roster.problem}</ErrorNote>}
            <div className="space-y-2.5 max-h-96 overflow-y-auto">
              {roster.data?.map((found) => (
                <div
                  key={found.id}
                  className={`p-3 rounded-lg border flex flex-wrap justify-between items-center gap-2 ${
                    found.onHold
                      ? 'bg-red-50 border-red-200'
                      : found.pass
                        ? 'bg-emerald-50 border-emerald-200'
                        : 'bg-gray-50 border-gray-200'
                  }`}
                >
                  <div>
                    <p className="font-semibold text-sm text-gray-800">{found.name}</p>
                    <p className="text-xs text-gray-500">{found.code}</p>
                    {found.holdReason && <p className="text-xs text-red-700">{found.holdReason}</p>}
                  </div>
                  {studentButton(found)}
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="card mb-6 p-4 sm:p-6">
          <h2 className="text-xl font-bold text-gray-800 mb-4">Active Passes ({active.length})</h2>
          <ErrorNote>{returning.error}</ErrorNote>
          {active.length === 0 ? (
            <p className="text-gray-500 text-center py-6">None of your students are out.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {active.map((pass) => {
                const late = overdue(pass, now) !== null
                return (
                  <div
                    key={pass.id}
                    className={`border-2 rounded-lg p-4 ${
                      pass.status === 'recalled'
                        ? 'border-orange-400 bg-orange-50'
                        : late
                          ? 'border-red-400 bg-red-50'
                          : 'border-emerald-200 bg-emerald-50'
                    }`}
                  >
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <p className="font-bold text-gray-800">{pass.student.name}</p>
                        <p className="text-sm text-gray-600">
                          Rm <strong>{pass.fromRoom}</strong> → <strong>{pass.to}</strong> (limit {pass.limitMin}m)
                        </p>
                        {pass.notes && <p className="text-xs text-gray-600 mt-1">{pass.notes}</p>}
                        {pass.overrideReason && (
                          <p className="text-xs text-orange-700 font-medium mt-1">Admin: {pass.overrideReason}</p>
                        )}
                      </div>
                      <span className={`font-mono text-xl font-bold ${late ? 'text-red-700' : 'text-emerald-800'}`}>
                        {elapsed(pass.startedAt, now)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center gap-2 mt-3">
                      <span className="text-xs font-semibold text-gray-600">
                        {pass.status === 'recalled' ? 'Recalled by Admin' : late ? `Overdue (>${pass.limitMin}m)` : 'Out of class'}
                      </span>
                      <button
                        onClick={() => confirmReturn(pass.id)}
                        disabled={returning.busy}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-sm font-semibold"
                      >
                        Confirm Return
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        <PassHistory passes={finished} />
      </div>
    </div>
  )
}

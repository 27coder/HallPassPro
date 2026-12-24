'use client'

import { useState } from 'react'
import { Dialog, DialogButtons, ErrorNote, Field, LiveStatus, OnePassword, TextField } from '@/components/ui'
import { STUDENT_CODE, STUDENTS_LOG_IN } from '@/lib/app-config'
import { useChange, useLive } from '@/lib/client'
import { oneTimeDays } from '@/lib/security/one-time'
import { dateAndTime, type StaffView, type StudentView } from '@/lib/view'
import ImportStudents from './ImportStudents'
import LoginHelp from './LoginHelp'

const FILTERS = { all: 'All students', hold: 'On hold', inactive: 'Deactivated' }

type Page = { total: number; pages: number; students: StudentView[] }
type Open = { what: 'add' | 'import' } | { what: 'edit' | 'hold'; id: string }

export default function Students() {
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [open, setOpen] = useState<Open | null>(null)
  const { busy, error, change } = useChange()

  const params = new URLSearchParams({ filter, page: String(page), q: search.trim() })
  const live = useLive<Page>(`/api/admin/students?${params}`, 30_000)
  const student = open && 'id' in open ? live.data?.students.find((someone) => someone.id === open.id) : undefined

  const close = () => setOpen(null)
  const lift = async (id: string) => {
    if (await change('/api/admin/holds', 'POST', { studentId: id, isOnHold: false })) live.refresh()
  }

  return (
    <div className="card">
      <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
        <h2 className="text-xl font-bold text-gray-800">Students & Holds {live.data && `(${live.data.total})`}</h2>
        <div className="flex flex-wrap gap-2">
          <input
            type="search"
            placeholder={`Name or ${STUDENT_CODE.label}...`}
            aria-label="Search students"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
            className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm"
          />
          <select
            aria-label="Show"
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value)
              setPage(1)
            }}
            className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm bg-white"
          >
            {Object.entries(FILTERS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <button onClick={() => setOpen({ what: 'import' })} className="btn-secondary text-sm">
            Import CSV
          </button>
          <button onClick={() => setOpen({ what: 'add' })} className="btn-primary text-sm py-2">
            + Add Student
          </button>
        </div>
      </div>
      {(!live.data || live.problem) && <LiveStatus live={live} />}
      <ErrorNote>{error}</ErrorNote>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b">
            <tr className="text-left text-gray-600">
              {['Student', 'Grade', 'Teacher', 'Status', 'Action'].map((title) => (
                <th key={title} className="px-4 py-3">
                  {title}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {live.data?.students.map((someone) => (
              <tr key={someone.id}>
                <td className="px-4 py-3">
                  <p className="font-semibold">{someone.name}</p>
                  <p className="text-xs text-gray-500">{someone.code}</p>
                </td>
                <td className="px-4 py-3 text-gray-600">{someone.grade ?? '—'}</td>
                <td className="px-4 py-3 text-gray-600">{someone.teacher?.name ?? 'Unassigned'}</td>
                <td className="px-4 py-3">
                  {!someone.active ? (
                    <span className="badge badge-neutral">Deactivated</span>
                  ) : someone.onHold ? (
                    <>
                      <span className="badge badge-hold">ON HOLD</span>
                      <p className="text-xs text-red-700 mt-1">{someone.holdReason}</p>
                      {someone.holdUntil && <p className="text-xs text-gray-500">Until {dateAndTime(someone.holdUntil)}</p>}
                    </>
                  ) : (
                    'Clear'
                  )}
                  {someone.active && someone.locked && <span className="ml-2 badge badge-hold">Login locked</span>}
                </td>
                <td className="px-4 py-3 whitespace-nowrap">
                  <button
                    onClick={() => setOpen({ what: 'edit', id: someone.id })}
                    aria-label={`Edit ${someone.name}`}
                    className="bg-brand-600 hover:bg-brand-700 text-white px-3 py-1.5 rounded-lg text-xs font-semibold mr-2"
                  >
                    Edit
                  </button>
                  {someone.active &&
                    (someone.onHold ? (
                      <button
                        onClick={() => lift(someone.id)}
                        disabled={busy}
                        className="bg-green-600 hover:bg-green-700 text-white px-3 py-1.5 rounded-lg text-xs font-semibold"
                      >
                        Lift Hold
                      </button>
                    ) : (
                      <button
                        onClick={() => setOpen({ what: 'hold', id: someone.id })}
                        className="bg-red-600 hover:bg-red-700 text-white px-3 py-1.5 rounded-lg text-xs font-semibold"
                      >
                        Place Hold
                      </button>
                    ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {live.data?.students.length === 0 && <p className="text-gray-500 text-center py-6">No students found.</p>}
      </div>

      {live.data && live.data.pages > 1 && (
        <div className="flex justify-center items-center gap-3 mt-4 text-sm">
          <button onClick={() => setPage(page - 1)} disabled={page <= 1} className="btn-secondary disabled:opacity-40">
            Back
          </button>
          Page {page} of {live.data.pages}
          <button onClick={() => setPage(page + 1)} disabled={page >= live.data.pages} className="btn-secondary disabled:opacity-40">
            Next
          </button>
        </div>
      )}

      {open?.what === 'add' && <StudentDialog onClose={close} refresh={live.refresh} />}
      {open?.what === 'import' && <ImportStudents onClose={close} refresh={live.refresh} />}
      {open?.what === 'edit' && student && (
        <StudentDialog key={student.id} student={student} onClose={close} refresh={live.refresh} />
      )}
      {open?.what === 'hold' && student && <HoldDialog student={student} onClose={close} refresh={live.refresh} />}
    </div>
  )
}

type DialogProps = { onClose: () => void; refresh: () => void }

function StudentDialog({ student, onClose, refresh }: DialogProps & { student?: StudentView }) {
  const staff = useLive<StaffView[]>('/api/admin/staff', 60_000)
  const [name, setName] = useState(student?.name ?? '')
  const [code, setCode] = useState(student?.code ?? '')
  const [grade, setGrade] = useState(student?.grade ?? '')
  const [teacherId, setTeacherId] = useState(student?.teacherId ?? '')
  const [password, setPassword] = useState('')
  const { busy, error, change } = useChange()

  const teachers = staff.data?.filter((person) => person.role === 'teacher' && person.active) ?? []

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const details = { name, code, grade, teacherId: teacherId || null }
    const answer = student
      ? await change(`/api/admin/students/${student.id}`, 'PATCH', details)
      : await change<{ password: string | null }>('/api/admin/students', 'POST', details)
    if (!answer) return
    refresh()
    if ('password' in answer && answer.password) setPassword(answer.password)
    else onClose()
  }

  const setActive = async (active: boolean) => {
    if (!student || !(await change(`/api/admin/students/${student.id}`, 'PATCH', { active }))) return
    refresh()
    onClose()
  }

  if (password) {
    return (
      <Dialog title="Student Added" onClose={onClose}>
        <OnePassword name={name} login={code} password={password} days={oneTimeDays('student')} />
        <DialogButtons onCancel={onClose} />
      </Dialog>
    )
  }

  return (
    <Dialog title={student ? `Edit ${student.name}` : 'Add Student'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <TextField label="Full Name" value={name} onChange={setName} maxLength={80} required />
        <TextField
          label={STUDENTS_LOG_IN ? `${STUDENT_CODE.label} (their login)` : STUDENT_CODE.label}
          type={STUDENTS_LOG_IN ? 'email' : 'text'}
          value={code}
          onChange={setCode}
          placeholder={STUDENT_CODE.example}
          autoComplete="off"
          required
        />
        <TextField label="Grade (optional)" value={grade} onChange={setGrade} placeholder="10th" maxLength={20} />
        <Field label="Teacher (optional)">
          {(id) => (
            <select id={id} value={teacherId} onChange={(e) => setTeacherId(e.target.value)} className="input-field">
              <option value="">No teacher</option>
              {student?.teacherId && !teachers.some((teacher) => teacher.id === student.teacherId) && (
                <option value={student.teacherId}>{student.teacher?.name}</option>
              )}
              {teachers.map((teacher) => (
                <option key={teacher.id} value={teacher.id}>
                  {teacher.name} {teacher.room && `(Rm ${teacher.room})`}
                </option>
              ))}
            </select>
          )}
        </Field>
        <ErrorNote>{error}</ErrorNote>
        <DialogButtons onCancel={onClose}>
          {student && (
            <button type="button" onClick={() => setActive(!student.active)} disabled={busy} className="btn-secondary text-red-700">
              {student.active ? 'Deactivate' : 'Reactivate'}
            </button>
          )}
          <button type="submit" disabled={busy} className="btn-primary">
            {student ? 'Save' : 'Add Student'}
          </button>
        </DialogButtons>
      </form>
      {STUDENTS_LOG_IN && student?.active && (
        <div className="mt-4">
          <LoginHelp person={{ ...student, login: student.code, days: oneTimeDays('student') }} refresh={refresh} />
        </div>
      )}
    </Dialog>
  )
}

function HoldDialog({ student, onClose, refresh }: DialogProps & { student: StudentView }) {
  const [reason, setReason] = useState('')
  const [until, setUntil] = useState('')
  const { busy, error, change } = useChange()

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    // The picker gives local time with no zone. Convert here, because the server runs in UTC.
    const holdUntil = until ? new Date(until).toISOString() : null
    if (!(await change('/api/admin/holds', 'POST', { studentId: student.id, isOnHold: true, reason, holdUntil }))) return
    refresh()
    onClose()
  }

  return (
    <Dialog title={`Place Hold on ${student.name}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field
          label="Reason"
          hint={`${STUDENTS_LOG_IN ? 'The student' : "The student's teacher"} can read this. Keep it short, with no medical details.`}
        >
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
        <TextField label="Expires At (optional)" type="datetime-local" value={until} onChange={setUntil} />
        <ErrorNote>{error}</ErrorNote>
        <DialogButtons onCancel={onClose}>
          <button
            type="submit"
            disabled={busy}
            className="bg-red-600 hover:bg-red-700 text-white px-5 py-2.5 rounded-lg font-semibold"
          >
            Confirm Hold
          </button>
        </DialogButtons>
      </form>
    </Dialog>
  )
}

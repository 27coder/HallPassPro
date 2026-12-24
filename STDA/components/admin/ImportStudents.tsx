'use client'

import { useState } from 'react'
import { Dialog, DialogButtons, ErrorNote } from '@/components/ui'
import { STUDENT_CODE, STUDENTS_LOG_IN } from '@/lib/app-config'
import { useChange } from '@/lib/client'
import { writeCsv } from '@/lib/csv'
import { oneTimeDays } from '@/lib/security/one-time'
import type { CheckedRow } from '@/lib/student-import'

type Row = Omit<CheckedRow, 'details' | 'id'>
type Password = { name: string; code: string; password: string }
type Answer = { rows: Row[]; passwords?: Password[] }

const WORDS: Record<Row['result'], string> = { new: 'Add', change: 'Change', same: 'No change', problem: 'Skip' }
const COLORS: Record<Row['result'], string> = {
  new: 'text-green-700',
  change: 'text-brand-700',
  same: 'text-gray-500',
  problem: 'text-red-700',
}

function downloadPasswords(passwords: Password[]) {
  const table = passwords.map(({ name, code, password }) => [name, code, password])
  const file = new Blob([writeCsv([['Name', STUDENT_CODE.label, 'One-time password'], ...table])], { type: 'text/csv' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = 'student-passwords.csv'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
}

export default function ImportStudents({ onClose, refresh }: { onClose: () => void; refresh: () => void }) {
  const [csv, setCsv] = useState('')
  const [answer, setAnswer] = useState<Answer | null>(null)
  const [saved, setSaved] = useState(false)
  const { busy, error, change } = useChange()

  const rows = answer?.rows ?? []
  const count = (result: Row['result']) => rows.filter((row) => row.result === result).length
  const toSave = count('new') + count('change')

  const check = async (file: File | undefined) => {
    setAnswer(null)
    if (!file) return
    const content = await file.text()
    setCsv(content)
    setAnswer(await change<Answer>('/api/admin/students/import', 'POST', { csv: content, save: false }))
  }

  const save = async () => {
    const result = await change<Answer>('/api/admin/students/import', 'POST', { csv, save: true })
    if (!result) return
    setAnswer(result)
    setSaved(true)
    refresh()
    if (result.passwords?.length) downloadPasswords(result.passwords)
  }

  return (
    <Dialog title="Import Students" onClose={onClose} wide>
      <div className="space-y-4 text-sm">
        {saved ? (
          <p role="status" className="bg-green-50 border border-green-200 text-green-800 px-4 py-3 rounded-lg">
            Done: {count('new')} added, {count('change')} changed, {count('problem')} skipped.
          </p>
        ) : (
          <>
            <p className="text-gray-600">
              Choose a spreadsheet saved as CSV. The first row needs the column names: <strong>Name</strong> and{' '}
              <strong>{STUDENT_CODE.csvHeader}</strong>, and if you like <strong>Grade</strong> and{' '}
              <strong>Teacher email</strong>. Nothing is saved until you have seen the list.
            </p>
            <input
              type="file"
              accept=".csv,text/csv"
              aria-label="CSV file"
              // Forget the last file, or choosing the same one again after a correction does nothing.
              onClick={(e) => (e.currentTarget.value = '')}
              onChange={(e) => check(e.target.files?.[0])}
              disabled={busy}
              className="block w-full text-sm"
            />
          </>
        )}

        {saved && STUDENTS_LOG_IN && answer?.passwords && answer.passwords.length > 0 && (
          <div className="bg-amber-50 border border-amber-300 rounded-lg p-4 space-y-2">
            <p>
              The one-time passwords were downloaded as <strong>student-passwords.csv</strong>. They won&apos;t be shown
              again, and they work for {oneTimeDays('student')} days. Delete the file once every student has theirs.
            </p>
            <button type="button" onClick={() => downloadPasswords(answer.passwords!)} className="btn-secondary">
              Download again
            </button>
          </div>
        )}

        <ErrorNote>{error}</ErrorNote>
        {busy && <p className="text-gray-500">Working…</p>}

        {rows.length > 0 && !saved && (
          <p>
            <strong>{count('new')}</strong> to add, <strong>{count('change')}</strong> to change,{' '}
            <strong>{count('same')}</strong> already right, <strong className="text-red-700">{count('problem')}</strong>{' '}
            with a problem.
          </p>
        )}
        {rows.length > 0 && (
          <div className="overflow-auto max-h-72 border rounded-lg">
            <table className="w-full">
              <thead className="bg-gray-50 border-b text-left text-gray-600 sticky top-0">
                <tr>
                  {['Line', 'Student', STUDENT_CODE.label, 'What happens'].map((title) => (
                    <th key={title} className="px-3 py-2">
                      {title}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                {[...rows]
                  .sort((a, b) => Number(b.result === 'problem') - Number(a.result === 'problem'))
                  .map((row) => (
                    <tr key={row.line}>
                      <td className="px-3 py-1.5 text-gray-500">{row.line}</td>
                      <td className="px-3 py-1.5 font-medium">{row.name || '—'}</td>
                      <td className="px-3 py-1.5">{row.code || '—'}</td>
                      <td className={`px-3 py-1.5 ${COLORS[row.result]}`}>
                        {WORDS[row.result]}
                        {row.message && `: ${row.message}`}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}

        <DialogButtons onCancel={onClose}>
          {!saved && answer && toSave > 0 && (
            <button type="button" onClick={save} disabled={busy} className="btn-primary">
              Import {toSave} {toSave === 1 ? 'student' : 'students'}
            </button>
          )}
        </DialogButtons>
      </div>
    </Dialog>
  )
}

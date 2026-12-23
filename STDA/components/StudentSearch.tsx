'use client'

import { useEffect, useState } from 'react'
import { STUDENT_CODE } from '@/lib/app-config'
import { api } from '@/lib/client'
import { MOST_FOUND, type FoundStudent } from '@/lib/view'
import { ErrorNote } from './ui'

/** Finds any student in the school. `children` draws what can be done with each one. */
export default function StudentSearch(props: {
  children: (student: FoundStudent, close: () => void) => React.ReactNode
  /** Change it to search again, after something was done with a student. */
  version?: number
}) {
  const [typed, setTyped] = useState('')
  const [found, setFound] = useState<{ q: string; students: FoundStudent[]; error: string } | null>(null)
  const q = typed.trim()
  const { version = 0 } = props

  useEffect(() => {
    if (q.length < 2) return
    let current = true
    // Wait for a short pause in the typing.
    const wait = setTimeout(async () => {
      const answer = await api<FoundStudent[]>(`/api/students?q=${encodeURIComponent(q)}`)
      if (current) setFound({ q, students: answer.data ?? [], error: answer.error ?? '' })
    }, 200)
    return () => {
      current = false
      clearTimeout(wait)
    }
  }, [q, version])

  const result = q.length >= 2 ? found : null
  return (
    <div className="space-y-2">
      <input
        type="search"
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
        placeholder={`Name or ${STUDENT_CODE.label}...`}
        aria-label="Find a student"
        autoComplete="off"
        className="input-field"
      />
      {result && (
        <>
          <ErrorNote>{result.error}</ErrorNote>
          {result.students.length === 0 && !result.error && result.q === q && (
            <p className="text-sm text-gray-500 px-1">No student found.</p>
          )}
          <ul className="divide-y border border-gray-200 rounded-lg overflow-hidden empty:hidden" aria-label="Students found">
            {result.students.slice(0, MOST_FOUND).map((student) => (
              <li key={student.id} className="flex flex-wrap justify-between items-center gap-2 px-3 py-2 bg-white">
                <div className="min-w-0">
                  <p className="font-semibold text-sm text-gray-800">{student.name}</p>
                  <p className="text-xs text-gray-500 break-all">{student.code}</p>
                </div>
                {props.children(student, () => setTyped(''))}
              </li>
            ))}
          </ul>
          {result.students.length > MOST_FOUND && (
            <p className="text-sm text-gray-600 px-1">More students match. Type more of the name.</p>
          )}
        </>
      )}
    </div>
  )
}

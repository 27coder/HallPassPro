import type { StudentDetails } from './students'

// Reading a list of students. No database in here, so it is easy to test.

export const MOST_ROWS = 2000

const COLUMNS = {
  name: ['name', 'student name', 'full name', 'student'],
  first: ['first name', 'first', 'given name'],
  last: ['last name', 'last', 'surname', 'family name'],
  grade: ['grade', 'grade level', 'year'],
  teacher: ['teacher email', 'teacher', 'homeroom teacher email', 'homeroom teacher'],
}
type Column = keyof typeof COLUMNS | 'code'

export type RawRow = { line: number; name: string; code: string; grade: string; teacher: string }

/** Finds the columns by the words in the first row, in any order. Other columns are ignored. */
export function readRows(table: string[][], codeNames: string[]): { rows: RawRow[]; problem?: undefined } | { rows?: undefined; problem: string } {
  const header = (table[0] ?? []).map((cell) => cell.toLowerCase().replace(/[_*]/g, ' ').trim())
  const find = (column: Column) => {
    const names = column === 'code' ? codeNames : COLUMNS[column]
    return names.map((name) => header.indexOf(name)).find((index) => index >= 0) ?? -1
  }
  const at = { name: find('name'), first: find('first'), last: find('last'), code: find('code'), grade: find('grade'), teacher: find('teacher') }

  const hasName = at.name >= 0 || (at.first >= 0 && at.last >= 0)
  if (!hasName || at.code < 0) {
    return { problem: `The first row must have the column names. "Name" and "${codeNames[0]}" are needed.` }
  }

  const rows = table
    .slice(1)
    .map((cells, index) => {
      const cell = (i: number) => (i < 0 ? '' : cells[i] ?? '')
      const name = at.name >= 0 ? cell(at.name) : `${cell(at.first)} ${cell(at.last)}`
      return { line: index + 2, name: name.trim(), code: cell(at.code), grade: cell(at.grade), teacher: cell(at.teacher) }
    })
    .filter((row) => row.name || row.code || row.grade || row.teacher)
  if (rows.length === 0) return { problem: 'There are no students in this file.' }
  if (rows.length > MOST_ROWS) return { problem: `That's more than ${MOST_ROWS} students. Please split the file.` }
  return { rows }
}

type Existing = StudentDetails & { id: string; active: boolean; isStudent: boolean; teacher: { name: string } | null }
type Tools = {
  cleanCode: (value: string) => { code?: string; problem?: string }
  cleanText: (value: string, max: number) => string
}

export type CheckedRow = {
  line: number
  name: string
  code: string
  result: 'new' | 'change' | 'same' | 'problem'
  message: string
  details?: StudentDetails
  id?: string
}

/** Decides what happens with each row. Empty cells never erase what is already saved. */
export function checkRows(
  rows: RawRow[],
  existing: Map<string, Existing>,
  teacherIds: Map<string, string>,
  { cleanCode, cleanText }: Tools,
): CheckedRow[] {
  const seen = new Map<string, number>()
  return rows.map((row) => {
    const name = cleanText(row.name, 80)
    const { code, problem } = cleanCode(row.code)
    const base = { line: row.line, name, code: code ?? row.code }
    const stop = (message: string): CheckedRow => ({ ...base, result: 'problem', message })

    if (code === undefined) return stop(problem ?? 'Not valid')
    if (!name) return stop('Name is required')
    const earlier = seen.get(code)
    if (earlier) return stop(`The same student is already on line ${earlier}`)
    seen.set(code, row.line)

    const teacherId = row.teacher ? teacherIds.get(row.teacher.toLowerCase()) : undefined
    if (row.teacher && !teacherId) return stop(`No active teacher has the email ${row.teacher}`)

    const now = existing.get(code)
    if (now && !now.isStudent) return stop('A staff member uses this email')
    if (now && !now.active) return stop('This student is deactivated. Reactivate them first')

    const details = {
      name,
      code,
      grade: cleanText(row.grade, 20) || now?.grade || null,
      teacherId: teacherId ?? now?.teacherId ?? null,
    }
    if (!now) return { ...base, result: 'new', message: '', details }
    const changed = [
      now.name !== details.name && `name was ${now.name}`,
      now.grade !== details.grade && `grade was ${now.grade ?? 'empty'}`,
      now.teacherId !== details.teacherId && `teacher was ${now.teacher?.name ?? 'nobody'}`,
    ].filter(Boolean)
    if (changed.length === 0) return { ...base, result: 'same', message: '' }
    return { ...base, result: 'change', message: changed.join(', '), details, id: now.id }
  })
}

import { expect, test } from 'vitest'
import { parseCsv, writeCsv } from '@/lib/csv'
import { checkRows, MOST_ROWS, readRows } from '@/lib/student-import'

test.each([
  ['plain', 'a,b\n1,2\n', [['a', 'b'], ['1', '2']]],
  ['Excel on Windows', '\ufeffa;b\r\n1;2\r\n', [['a', 'b'], ['1', '2']]],
  ['no line break at the end', 'a,b\n1,', [['a', 'b'], ['1', '']]],
  ['quotes', 'a\n"Lee, ""Jo"" Ann"\n"two\nlines"', [['a'], ['Lee, "Jo" Ann'], ['two\nlines']]],
  ['a quote inside a word', "a\nO'Brien 5\"\n", [['a'], ['O\'Brien 5"']]],
  ['empty', '', []],
])('reads CSV: %s', (_name, csv, rows) => {
  expect(parseCsv(csv).table).toEqual(rows)
})

test('a quote that is never closed is a clear problem, not one very long cell', () => {
  const { table, problem } = parseCsv('Name,ID,Grade\nAna,1,9\nBen,2,"10th\nCleo,3,9\n')
  expect(table).toBeUndefined()
  expect(problem).toContain('Line 3')
})

test('writes CSV that reads back the same, and that Excel never runs as a formula', () => {
  const rows = [['Lee, "Jo"', 'x;y'], ["O'Brien", 'é\n中']]
  expect(parseCsv(writeCsv(rows)).table).toEqual(rows)
  expect(writeCsv([['=1+1', '+1', '-1', '@a']])).toContain("'=1+1,'+1,'-1,'@a")
})

const CODES = ['student id', 'id']
const read = (csv: string) => readRows(parseCsv(csv).table ?? [], CODES)

test('finds the columns by name, in any order', () => {
  const expected = [{ line: 2, name: 'Ana Diaz', code: '7', grade: '9th', teacher: 't@x.org' }]
  expect(read('Student ID,Name,Teacher Email,Grade,Bus\n7,Ana Diaz,t@x.org,9th,4').rows).toEqual(expected)
  expect(read('ID,LAST_NAME,First Name,grade,teacher\n7,Diaz,Ana,9th,t@x.org').rows).toEqual(expected)
})

test('says what is wrong with the whole file', () => {
  expect(read('Name,Grade\nAna,9').problem).toContain('student id')
  expect(read('').problem).toBeTruthy()
  expect(read('Name,ID\n,\n').problem).toContain('no students')
  expect(read('Name,ID\n' + 'a,1\n'.repeat(MOST_ROWS + 1)).problem).toContain(String(MOST_ROWS))
})

const saved = { id: 'x1', name: 'Ana Diaz', code: '1', grade: '9th', teacherId: 't1', teacher: { name: 'Ms. Old' }, active: true, isStudent: true }
const check = (line: string, more = {}) =>
  checkRows(
    read(`Name,ID,Grade,Teacher\n${line}`).rows ?? [],
    new Map([['1', { ...saved, ...more }]]),
    new Map([['t2@x.org', 't2']]),
    {
      cleanCode: (value) => (value ? { code: value } : { problem: 'Student ID is required' }),
      cleanText: (value, max) => value.trim().slice(0, max),
    },
  )

test.each([
  ['Ben,2,,', 'new', ''],
  ['Ana Diaz,1,9th,', 'same', ''],
  ['Ana Diaz,1,,', 'same', ''],
  ['Ana Diaz-Lee,1,10th,T2@X.org', 'change', 'name was Ana Diaz, grade was 9th, teacher was Ms. Old'],
  ['Ben,,,', 'problem', 'Student ID is required'],
  [',2,,', 'problem', 'Name is required'],
  ['Ben,2,,nobody@x.org', 'problem', 'nobody@x.org'],
])('a row in the file: %s', (line, result, message) => {
  const [row] = check(line)
  expect(row.result).toBe(result)
  expect(row.message).toContain(message)
})

test('empty cells keep what was saved', () => {
  expect(check('Ana D,1,,')[0].details).toEqual({ name: 'Ana D', code: '1', grade: '9th', teacherId: 't1' })
})

test('the same student twice, a deactivated student and a staff member are skipped', () => {
  expect(check('Ben,2,,\nBen,2,,').map((row) => row.result)).toEqual(['new', 'problem'])
  expect(check('Ana,1,,', { active: false })[0].message).toContain('deactivated')
  expect(check('Ana,1,,', { isStudent: false })[0].message).toContain('staff')
})

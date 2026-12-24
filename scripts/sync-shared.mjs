// Some files must be the same in several apps. Edit them only in the app they come from, then run:
//   node scripts/sync-shared.mjs           copies them to the other apps
//   node scripts/sync-shared.mjs --check   changes nothing, and fails if they differ
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
// Single files, and whole folders. A file that isn't in the first app is removed from the copies of a folder.
const ALL_APPS = [
  'lib/security',
  'lib/accounts.ts',
  'lib/audit.ts',
  'lib/auth.ts',
  'lib/change-pass.ts',
  'lib/client.ts',
  'lib/cloud-sql.js',
  'lib/csv.ts',
  'lib/date-range.ts',
  'lib/db.ts',
  'lib/ended-sessions.ts',
  'lib/insights.ts',
  'lib/pass-list.ts',
  'lib/respond.ts',
  'lib/sanitize.ts',
  'lib/school-day.ts',
  'lib/staff.ts',
  'lib/student-admin.ts',
  'lib/student-import.ts',
  'lib/view.ts',
  'components/ui.tsx',
  'components/OlderPasses.tsx',
  'components/PassHistory.tsx',
  'components/StudentSearch.tsx',
  'components/admin/Audit.tsx',
  'components/admin/ImportStudents.tsx',
  'components/admin/Insights.tsx',
  'components/admin/LoginHelp.tsx',
  'components/admin/Passes.tsx',
  'components/admin/Staff.tsx',
  'components/admin/Students.tsx',
  'app/account',
  'app/admin',
  'app/api/account',
  'app/api/admin',
  'app/api/auth',
  'app/api/passes/[id]',
  'app/api/passes/older',
  'app/api/students',
  'scripts',
  'tests',
  'types',
  'eslint.config.mjs',
  'instrumentation.ts',
  'proxy.ts',
  'next.config.ts',
  'vitest.config.mts',
]
// Only STDA has desks, so its destinations are different.
const WITHOUT_DESKS = [
  'lib/staff-desk.ts',
  'components/admin/DeskField.tsx',
  'components/admin/Destinations.tsx',
  'app/api/destinations',
]
// Only where students log in.
const STUDENTS_LOG_IN = [
  'lib/students.ts',
  'components/FindStudent.tsx',
  'components/student.tsx',
  'app/api/me',
  'app/api/teachers',
]

const GROUPS = [
  { from: 'TA', to: ['STA', 'STDA'], files: ALL_APPS },
  { from: 'TA', to: ['STA'], files: WITHOUT_DESKS },
  { from: 'STA', to: ['STDA'], files: STUDENTS_LOG_IN },
]

const check = process.argv.includes('--check')

function list(app, shared) {
  const dir = join(ROOT, app, shared)
  if (!existsSync(dir)) return []
  if (statSync(dir).isFile()) return [join(shared)]
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath ?? entry.path, entry.name).slice(join(ROOT, app).length + 1))
}

const read = (path) => (existsSync(path) ? readFileSync(path, 'utf8').replaceAll('\r\n', '\n') : null)

let differences = 0

function sync(from, app, file) {
  const content = read(join(ROOT, from, file))
  const target = join(ROOT, app, file)
  if (content === read(target)) return

  differences++
  console.log(`${check ? 'Different' : 'Updated'}: ${app}/${file.replaceAll('\\', '/')}`)
  if (check) return
  if (content === null) {
    rmSync(target)
  } else {
    mkdirSync(dirname(target), { recursive: true })
    writeFileSync(target, content)
  }
}

for (const { from, to, files } of GROUPS) {
  for (const shared of files) {
    const wanted = list(from, shared)
    if (wanted.length === 0) throw new Error(`${from}/${shared} is missing or empty. Nothing was changed.`)
    for (const app of to) {
      for (const file of new Set([...wanted, ...list(app, shared)])) sync(from, app, file)
    }
  }
}

if (check && differences > 0) {
  console.error('Edit these in the app they come from, then run: node scripts/sync-shared.mjs')
  process.exitCode = 1
} else if (differences === 0) {
  console.log('The shared files are the same in all three apps.')
}

// Some files must be the same in all three apps. Edit them in TA only, then run:
//   node scripts/sync-shared.mjs           copies them to STA and STDA
//   node scripts/sync-shared.mjs --check   changes nothing, and fails if they differ
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const SOURCE = 'TA'
const COPIES = ['STA', 'STDA']
// Whole folders. A file that isn't in TA is removed from the copies.
const FOLDERS = ['lib/security', 'app/account', 'app/api/account', 'scripts']

const check = process.argv.includes('--check')

function list(app, folder) {
  const dir = join(ROOT, app, folder)
  if (!existsSync(dir)) return []
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath ?? entry.path, entry.name).slice(join(ROOT, app).length + 1))
}

const read = (path) => (existsSync(path) ? readFileSync(path, 'utf8').replaceAll('\r\n', '\n') : null)

let differences = 0
for (const folder of FOLDERS) {
  const wanted = list(SOURCE, folder)
  if (wanted.length === 0) throw new Error(`${SOURCE}/${folder} is empty. Nothing was changed.`)

  for (const app of COPIES) {
    for (const file of new Set([...wanted, ...list(app, folder)])) {
      const content = read(join(ROOT, SOURCE, file))
      const target = join(ROOT, app, file)
      if (content === read(target)) continue

      differences++
      console.log(`${check ? 'Different' : 'Updated'}: ${app}/${file.replaceAll('\\', '/')}`)
      if (check) continue
      if (content === null) {
        rmSync(target)
      } else {
        mkdirSync(dirname(target), { recursive: true })
        writeFileSync(target, content)
      }
    }
  }
}

if (check && differences > 0) {
  console.error('Edit these in TA only, then run: node scripts/sync-shared.mjs')
  process.exitCode = 1
} else if (differences === 0) {
  console.log('The shared files are the same in all three apps.')
}

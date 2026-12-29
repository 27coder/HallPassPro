import { beforeEach, expect, test, vi } from 'vitest'

// The student as the database has it. `beforeLock` is what somebody else saves while we wait for the lock.
const { db } = vi.hoisted(() => ({
  db: { active: true, onHold: false, status: 'returned', beforeLock: () => {}, locked: false, saved: vi.fn() },
}))

vi.mock('@/lib/db', () => {
  const tx = {
    $queryRaw: async (sql: TemplateStringsArray) => {
      if (!/ORDER BY "id" FOR NO KEY UPDATE/.test(sql.join('?'))) return
      db.beforeLock()
      db.locked = true
    },
    pass: {
      findUnique: async () => ({
        id: 'pass-1',
        studentId: 's1',
        status: db.status,
        closedAutomatically: false,
        issuedAt: new Date(),
        createdAt: new Date(),
        student: { name: 'Sam', active: db.active, isOnHold: db.onHold, holdUntil: null },
      }),
      updateMany: async () => (db.saved(), { count: 1 }),
    },
    auditLog: { create: vi.fn() },
  }
  return {
    prisma: { $transaction: (work: (db: typeof tx) => unknown) => work(tx) },
    TRANSACTION: {},
    isUniqueViolation: () => false,
    utc: () => '',
  }
})

import { changePass, overridePass } from '@/lib/change-pass'
import { ACTIONS, OPEN_STATUSES, OVERRIDES, type Action } from '@/lib/pass-rules'
import { SESSION_MAX_AGE_SECONDS } from '@/lib/auth'
import { STUDENTS_LOG_IN } from '@/lib/app-config'

const admin = { id: 'a1', role: 'admin' } as Parameters<typeof overridePass>[3]

// Each app has its own word for a student who is out.
const [reopened] = OVERRIDES.returned

beforeEach(() => {
  db.active = true
  db.onHold = false
  db.status = 'returned'
  db.locked = false
  db.beforeLock = () => {}
  db.saved.mockReset()
})

test('opening a pass again looks at the student only after nobody else can change them', async () => {
  expect(await overridePass('pass-1', reopened, 'Mistake', admin)).toBeNull()
  expect(db.locked).toBe(true)
  expect(db.saved).toHaveBeenCalledOnce()
})

test('a student who is being deactivated at the same moment does not get out', async () => {
  db.beforeLock = () => (db.active = false)
  expect(await overridePass('pass-1', reopened, 'Mistake', admin)).toMatchObject({ status: 409 })
  expect(db.saved).not.toHaveBeenCalled()
})

test('a reopened pass is an open one, so the lock is for it', () => {
  expect(OPEN_STATUSES).toContain(reopened)
})

// TA has nothing to approve.
test.runIf('approve' in ACTIONS).each([
  ['put on hold', () => (db.onHold = true), 403],
  ['deactivated', () => (db.active = false), 409],
])('a student who is being %s at the same moment is not approved', async (_name, change, status) => {
  db.status = 'pending'
  db.beforeLock = change
  expect(await changePass('pass-1', 'approve' as Action, admin)).toMatchObject({ status })
  expect(db.locked).toBe(true)
  expect(db.saved).not.toHaveBeenCalled()
})

test('the login cookie lasts a week only where students log in', () => {
  expect(SESSION_MAX_AGE_SECONDS / 3600).toBe(STUDENTS_LOG_IN ? 7 * 24 : 12)
})

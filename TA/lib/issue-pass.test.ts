import { beforeEach, expect, test, vi } from 'vitest'

// A small stand-in for the database. `beforeLock` is what somebody else saves while we wait for the lock.
const { db } = vi.hoisted(() => ({
  db: {
    student: {} as Record<string, unknown>,
    issued: [] as Date[],
    open: null as { id: string } | null,
    steps: [] as string[],
    beforeLock: () => {},
  },
}))

vi.mock('./db', () => {
  const tx = {
    $queryRaw: vi.fn(async (sql: TemplateStringsArray) => {
      const text = sql.join('?')
      if (/"Student".*FOR NO KEY UPDATE/.test(text)) {
        db.beforeLock()
        db.steps.push('lock student')
      } else if (/"User".*FOR NO KEY UPDATE/.test(text)) db.steps.push('lock teacher')
    }),
    student: { findUnique: vi.fn(async () => (db.steps.push('read student'), { ...db.student })) },
    pass: {
      count: vi.fn(async ({ where }) => {
        db.steps.push('count')
        expect(where.teacherId).toBe('t1')
        return db.issued.filter((when) => when >= where.issuedAt.gte).length
      }),
      findFirst: vi.fn(async () => db.open),
      updateMany: vi.fn(),
      create: vi.fn(async () => (db.steps.push('create'), { id: 'new' })),
    },
    auditLog: { create: vi.fn() },
  }
  return {
    prisma: { $transaction: (work: (db: typeof tx) => unknown) => work(tx) },
    TRANSACTION: {},
    isUniqueViolation: (error: unknown) => error === 'unique',
    utc: () => '',
  }
})

import { issuePass, MOST_PASSES } from './issue-pass'

const teacher = { id: 't1', role: 'teacher' } as Parameters<typeof issuePass>[1]
const admin = { id: 't1', role: 'admin' } as typeof teacher
const input = { studentId: 's1', fromRoom: '101', to: 'Library' }
const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000)

beforeEach(() => {
  db.student = { id: 's1', name: 'Sam', active: true, isOnHold: false, holdUntil: null }
  db.issued = []
  db.open = null
  db.steps = []
  db.beforeLock = () => {}
})

test('an ordinary pass: each lock comes before what it protects, and the student first, which prevents deadlocks', async () => {
  expect(await issuePass(input, teacher)).toEqual({ id: 'new' })
  expect(db.steps).toEqual(['lock student', 'read student', 'lock teacher', 'count', 'create'])
})

test.each([
  ['put on hold', () => (db.student.isOnHold = true), 403],
  ['deactivated', () => (db.student.active = false), 404],
])('a student who is being %s at the same moment gets no pass', async (_name, change, status) => {
  db.beforeLock = change
  expect(await issuePass(input, teacher)).toMatchObject({ status })
  expect(db.steps).not.toContain('create')
})

test('nobody gives out more than the most passes in ten minutes, an admin neither', async () => {
  db.issued = Array.from({ length: MOST_PASSES - 1 }, () => minutesAgo(9))
  expect(await issuePass(input, teacher)).toEqual({ id: 'new' })
  db.issued.push(minutesAgo(1))
  db.steps = []
  expect(await issuePass(input, teacher)).toMatchObject({ status: 429 })
  expect(await issuePass(input, admin)).toMatchObject({ status: 429 })
  expect(db.steps).not.toContain('create')
  db.issued = db.issued.map(() => minutesAgo(11))
  expect(await issuePass(input, teacher)).toEqual({ id: 'new' })
})

test('only an admin with a reason gets past a hold', async () => {
  db.student.isOnHold = true
  const bypass = { ...input, bypassHold: true, overrideReason: 'Nurse called' }
  expect(await issuePass(bypass, teacher)).toMatchObject({ status: 403 })
  expect(await issuePass(input, admin)).toMatchObject({ status: 403 })
  expect(await issuePass({ ...bypass, overrideReason: ' ' }, admin)).toMatchObject({ status: 400 })
  expect(await issuePass(bypass, admin)).toEqual({ id: 'new' })
})

test('a student who is already out gets no second pass', async () => {
  db.open = { id: 'old' }
  expect(await issuePass(input, teacher)).toMatchObject({ status: 409 })
})

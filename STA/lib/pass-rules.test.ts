import { PassStatus, Role } from '@prisma/client'
import { expect, test } from 'vitest'
import { ACTIONS, OPEN_STATUSES, OVERRIDES, overdue, refusal, type Action, type ShownStatus } from './pass-rules'

const STATUSES: ShownStatus[] = [...Object.values(PassStatus), 'not confirmed', 'not answered']

// Who may do what, and when. Everything that isn't here must be refused.
const ALLOWED: Record<Action, { roles: Role[]; from: ShownStatus[] }> = {
  approve: { roles: ['teacher', 'admin'], from: ['pending'] },
  deny: { roles: ['teacher', 'admin'], from: ['pending'] },
  return: { roles: ['student', 'teacher', 'admin'], from: ['approved', 'recalled'] },
}

test('every role, action and status', () => {
  expect(Object.keys(ACTIONS)).toEqual(Object.keys(ALLOWED))
  for (const action of Object.keys(ALLOWED) as Action[]) {
    for (const role of Object.values(Role)) {
      for (const status of STATUSES) {
        const { roles, from } = ALLOWED[action]
        let expected = !roles.includes(role) ? 403 : !from.includes(status) ? 409 : undefined
        if (role === 'student' && status === 'recalled') expected = 403
        const got = refusal(action, { id: 's1', role }, { studentId: 's1', status, onHold: false, active: true })
        expect(got?.status, `${role} ${action} ${status}`).toBe(expected)
      }
    }
  }
})

test("a student can't touch another student's pass", () => {
  for (const status of STATUSES) {
    expect(refusal('return', { id: 's2', role: 'student' }, { studentId: 's1', status, onHold: false, active: true })?.status).toBe(403)
  }
})

test('a student on hold: nobody can just approve, but deny and return still work', () => {
  for (const role of ['teacher', 'admin'] as const) {
    const user = { id: 'x', role }
    expect(refusal('approve', user, { studentId: 's1', status: 'pending', onHold: true, active: true })?.status).toBe(403)
    expect(refusal('deny', user, { studentId: 's1', status: 'pending', onHold: true, active: true })).toBeNull()
    expect(refusal('return', user, { studentId: 's1', status: 'approved', onHold: true, active: true })).toBeNull()
  }
})

test('a request from a student who was deactivated: it can only be denied', () => {
  const user = { id: 'x', role: 'teacher' } as const
  const pass = { studentId: 's1', status: 'pending', onHold: false, active: false } as const
  expect(refusal('approve', user, pass)?.status).toBe(409)
  expect(refusal('deny', user, pass)).toBeNull()
})

test('overrides: never to the same status, and an old pass can never be opened again', () => {
  for (const [from, to] of Object.entries(OVERRIDES)) expect(to).not.toContain(from)
  expect(OVERRIDES['not answered']).toEqual([])
  expect(OVERRIDES['not confirmed'].filter((status) => OPEN_STATUSES.includes(status))).toEqual([])
})

test('overdue after 10 minutes', () => {
  const now = Date.parse('2027-01-11T15:00:00Z')
  const out = (minutes: number, status = 'approved') =>
    overdue({ status, startedAt: new Date(now - minutes * 60_000).toISOString(), limitMin: 10 }, now)
  expect(out(9.9)).toBeNull()
  expect(out(10)).toMatchObject({ minutes: 10, limit: 10 })
  expect(out(60, 'returned')).toBeNull()
  expect(overdue({ status: 'approved', startedAt: null, limitMin: 10 }, now)).toBeNull()
})

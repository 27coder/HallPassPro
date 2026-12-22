import { PassStatus, Role } from '@prisma/client'
import { expect, test } from 'vitest'
import { ACTIONS, OPEN_STATUSES, OVERRIDES, overdue, refusal, type Action, type ShownStatus } from './pass-rules'

const STATUSES: ShownStatus[] = [...Object.values(PassStatus), 'not confirmed']

// Who may do what, and when. Everything that isn't here must be refused.
const ALLOWED: Record<Action, { roles: Role[]; from: ShownStatus[] }> = {
  return: { roles: ['teacher', 'admin'], from: ['active', 'recalled'] },
}

test('every role, action and status', () => {
  expect(Object.keys(ACTIONS)).toEqual(Object.keys(ALLOWED))
  for (const action of Object.keys(ALLOWED) as Action[]) {
    for (const role of Object.values(Role)) {
      for (const status of STATUSES) {
        const { roles, from } = ALLOWED[action]
        const expected = !roles.includes(role) ? 403 : !from.includes(status) ? 409 : undefined
        const got = refusal(action, { id: 'someone', role }, { studentId: 's1', status, onHold: false })
        expect(got?.status, `${role} ${action} ${status}`).toBe(expected)
      }
    }
  }
})

test('overrides: never to the same status, and an old pass can never be opened again', () => {
  for (const [from, to] of Object.entries(OVERRIDES)) expect(to).not.toContain(from)
  expect(OVERRIDES['not confirmed'].filter((status) => OPEN_STATUSES.includes(status))).toEqual([])
})

test('overdue counts from the limit of the pass', () => {
  const now = Date.parse('2027-01-11T15:00:00Z')
  const out = (minutes: number, status = 'active') =>
    overdue({ status, startedAt: new Date(now - minutes * 60_000).toISOString(), limitMin: 7 }, now)
  expect(out(6.9)).toBeNull()
  expect(out(7)).toMatchObject({ minutes: 7, limit: 7 })
  expect(out(60, 'returned')).toBeNull()
})

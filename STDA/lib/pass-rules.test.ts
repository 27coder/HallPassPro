import { PassStatus, Role } from '@prisma/client'
import { expect, test } from 'vitest'
import { ACTIONS, OPEN_STATUSES, OVERRIDES, overdue, refusal, type Action, type ShownStatus } from './pass-rules'

const STATUSES: ShownStatus[] = [...Object.values(PassStatus), 'not confirmed', 'not answered']

// Who may do what, and when. Everything that isn't here must be refused.
const ALLOWED: Record<Action, { roles: Role[]; from: ShownStatus[] }> = {
  approve: { roles: ['teacher', 'admin'], from: ['pending'] },
  deny: { roles: ['teacher', 'admin'], from: ['pending'] },
  checkin: { roles: ['destination', 'admin'], from: ['in_transit_out'] },
  sendback: { roles: ['destination', 'admin'], from: ['at_destination', 'recalled'] },
  return: { roles: ['teacher', 'admin'], from: ['in_transit_out', 'at_destination', 'returning', 'recalled'] },
}

const pass = (status: ShownStatus, onHold = false, active = true) => ({
  studentId: 's1',
  destinationId: 'nurse',
  status,
  onHold,
  active,
})

test('every role, action and status', () => {
  expect(Object.keys(ACTIONS)).toEqual(Object.keys(ALLOWED))
  for (const action of Object.keys(ALLOWED) as Action[]) {
    for (const role of Object.values(Role)) {
      for (const status of STATUSES) {
        const { roles, from } = ALLOWED[action]
        const expected = !roles.includes(role) ? 403 : !from.includes(status) ? 409 : undefined
        const got = refusal(action, { id: 's1', role, destinationId: 'nurse' }, pass(status))
        expect(got?.status, `${role} ${action} ${status}`).toBe(expected)
      }
    }
  }
})

test("desk staff can't touch passes for another desk, or for none", () => {
  for (const destinationId of ['library', null]) {
    for (const status of STATUSES) {
      expect(refusal('checkin', { id: 'x', role: 'destination', destinationId }, pass(status))?.status).toBe(403)
      expect(refusal('sendback', { id: 'x', role: 'destination', destinationId }, pass(status))?.status).toBe(403)
    }
  }
})

test('a student on hold: nobody can just approve, but everything else still works', () => {
  for (const role of ['teacher', 'admin'] as const) {
    const user = { id: 'x', role }
    expect(refusal('approve', user, pass('pending', true))?.status).toBe(403)
    expect(refusal('deny', user, pass('pending', true))).toBeNull()
    expect(refusal('return', user, pass('returning', true))).toBeNull()
  }
})

test('a request from a student who was deactivated: it can only be denied', () => {
  const user = { id: 'x', role: 'teacher' } as const
  expect(refusal('approve', user, pass('pending', false, false))?.status).toBe(409)
  expect(refusal('deny', user, pass('pending', false, false))).toBeNull()
})

test('overrides: never to the same status, and an old pass can never be opened again', () => {
  for (const [from, to] of Object.entries(OVERRIDES)) expect(to).not.toContain(from)
  expect(OVERRIDES['not answered']).toEqual([])
  expect(OVERRIDES['not confirmed'].filter((status) => OPEN_STATUSES.includes(status))).toEqual([])
})

test('overdue: each part of the trip has its own limit', () => {
  const now = Date.parse('2027-01-11T15:00:00Z')
  const out = (status: string, minutes: number, limitMin: number) =>
    overdue({ status, startedAt: new Date(now - minutes * 60_000).toISOString(), limitMin, to: 'Nurse' }, now)
  expect(out('in_transit_out', 2.9, 3)).toBeNull()
  expect(out('in_transit_out', 3, 3)).toMatchObject({ minutes: 3, note: 'walking to Nurse' })
  expect(out('at_destination', 14, 15)).toBeNull()
  expect(out('at_destination', 15, 15)).toMatchObject({ note: 'at Nurse' })
  expect(out('returning', 5, 3)).toMatchObject({ note: 'walking back to class' })
  expect(out('returned', 60, 3)).toBeNull()
})

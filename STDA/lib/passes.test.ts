import { expect, test, vi } from 'vitest'

vi.mock('./db', () => ({ prisma: {}, utc: () => '' }))

import { actionChange, isFromEarlierDay, noSpace, overrideChange, passView, shownStatus } from './passes'

// Midnight on 11 January 2027 in New York.
const today = new Date('2027-01-11T05:00:00Z')
const yesterday = new Date('2027-01-11T04:59:59Z')

test.each([
  ['pending', 'not answered'],
  ['in_transit_out', 'not confirmed'],
  ['at_destination', 'not confirmed'],
  ['returning', 'not confirmed'],
  ['recalled', 'not confirmed'],
  ['returned', 'returned'],
  ['denied', 'denied'],
] as const)('a pass that is %s: from yesterday it shows as %s, from today it is unchanged', (status, shown) => {
  expect(shownStatus({ status, createdAt: yesterday, closedAutomatically: false }, today)).toBe(shown)
  expect(shownStatus({ status, createdAt: today, closedAutomatically: false }, today)).toBe(status)
})

test('a pass closed automatically never claims that the student came back', () => {
  expect(shownStatus({ status: 'returned', createdAt: yesterday, closedAutomatically: true }, today)).toBe('not confirmed')
  expect(shownStatus({ status: 'denied', createdAt: yesterday, closedAutomatically: true }, today)).toBe('not answered')
})

const pass = (status: string, more = {}) =>
  ({ status, createdAt: today, approvedAt: today, student: { name: 'Ana' }, destination: { name: 'Nurse' }, teacher: { id: 't1' }, ...more }) as never

test('overrides: opening again starts the timer again, and an old return has no made-up time', () => {
  vi.useFakeTimers({ now: new Date('2027-01-11T15:00:00Z') })
  const now = new Date()
  const admin = { id: 'admin' }
  expect(isFromEarlierDay({ createdAt: yesterday })).toBe(true)
  expect(isFromEarlierDay({ createdAt: today })).toBe(false)
  for (const from of ['returned', 'denied', 'pending']) {
    expect(overrideChange(pass(from), 'in_transit_out', admin)).toMatchObject({ approvedAt: now, returnedAt: null, deniedAt: null })
  }
  expect(overrideChange(pass('recalled'), 'in_transit_out', admin)).not.toHaveProperty('approvedAt')
  expect(overrideChange(pass('in_transit_out'), 'returned', admin)).toEqual({ returnedAt: now, returnedById: 'admin' })
  expect(overrideChange(pass('in_transit_out', { createdAt: yesterday }), 'returned', admin)).toMatchObject({ returnedAt: null })
  vi.useRealTimers()
})

test('the teacher who answers becomes the teacher of the pass, but an admin does not', () => {
  expect(actionChange('approve', pass('pending'), { id: 't2', role: 'teacher' }, '').data.teacherId).toBe('t2')
  expect(actionChange('deny', pass('pending'), { id: 'admin', role: 'admin' }, '').data.teacherId).toBe('t1')
})

test('overrides forget the parts of the trip that come after', () => {
  const back = pass('returning', { arrivedAt: today, departedDestAt: today })
  expect(overrideChange(back, 'at_destination', { id: 'admin' })).toMatchObject({ arrivedAt: today, departedDestAt: null })
  expect(overrideChange(pass('returned'), 'in_transit_out', { id: 'admin' })).toMatchObject({ arrivedAt: null, departedDestAt: null })
})

test('space at a desk', () => {
  const desk = { name: 'Nurse', active: true, isOpen: true, capacity: 2 }
  expect(noSpace(desk, 1)).toBeNull()
  expect(noSpace(desk, 2)).toContain('full')
  expect(noSpace({ ...desk, isOpen: false }, 0)).toContain('closed')
  expect(noSpace({ ...desk, active: false }, 0)).toContain('closed')
})

test('desk staff see no holds and no reasons for an override', () => {
  const held = pass('at_destination', {
    student: { name: 'Ana', isOnHold: true, holdUntil: null },
    destination: { name: 'Nurse', room: 'N1', maxVisitMin: 15 },
    arrivedAt: today,
    overrideReason: 'secret',
  })
  expect(passView(held, { role: 'destination' }, today)).toMatchObject({ student: { onHold: false }, overrideReason: null, limitMin: 15 })
  expect(passView(held, { role: 'teacher' }, today)).toMatchObject({ student: { onHold: true }, overrideReason: 'secret' })
})

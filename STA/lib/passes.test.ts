import { expect, test, vi } from 'vitest'

vi.mock('./db', () => ({ prisma: {}, utc: () => '' }))

import { actionChange, isFromEarlierDay, overrideChange, shownStatus } from './passes'

// Midnight on 11 January 2027 in New York.
const today = new Date('2027-01-11T05:00:00Z')
const yesterday = new Date('2027-01-11T04:59:59Z')

test.each([
  ['pending', 'not answered'],
  ['approved', 'not confirmed'],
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
  ({ status, createdAt: today, approvedAt: today, student: { name: 'Ana' }, teacher: { id: 't1' }, ...more }) as never

test('overrides: opening again starts the timer again, and an old return has no made-up time', () => {
  vi.useFakeTimers({ now: new Date('2027-01-11T15:00:00Z') })
  const now = new Date()
  const admin = { id: 'admin' }
  expect(isFromEarlierDay({ createdAt: yesterday })).toBe(true)
  expect(isFromEarlierDay({ createdAt: today })).toBe(false)
  for (const from of ['returned', 'denied', 'pending']) {
    expect(overrideChange(pass(from), 'approved', admin)).toMatchObject({ approvedAt: now, returnedAt: null, deniedAt: null })
  }
  expect(overrideChange(pass('recalled'), 'approved', admin)).not.toHaveProperty('approvedAt')
  expect(overrideChange(pass('approved'), 'returned', admin)).toEqual({ returnedAt: now, returnedById: 'admin' })
  expect(overrideChange(pass('approved', { createdAt: yesterday }), 'returned', admin)).toMatchObject({ returnedAt: null })
  vi.useRealTimers()
})

test('the teacher who answers becomes the teacher of the pass, but an admin does not', () => {
  expect(actionChange('approve', pass('pending'), { id: 't2', role: 'teacher' }, '').data.teacherId).toBe('t2')
  expect(actionChange('deny', pass('pending'), { id: 'admin', role: 'admin' }, '').data.teacherId).toBe('t1')
})

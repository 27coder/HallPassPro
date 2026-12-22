import { expect, test, vi } from 'vitest'

vi.mock('./db', () => ({ prisma: {}, utc: () => '' }))

import { isFromEarlierDay, overrideChange, shownStatus } from './passes'

// Midnight on 11 January 2027 in New York.
const today = new Date('2027-01-11T05:00:00Z')
const yesterday = new Date('2027-01-11T04:59:59Z')

test.each([
  ['active', 'not confirmed'],
  ['recalled', 'not confirmed'],
  ['returned', 'returned'],
  ['revoked', 'revoked'],
] as const)('a pass that is %s: from yesterday it shows as %s, from today it is unchanged', (status, shown) => {
  expect(shownStatus({ status, issuedAt: yesterday, closedAutomatically: false }, today)).toBe(shown)
  expect(shownStatus({ status, issuedAt: today, closedAutomatically: false }, today)).toBe(status)
})

test('a pass closed automatically never claims that the student came back', () => {
  expect(shownStatus({ status: 'returned', issuedAt: yesterday, closedAutomatically: true }, today)).toBe('not confirmed')
})

test('overrides: opening again starts the timer again, and an old return has no made-up time', () => {
  vi.useFakeTimers({ now: new Date('2027-01-11T15:00:00Z') })
  const pass = (status: string, issuedAt = today) => ({ status, issuedAt }) as never
  const user = { id: 'admin' }
  expect(isFromEarlierDay({ issuedAt: yesterday })).toBe(true)
  expect(isFromEarlierDay({ issuedAt: today })).toBe(false)
  expect(overrideChange(pass('returned'), 'active', user)).toEqual({ issuedAt: new Date(), returnedAt: null, returnedById: null })
  expect(overrideChange(pass('recalled'), 'active', user)).not.toHaveProperty('issuedAt')
  expect(overrideChange(pass('active'), 'returned', user)).toEqual({ returnedAt: new Date(), returnedById: 'admin' })
  expect(overrideChange(pass('active', yesterday), 'returned', user)).toEqual({ returnedAt: null, returnedById: 'admin' })
  vi.useRealTimers()
})

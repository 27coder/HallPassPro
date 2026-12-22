import { expect, test, vi } from 'vitest'

vi.mock('./db', () => ({ prisma: {} }))

import { asOfToday, isFromEarlierDay } from './passes'

// Midnight on 11 January 2027 in New York.
const today = new Date('2027-01-11T05:00:00Z')
const yesterday = new Date('2027-01-11T04:59:59Z')

test.each([
  ['active', 'not confirmed'],
  ['recalled', 'not confirmed'],
  ['returned', 'returned'],
  ['revoked', 'revoked'],
] as const)('a pass that is %s: from yesterday it shows as %s, from today it is unchanged', (status, shown) => {
  expect(asOfToday({ status, issuedAt: yesterday, closedAutomatically: false }, today).status).toBe(shown)
  expect(asOfToday({ status, issuedAt: today, closedAutomatically: false }, today).status).toBe(status)
})

test('a pass closed automatically never claims that the student came back', () => {
  expect(asOfToday({ status: 'returned', issuedAt: yesterday, closedAutomatically: true }, today).status).toBe('not confirmed')
})

test('the day begins at midnight exactly', () => {
  expect(isFromEarlierDay({ issuedAt: yesterday }, today)).toBe(true)
  expect(isFromEarlierDay({ issuedAt: today }, today)).toBe(false)
})

import { expect, test, vi } from 'vitest'

vi.mock('./db', () => ({ prisma: {} }))

import { asOfToday, isFromEarlierDay } from './passes'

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
  expect(asOfToday({ status, createdAt: yesterday, closedAutomatically: false }, today).status).toBe(shown)
  expect(asOfToday({ status, createdAt: today, closedAutomatically: false }, today).status).toBe(status)
})

test('a pass closed automatically never claims that the student came back', () => {
  expect(asOfToday({ status: 'returned', createdAt: yesterday, closedAutomatically: true }, today).status).toBe('not confirmed')
  expect(asOfToday({ status: 'denied', createdAt: yesterday, closedAutomatically: true }, today).status).toBe('not answered')
})

test('the day begins at midnight exactly', () => {
  expect(isFromEarlierDay({ createdAt: yesterday }, today)).toBe(true)
  expect(isFromEarlierDay({ createdAt: today }, today)).toBe(false)
})

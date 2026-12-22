import { expect, test } from 'vitest'
import { addDays, schoolDate, startOfDate, startOfToday } from '@/lib/school-day'

test.each([
  // [now, time zone, start of the school's day]
  ['winter, noon', '2027-01-11T17:00:00Z', 'America/New_York', '2027-01-11T05:00:00Z'],
  ['summer, noon', '2027-07-12T16:00:00Z', 'America/New_York', '2027-07-12T04:00:00Z'],
  ['one second before midnight', '2027-01-12T04:59:59Z', 'America/New_York', '2027-01-11T05:00:00Z'],
  ['midnight exactly', '2027-01-12T05:00:00Z', 'America/New_York', '2027-01-12T05:00:00Z'],
  ['already tomorrow in UTC', '2027-01-12T01:00:00Z', 'America/New_York', '2027-01-11T05:00:00Z'],
  ['clocks go forward, before', '2027-03-14T06:30:00Z', 'America/New_York', '2027-03-14T05:00:00Z'],
  ['clocks go forward, after', '2027-03-14T18:00:00Z', 'America/New_York', '2027-03-14T05:00:00Z'],
  ['clocks go back, before', '2027-11-07T05:30:00Z', 'America/New_York', '2027-11-07T04:00:00Z'],
  ['clocks go back, after', '2027-11-07T18:00:00Z', 'America/New_York', '2027-11-07T04:00:00Z'],
  ['new year', '2027-01-01T04:00:00Z', 'America/New_York', '2026-12-31T05:00:00Z'],
  ['ahead of UTC', '2027-01-11T17:00:00Z', 'Asia/Kuala_Lumpur', '2027-01-11T16:00:00Z'],
  ['half an hour off', '2027-01-11T18:45:00Z', 'Asia/Kolkata', '2027-01-11T18:30:00Z'],
])('%s', (_name, now, zone, expected) => {
  expect(startOfToday(new Date(now), zone).toISOString()).toBe(new Date(expected).toISOString())
})

test('every hour of a year: the day starts at 0:00 and holds that hour', () => {
  const zone = 'America/New_York'
  const show = new Intl.DateTimeFormat('en-GB', { timeZone: zone, dateStyle: 'short', timeStyle: 'medium' })
  for (let hour = 0; hour < 365 * 24; hour++) {
    const now = new Date(Date.UTC(2027, 0, 1, hour, 17))
    const start = startOfToday(now, zone)
    const day = show.format(now).split(', ')[0]
    if (show.format(start) !== `${day}, 00:00:00`) throw new Error(`${now.toISOString()} gave ${start.toISOString()}`)
  }
})

test('without a setting, the school is in Georgia', () => {
  const now = new Date('2027-01-12T01:00:00Z')
  expect(startOfToday(now)).toEqual(startOfToday(now, 'America/New_York'))
})

test('dates at the school', () => {
  expect(schoolDate(new Date('2027-01-12T04:59:59Z'), 'America/New_York')).toBe('2027-01-11')
  expect(schoolDate(new Date('2027-01-12T05:00:00Z'), 'America/New_York')).toBe('2027-01-12')
  expect(startOfDate('2027-03-14', 'America/New_York').toISOString()).toBe('2027-03-14T05:00:00.000Z')
  expect(startOfDate('2027-03-15', 'America/New_York').toISOString()).toBe('2027-03-15T04:00:00.000Z')
  expect(addDays('2027-03-01', -1)).toBe('2027-02-28')
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
})

// "Today" means today at the school. The server's own clock is in UTC.
// A misspelled time zone stops the build with "Invalid time zone specified".
const SCHOOL_TIME_ZONE = process.env.SCHOOL_TIME_ZONE || 'America/New_York'

const DAY = 24 * 60 * 60 * 1000

const makeClock = (timeZone: string) =>
  new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour12: false,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  })

const schoolClock = makeClock(SCHOOL_TIME_ZONE)

/** How far the clock on the wall is ahead of UTC at that moment, in milliseconds. */
function offsetAt(time: number, clock: Intl.DateTimeFormat): number {
  const parts: Record<string, number> = {}
  for (const { type, value } of clock.formatToParts(time)) parts[type] = Number(value)
  // Some versions write midnight as 24.
  const wall = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour % 24, parts.minute, parts.second)
  return wall - Math.floor(time / 1000) * 1000
}

/** The moment the school's current day began. */
export function startOfToday(now = new Date(), timeZone?: string): Date {
  const clock = timeZone ? makeClock(timeZone) : schoolClock
  const offset = offsetAt(now.getTime(), clock)
  const midnightOnTheWall = Math.floor((now.getTime() + offset) / DAY) * DAY
  // The clocks may have changed since midnight, so look the offset up again there.
  return new Date(midnightOnTheWall - offsetAt(midnightOnTheWall - offset, clock))
}

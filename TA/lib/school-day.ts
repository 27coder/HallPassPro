// "Today" means today at the school. The server's own clock is in UTC.
// A misspelled time zone stops the build with "Invalid time zone specified".
export const SCHOOL_TIME_ZONE = process.env.SCHOOL_TIME_ZONE || 'America/New_York'

export const DAY = 24 * 60 * 60 * 1000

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
const clockFor = (timeZone?: string) => (timeZone ? makeClock(timeZone) : schoolClock)

/** How far the clock on the wall is ahead of UTC at that moment, in milliseconds. */
function offsetAt(time: number, clock: Intl.DateTimeFormat): number {
  const parts: Record<string, number> = {}
  for (const { type, value } of clock.formatToParts(time)) parts[type] = Number(value)
  // Some versions write midnight as 24.
  const wall = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour % 24, parts.minute, parts.second)
  return wall - Math.floor(time / 1000) * 1000
}

/** Today's date at the school, such as "2027-01-11". */
export function schoolDate(now = new Date(), timeZone?: string): string {
  return new Date(now.getTime() + offsetAt(now.getTime(), clockFor(timeZone))).toISOString().slice(0, 10)
}

/** The moment that date began at the school. */
export function startOfDate(date: string, timeZone?: string): Date {
  const clock = clockFor(timeZone)
  const midnightOnTheWall = Date.parse(`${date}T00:00:00Z`)
  // The clocks may change on that day, so look the offset up again near midnight.
  const guess = midnightOnTheWall - offsetAt(midnightOnTheWall, clock)
  return new Date(midnightOnTheWall - offsetAt(guess, clock))
}

/** The moment the school's current day began. */
export function startOfToday(now = new Date(), timeZone?: string): Date {
  return startOfDate(schoolDate(now, timeZone), timeZone)
}

/** Another date, some days later or earlier. */
export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10)
}

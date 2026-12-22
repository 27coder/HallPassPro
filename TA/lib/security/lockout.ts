// How long to wait after wrong passwords. Kept as a delay, because anyone can
// type somebody else's email and get it locked.

export const FREE_FAILURES = 5
export const MAX_FAILURES = 30
const LONGEST_WAIT = 60 * 60

/** Seconds to wait after this many failures in a row: none up to 4, then 1, 2, 4, 8... minutes, up to an hour. */
export function lockSeconds(failures: number): number {
  if (failures < FREE_FAILURES) return 0
  return Math.min(LONGEST_WAIT, 60 * 2 ** (failures - FREE_FAILURES))
}

/** lockSeconds(1), lockSeconds(2)... up to MAX_FAILURES. The database query picks from this list. */
export const LOCK_STEPS = Array.from({ length: MAX_FAILURES }, (_, i) => lockSeconds(i + 1))

/** Whether a login has to wait or needs an admin. */
export function isLocked(row: { failures: number; lockedUntil: Date | null }): boolean {
  return row.failures >= MAX_FAILURES || (row.lockedUntil !== null && row.lockedUntil > new Date())
}

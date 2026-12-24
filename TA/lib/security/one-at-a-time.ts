export class TooBusy extends Error {}

/**
 * Runs slow work one after the other. Checking a password keeps the processor busy for a good while,
 * and many at once would make every page slow for everybody.
 */
export function oneAtATime(mostWaiting: number) {
  let last: Promise<unknown> = Promise.resolve()
  let waiting = 0
  return async <T>(work: () => Promise<T>): Promise<T> => {
    if (waiting >= mostWaiting) throw new TooBusy('Too many logins at once')
    waiting++
    const mine = last.then(work)
    last = mine.catch(() => {})
    try {
      return await mine
    } finally {
      waiting--
    }
  }
}

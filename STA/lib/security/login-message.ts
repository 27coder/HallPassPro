// authorize() can only pass a short text to the login page, so it sends one of these.

export const BUSY = 'busy'
export const EXPIRED = 'expired'
export const waitCode = (minutes: number | null) => (minutes === null ? 'locked' : `wait:${minutes}`)

export function loginMessage(code: string | null | undefined): string {
  if (code === BUSY) return 'The service is busy. Please try again.'
  if (code === EXPIRED) return 'This one-time password is too old. Ask an admin for a new one.'
  if (code === 'locked') return 'Too many wrong passwords. Ask an admin to unlock this login.'
  const minutes = Number(code?.match(/^wait:(\d+)$/)?.[1])
  if (minutes) return `Too many wrong passwords. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`
  return 'Invalid email or password.'
}

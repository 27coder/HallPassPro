/** Tidies up text that somebody typed. The screens show it as text, so <, > and ' are fine. */
export function cleanText(input: unknown, maxLength = 300): string {
  if (typeof input !== 'string') return ''
  return input.replace(/\0/g, '').trim().replace(/\s+/g, ' ').slice(0, maxLength)
}

/** For rooms and destinations: only letters, numbers, spaces and - . / */
export function cleanRoom(input: unknown, maxLength = 30): string {
  if (typeof input !== 'string') return ''
  return input
    .trim()
    .replace(/[^a-zA-Z0-9\s\-./]/g, '')
    .replace(/\s+/g, ' ')
    .slice(0, maxLength)
}

/** A hold ends by itself when its end has passed. */
export function isActiveHold(student: { isOnHold: boolean; holdUntil: Date | null }): boolean {
  return student.isOnHold && (!student.holdUntil || student.holdUntil.getTime() > Date.now())
}

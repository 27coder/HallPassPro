// Invisible characters, and those that turn the direction of the text around. They can make one name
// look like another. Not the two joiners (200c, 200d): some languages and many emoji need them.
const INVISIBLE = /(?![\u200c\u200d\s])[\p{Cc}\p{Cf}]/gu

/** Tidies up text that somebody typed. The screens show it as text, so <, > and ' are fine. */
export function cleanText(input: unknown, maxLength = 300): string {
  if (typeof input !== 'string') return ''
  const text = input.replace(INVISIBLE, '').replace(/\s+/g, ' ').trim()
  // Array.from() never cuts an emoji in half. The database refuses half of one.
  return Array.from(text).slice(0, maxLength).join('').trim()
}

/** For rooms and destinations: only letters, numbers, spaces and - . / */
export function cleanRoom(input: unknown, maxLength = 30): string {
  if (typeof input !== 'string') return ''
  return input
    .replace(/[^a-zA-Z0-9\s\-./]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength)
    .trim()
}

/** A hold ends by itself when its end has passed. */
export function isActiveHold(student: { isOnHold: boolean; holdUntil: Date | null }): boolean {
  return student.isOnHold && (!student.holdUntil || student.holdUntil.getTime() > Date.now())
}

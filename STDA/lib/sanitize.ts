export function cleanText(input: unknown, maxLength = 300): string {
  if (typeof input !== 'string') return ''
  return input.trim().replace(/\s+/g, ' ').slice(0, maxLength)
}

export function cleanRoom(input: unknown, maxLength = 30): string {
  if (typeof input !== 'string') return ''
  return input
    .trim()
    .replace(/[^a-zA-Z0-9\s\-./]/g, '')
    .replace(/\s+/g, ' ')
    .slice(0, maxLength)
}

export function isActiveHold(user: { isOnHold: boolean; holdUntil: Date | null }): boolean {
  if (!user.isOnHold) return false
  if (user.holdUntil && new Date(user.holdUntil).getTime() <= Date.now()) {
    return false
  }
  return true
}

/**
 * Clean input trimming & validation.
 * React automatically escapes rendered JSX, so we do NOT HTML-entity-encode strings stored in the database.
 */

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

export function validateText(
  input: unknown,
  fieldName: string,
  minLength = 1,
  maxLength = 300
): { valid: boolean; error?: string } {
  if (typeof input !== 'string') {
    if (minLength === 0) return { valid: true }
    return { valid: false, error: `${fieldName} is required` }
  }
  const trimmed = input.trim()
  if (trimmed.length < minLength) {
    return { valid: false, error: `${fieldName} must be at least ${minLength} character(s)` }
  }
  if (trimmed.length > maxLength) {
    return { valid: false, error: `${fieldName} must not exceed ${maxLength} characters` }
  }
  return { valid: true }
}

export function isActiveHold(user: { isOnHold: boolean; holdUntil: Date | null }): boolean {
  if (!user.isOnHold) return false
  if (user.holdUntil && new Date(user.holdUntil).getTime() <= Date.now()) {
    return false
  }
  return true
}

export function formatDuration(startIso?: string | Date | null, endIso?: string | Date | null): string {
  if (!startIso) return '—'
  const start = new Date(startIso).getTime()
  const end = endIso ? new Date(endIso).getTime() : Date.now()
  const totalSec = Math.max(0, Math.floor((end - start) / 1000))
  const m = Math.floor(totalSec / 60)
  const s = totalSec % 60
  return `${m}:${s.toString().padStart(2, '0')}`
}

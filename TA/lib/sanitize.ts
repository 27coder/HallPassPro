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

export function isActiveHold(student: { isOnHold: boolean; holdUntil: Date | null }): boolean {
  if (!student.isOnHold) return false
  if (student.holdUntil && new Date(student.holdUntil).getTime() <= Date.now()) {
    return false
  }
  return true
}

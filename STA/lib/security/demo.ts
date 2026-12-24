export const DEMO_LOGIN_FIXED = "The demo's own logins can't be changed. Add a new person to try this."

const isDemoEmail = (email: string) => email.endsWith('@example.com')

/** The demo logins are public. One visitor must not lock out the others. */
export function isDemoLogin(email: string): boolean {
  return process.env.DEMO_MODE === 'true' && isDemoEmail(email)
}

/**
 * Their passwords are public too, so they only work while the banner says that this is a demo.
 * Otherwise a site that began as a demo would keep an admin whose password anyone can look up.
 */
export function isForbiddenDemoLogin(email: string): boolean {
  return isDemoEmail(email) && process.env.DEMO_MODE !== 'true' && process.env.NODE_ENV === 'production'
}

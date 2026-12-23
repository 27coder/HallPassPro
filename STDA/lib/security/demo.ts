export const DEMO_LOGIN_FIXED = "The demo's own logins can't be changed. Add a new person to try this."

/** The demo logins are public. One visitor must not lock out the others. */
export function isDemoLogin(email: string): boolean {
  return process.env.DEMO_MODE === 'true' && email.endsWith('@example.com')
}

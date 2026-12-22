import 'next-auth'

// Only what is needed to look the user up. lib/session.ts reads the rest,
// including the role, from the database on every request.
declare module 'next-auth' {
  interface Session {
    user: { id?: string; tokenVersion?: number; loginAt?: number }
  }
}

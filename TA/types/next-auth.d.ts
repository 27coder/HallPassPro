import 'next-auth'
import 'next-auth/jwt'

// Only what is needed to look the user up. lib/session.ts reads the rest,
// including the role, from the database on every request.
type Claims = { id?: string; tokenVersion?: number; loginAt?: number; sid?: string }

declare module 'next-auth' {
  interface Session {
    user: Claims
  }
  interface User {
    tokenVersion: number
  }
}

declare module 'next-auth/jwt' {
  interface JWT extends Claims {
    app?: string
  }
}

import { randomUUID } from 'crypto'
import type { NextAuthOptions } from 'next-auth'
import CredentialsProvider from 'next-auth/providers/credentials'
import { APP, STUDENTS_LOG_IN } from './app-config'
import { clientIp } from './security/client-ip'
import { logIn } from './security/login'
import { BUSY, EXPIRED, waitCode } from './security/login-message'
import { TooBusy } from './security/one-at-a-time'

const HOUR = 60 * 60

/**
 * How long a login lasts. Students get a week: logging in during class is what they complain about, and
 * all they can do is ask, because a teacher approves every pass. Staff see everyone, so they get a day.
 */
export const loginSeconds = (role: string) => (role === 'student' ? 7 * 24 * HOUR : 12 * HOUR)

// The cookie can't know who it is for, so it lasts as long as the longest in this app. lib/session.ts keeps to loginSeconds().
export const SESSION_MAX_AGE_SECONDS = loginSeconds(STUDENTS_LOG_IN ? 'student' : 'teacher')

export const authOptions = {
  providers: [
    CredentialsProvider({
      name: 'credentials',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials, req) {
        // Sent as JSON, these can be anything.
        if (typeof credentials?.email !== 'string' || typeof credentials.password !== 'string') return null
        if (!credentials.email || !credentials.password) return null

        let result
        try {
          result = await logIn(credentials.email, credentials.password, clientIp(req.headers))
        } catch (error) {
          // Never log the error itself: it can contain the email.
          console.error(`Login failed: ${error instanceof TooBusy ? error.message : 'the database did not answer'}`)
          throw new Error(BUSY)
        }
        if (result.status === 'wait') throw new Error(waitCode(result.minutes))
        if (result.status === 'expired') throw new Error(EXPIRED)
        return result.status === 'ok' ? result.user : null
      },
    }),
  ],
  callbacks: {
    // Store only what lib/session.ts needs to look the user up. The app's name is there so a
    // login from one app never works in another, even with the same NEXTAUTH_SECRET.
    async jwt({ token, user }) {
      if (user) return { app: APP, id: user.id, tokenVersion: user.tokenVersion, loginAt: Date.now(), sid: randomUUID() }
      if (token.app !== APP) return {}
      return { app: APP, id: token.id, tokenVersion: token.tokenVersion, loginAt: token.loginAt, sid: token.sid }
    },
    async session({ session, token }) {
      session.user = { id: token.id, tokenVersion: token.tokenVersion, loginAt: token.loginAt, sid: token.sid }
      return session
    },
  },
  // Without these, next-auth shows its own pages.
  pages: { signIn: '/login', signOut: '/login', error: '/login' },
  secret: process.env.NEXTAUTH_SECRET,
  session: { strategy: 'jwt', maxAge: SESSION_MAX_AGE_SECONDS },
} satisfies NextAuthOptions

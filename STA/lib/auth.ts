import type { NextAuthOptions } from 'next-auth'
import CredentialsProvider from 'next-auth/providers/credentials'
import { APP } from './app-config'
import { logIn } from './security/login'
import { BUSY, waitCode } from './security/login-message'

// 12 hours
export const SESSION_MAX_AGE_SECONDS = 12 * 60 * 60

export const authOptions = {
  providers: [
    CredentialsProvider({
      name: 'credentials',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials, req) {
        if (!credentials?.email || !credentials?.password) return null

        // Vercel sets this header itself, so a visitor can't fake it there.
        const ip = String(req.headers?.['x-forwarded-for'] ?? '').split(',')[0].trim() || null
        let result
        try {
          result = await logIn(credentials.email, credentials.password, ip)
        } catch {
          // Never log the error itself: it can contain the email.
          console.error('Login failed: the database did not answer')
          throw new Error(BUSY)
        }
        if (result.status === 'wait') throw new Error(waitCode(result.minutes))
        return result.status === 'ok' ? result.user : null
      },
    }),
  ],
  callbacks: {
    // Store only what lib/session.ts needs to look the user up. The app's name is there so a
    // login from one app never works in another, even with the same NEXTAUTH_SECRET.
    async jwt({ token, user }) {
      if (user) return { app: APP, id: user.id, tokenVersion: user.tokenVersion, loginAt: Date.now() }
      if (token.app !== APP) return {}
      return { app: APP, id: token.id, tokenVersion: token.tokenVersion, loginAt: token.loginAt }
    },
    async session({ session, token }) {
      session.user = { id: token.id, tokenVersion: token.tokenVersion, loginAt: token.loginAt }
      return session
    },
  },
  pages: { signIn: '/login' },
  secret: process.env.NEXTAUTH_SECRET,
  session: { strategy: 'jwt', maxAge: SESSION_MAX_AGE_SECONDS },
} satisfies NextAuthOptions

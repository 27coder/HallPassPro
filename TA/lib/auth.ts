import CredentialsProvider from 'next-auth/providers/credentials'
import { prisma } from './db'
import bcrypt from 'bcryptjs'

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
      async authorize(credentials) {
        try {
          if (!credentials?.email || !credentials?.password) return null

          const email = credentials.email.trim().toLowerCase()
          const user = await prisma.user.findUnique({ where: { email } })
          if (!user) return null

          // TA strictly permits only teacher & admin accounts
          if (user.role !== 'teacher' && user.role !== 'admin') return null

          const isPasswordValid = await bcrypt.compare(credentials.password, user.password)
          if (!isPasswordValid) return null
          if (!user.active) return null

          return { id: user.id, tokenVersion: user.tokenVersion }
        } catch (error) {
          console.error('Auth error:', error)
          return null
        }
      },
    }),
  ],
  callbacks: {
    // Store only what lib/session.ts needs to look the user up.
    async jwt({ token, user }: { token: any; user?: any }) {
      if (user) return { id: user.id, tokenVersion: user.tokenVersion, loginAt: Date.now() }
      return { id: token.id, tokenVersion: token.tokenVersion, loginAt: token.loginAt }
    },
    async session({ session, token }: { session: any; token: any }) {
      session.user = { id: token.id, tokenVersion: token.tokenVersion, loginAt: token.loginAt }
      return session
    },
  },
  pages: { signIn: '/login' },
  secret: process.env.NEXTAUTH_SECRET,
  session: { strategy: 'jwt' as const, maxAge: SESSION_MAX_AGE_SECONDS },
}

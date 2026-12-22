import CredentialsProvider from 'next-auth/providers/credentials'
import { prisma } from './db'
import bcrypt from 'bcryptjs'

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
          const isValid = await bcrypt.compare(credentials.password, user.password)
          if (!isValid) return null
          return {
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
            destinationId: user.destinationId,
          }
        } catch (error) {
          console.error('Auth error:', error)
          return null
        }
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }: { token: any; user: any }) {
      if (user) {
        token.role = user.role
        token.id = user.id
        token.destinationId = user.destinationId ?? null
      }
      return token
    },
    async session({ session, token }: { session: any; token: any }) {
      if (token?.role) session.user.role = token.role
      if (token?.id) session.user.id = token.id
      session.user.destinationId = token?.destinationId ?? null
      return session
    },
  },
  pages: { signIn: '/login' },
  secret: process.env.NEXTAUTH_SECRET,
  session: { strategy: 'jwt' as const },
}

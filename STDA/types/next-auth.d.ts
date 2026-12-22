import 'next-auth'

declare module 'next-auth' {
  interface Session {
    user: {
      id: string
      name: string
      email: string
      role: string
      destinationId?: string | null
    }
  }
  interface User {
    role: string
    destinationId?: string | null
  }
}

'use client'

import { useSession } from 'next-auth/react'
import { useRouter } from 'next/navigation'
import { useEffect } from 'react'

export default function Dashboard() {
  const { data: session, status } = useSession()
  const router = useRouter()

  useEffect(() => {
    if (status === 'loading') return
    if (!session) {
      router.push('/login')
      return
    }
    const map: Record<string, string> = {
      student: '/student',
      teacher: '/teacher',
      destination: '/destination',
      admin: '/admin',
    }
    router.push(map[session.user.role] || '/login')
  }, [session, status, router])

  return (
    <div className="min-h-screen flex items-center justify-center text-gray-500">
      Redirecting to your dashboard...
    </div>
  )
}

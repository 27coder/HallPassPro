'use client'

import { useSession } from 'next-auth/react'
import { useRouter } from 'next/navigation'
import { useEffect } from 'react'

export default function Home() {
  const { data: session, status } = useSession()
  const router = useRouter()

  useEffect(() => {
    if (status === 'loading') return
    router.push(session ? '/dashboard' : '/login')
  }, [session, status, router])

  return (
    <div className="min-h-screen flex items-center justify-center text-gray-500">
      Loading HallPass Pro (STDA)...
    </div>
  )
}

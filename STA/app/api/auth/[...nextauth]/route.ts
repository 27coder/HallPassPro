import NextAuth, { getServerSession } from 'next-auth'
import { NextRequest } from 'next/server'
import { authOptions, SESSION_MAX_AGE_SECONDS } from '@/lib/auth'
import { endSession } from '@/lib/ended-sessions'
import { refuse } from '@/lib/respond'
import { readBody, SMALL_BODY } from '@/lib/security/body'
import { isCrossSite } from '@/lib/security/cross-site'

const handler = NextAuth(authOptions)

export { handler as GET }

type Props = { params: Promise<{ nextauth: string[] }> }

export async function POST(req: NextRequest, props: Props) {
  // next-auth reads a body of any size, and this is open to everyone.
  const body = await readBody(req, SMALL_BODY)
  if (body === null) return refuse('That is too much.', 413)

  // next-auth only makes the browser forget its cookie. A copy of it, taken from an unlocked computer,
  // must stop working too. If that can't be saved, the person has to know that they aren't logged out.
  if ((await props.params).nextauth[0] === 'signout') {
    if (isCrossSite(req.headers)) return refuse('This request came from another website.', 403)
    const sid = (await getServerSession(authOptions))?.user?.sid
    try {
      if (sid) await endSession(sid, SESSION_MAX_AGE_SECONDS)
    } catch {
      console.error('Logout failed: the database did not answer')
      return refuse('The service is busy. Please try again.', 503)
    }
  }
  return handler(new NextRequest(req.url, { method: 'POST', headers: req.headers, body }), props)
}

import { NextRequest, NextResponse } from 'next/server'
import { CSP_HEADER, contentSecurityPolicy } from './lib/security/headers'

// Only adds the Content Security Policy. It never decides who may see a page:
// lib/session.ts does that.
export function proxy(req: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64')
  const policy = contentSecurityPolicy(nonce, process.env.NODE_ENV === 'development')

  // Next.js reads the nonce from the request and puts it on its own scripts.
  const headers = new Headers(req.headers)
  headers.set(CSP_HEADER, policy)
  const res = NextResponse.next({ request: { headers } })
  res.headers.set(CSP_HEADER, policy)
  return res
}

export const config = {
  matcher: '/((?!api/|_next/static|_next/image|favicon.ico).*)',
}

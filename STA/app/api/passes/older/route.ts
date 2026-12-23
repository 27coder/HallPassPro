import { NextRequest, NextResponse } from 'next/server'
import { isShownStatus, olderPasses } from '@/lib/pass-list'
import { refuse } from '@/lib/respond'
import { cleanText } from '@/lib/sanitize'
import { isId } from '@/lib/security/input'
import { requireUser } from '@/lib/session'

export async function GET(req: NextRequest) {
  const { user, error } = await requireUser()
  if (error) return error

  const params = req.nextUrl.searchParams
  const after = params.get('after')
  const status = params.get('status')
  if (after && !isId(after)) return refuse('Invalid pass ID')
  if (status && !isShownStatus(status)) return refuse('Unknown status')

  const q = cleanText(params.get('q'), 80)
  return NextResponse.json(await olderPasses(user, { after, q, status: status && isShownStatus(status) ? status : null }))
}

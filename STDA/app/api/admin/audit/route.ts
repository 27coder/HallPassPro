import { NextRequest, NextResponse } from 'next/server'
import { auditPage } from '@/lib/audit'
import { readRange } from '@/lib/date-range'
import { refuse } from '@/lib/respond'
import { cleanText } from '@/lib/sanitize'
import { isId } from '@/lib/security/input'
import { requireRole } from '@/lib/session'

/** The audit log of the chosen days, one page at a time. Nobody can change it here. */
export async function GET(req: NextRequest) {
  const { error } = await requireRole('admin')
  if (error) return error

  const params = req.nextUrl.searchParams
  const { from, to, problem } = readRange(params)
  if (problem !== undefined) return refuse(problem)
  const after = params.get('after')
  if (after && !isId(after)) return refuse('Invalid ID')
  return NextResponse.json(await auditPage(from, to, cleanText(params.get('q'), 80), after))
}

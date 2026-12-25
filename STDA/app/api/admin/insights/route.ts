import { NextRequest, NextResponse } from 'next/server'
import { readRange } from '@/lib/date-range'
import { insights } from '@/lib/insights'
import { refuse } from '@/lib/respond'
import { requireRole } from '@/lib/session'

export async function GET(req: NextRequest) {
  const { error } = await requireRole('admin')
  if (error) return error
  const { from, to, problem } = readRange(req.nextUrl.searchParams)
  return problem === undefined ? NextResponse.json(await insights(from, to)) : refuse(problem)
}

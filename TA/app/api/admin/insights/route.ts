import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { insights } from '@/lib/insights'
import { refuse } from '@/lib/respond'
import { addDays, DAY, schoolDate } from '@/lib/school-day'
import { requireRole } from '@/lib/session'

const LONGEST_RANGE = 366

/** ?days=7 means today and the 6 days before it. Or ?from= and ?to=, as dates at the school. */
export async function GET(req: NextRequest) {
  const { error } = await requireRole('admin')
  if (error) return error

  const params = req.nextUrl.searchParams
  const today = schoolDate()
  const days = Number(params.get('days') ?? 7)
  if (!Number.isInteger(days) || days < 1 || days > LONGEST_RANGE) return refuse('Unknown number of days')
  const to = params.get('to') ?? today
  const from = params.get('from') ?? addDays(today, 1 - days)

  const isDate = (value: string) => z.iso.date().safeParse(value).success && value >= '2000-01-01' && value < '2100-01-01'
  if (!isDate(from) || !isDate(to)) return refuse('That date is not valid.')
  const length = (Date.parse(to) - Date.parse(from)) / DAY + 1
  if (length < 1) return refuse('The first date must be before the last date.')
  if (length > LONGEST_RANGE) return refuse('Please choose a year or less.')

  return NextResponse.json(await insights(from, to))
}

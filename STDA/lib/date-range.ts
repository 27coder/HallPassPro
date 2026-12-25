import { z } from 'zod'
import { addDays, DAY, schoolDate } from './school-day'

const LONGEST_RANGE = 366

const isDate = (value: string) => z.iso.date().safeParse(value).success && value >= '2000-01-01' && value < '2100-01-01'

/** ?days=7 means today and the 6 days before it. Or ?from= and ?to=, as dates at the school. Both are included. */
export function readRange(
  params: URLSearchParams,
): { from: string; to: string; problem?: undefined } | { from?: undefined; to?: undefined; problem: string } {
  const today = schoolDate()
  const days = Number(params.get('days') ?? 7)
  if (!Number.isInteger(days) || days < 1 || days > LONGEST_RANGE) return { problem: 'Unknown number of days' }
  const to = params.get('to') ?? today
  const from = params.get('from') ?? addDays(today, 1 - days)

  if (!isDate(from) || !isDate(to)) return { problem: 'That date is not valid.' }
  const length = (Date.parse(to) - Date.parse(from)) / DAY + 1
  if (length < 1) return { problem: 'The first date must be before the last date.' }
  if (length > LONGEST_RANGE) return { problem: 'Please choose a year or less.' }
  return { from, to }
}

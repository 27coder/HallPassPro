import { z } from 'zod'
import { text } from '@/lib/security/input'

const between = (label: string, min: number, max: number) => {
  const message = `${label} must be a whole number from ${min} to ${max}.`
  return z.int(message).min(min, message).max(max, message)
}

export const Details = z.object({
  name: text('Name'),
  room: text('Room'),
  capacity: between('Capacity', 1, 100),
  maxVisitMin: between('The longest visit', 1, 240),
})

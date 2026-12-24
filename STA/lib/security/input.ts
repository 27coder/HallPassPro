import { NextResponse } from 'next/server'
import { z } from 'zod'
import { readBody, SMALL_BODY } from './body'

const ID = /^[A-Za-z0-9_-]{4,64}$/

/** For ids in the address, such as /api/passes/[id]. */
export function isId(value: string): boolean {
  return ID.test(value)
}

export const id = (message: string) => z.string({ error: message }).regex(ID, message)

/** Any text the database can store. The routes still trim it and check its length. */
export const text = (label: string) =>
  z
    .string({ error: `${label} is required` })
    .max(1000, `${label} is too long`)
    .refine((s) => !s.includes('\0') && !/[\ud800-\udfff]/u.test(s), `${label} has characters that can't be saved`)

/** An email in the one way it is stored, or null when it isn't one. */
export function cleanEmail(value: string): string | null {
  const email = value.trim().toLowerCase()
  return email.length <= 254 && /^[a-z0-9._%+'-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(email) ? email : null
}

/** A date and time with a time zone, still to come. Empty means none. */
export const futureDate = (label: string) =>
  z
    .union([z.literal('').transform(() => null), z.iso.datetime({ offset: true }).transform((s) => new Date(s))], {
      error: `${label} is not a valid date`,
    })
    .refine((date) => !date || date.getTime() > Date.now(), `${label} must be in the future`)
    .nullish()

type Result<T> = { data: T; error?: undefined } | { data?: undefined; error: NextResponse }

const refuse = (message: string, status: number) => ({ error: NextResponse.json({ error: message }, { status }) })

/** Reads and checks the JSON body. Bad input is always a clear 4xx, never a crash. */
export async function readJson<T>(req: Request, schema: z.ZodType<T>, most = SMALL_BODY): Promise<Result<T>> {
  let value: unknown
  try {
    const raw = await readBody(req, most)
    if (raw === null) return refuse('That is too much at once.', 413)
    if (raw) {
      const type = req.headers.get('content-type')?.split(';')[0].trim().toLowerCase()
      if (type !== 'application/json') return refuse('Send this request as JSON.', 415)
      value = JSON.parse(raw)
    }
  } catch {
    return refuse('Invalid JSON', 400)
  }

  const result = schema.safeParse(value)
  if (result.success) return { data: result.data }
  const issue = result.error.issues[0]
  return refuse(issue.path.length ? issue.message : 'Some details are missing.', 400)
}

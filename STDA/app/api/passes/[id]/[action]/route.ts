import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { changePass } from '@/lib/change-pass'
import { ACTIONS, type Action } from '@/lib/pass-rules'
import { refuse } from '@/lib/respond'
import { isId, readJson, text } from '@/lib/security/input'
import { requireWrite } from '@/lib/session'

type Props = { params: Promise<{ id: string; action: string }> }

// Only a desk sends a note, so the whole body is optional.
const Body = z.object({ note: text('Note').nullish() }).optional()

const isAction = (value: string): value is Action => Object.keys(ACTIONS).includes(value)

/** Everyday changes, such as /api/passes/<id>/return. lib/pass-rules.ts lists them. */
export async function PUT(req: NextRequest, props: Props) {
  const { id, action } = await props.params
  if (!isAction(action)) return refuse('Not found', 404)

  const { user, error } = await requireWrite(req, ...ACTIONS[action].roles)
  if (error) return error
  if (!isId(id)) return refuse('Invalid pass ID')
  const { data: body, error: badBody } = await readJson(req, Body)
  if (badBody) return badBody

  const refused = await changePass(id, action, user, body?.note)
  return refused ? refuse(refused.message, refused.status) : NextResponse.json({ ok: true })
}

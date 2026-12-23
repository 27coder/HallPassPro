import { NextResponse } from 'next/server'

/** Every refusal looks like this. The screens show the message as it is. */
export const refuse = (message: string, status = 400) => NextResponse.json({ error: message }, { status })

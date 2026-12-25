/** Far more than any form here sends. */
export const SMALL_BODY = 64_000
/** A list of 2,000 students. */
export const IMPORT_BODY = 3_000_000

/**
 * The body of a request as text, or null when it is bigger than `most` bytes. Without a limit, a few
 * huge requests could fill the memory of the server, also from people who aren't logged in.
 */
export async function readBody(req: Request, most: number): Promise<string | null> {
  if (Number(req.headers.get('content-length')) > most) return null
  if (!req.body) return ''

  const reader = req.body.getReader()
  const parts: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) return new TextDecoder().decode(Buffer.concat(parts))
    size += value.byteLength
    // The header can be missing or wrong, so count too.
    if (size > most) {
      await reader.cancel()
      return null
    }
    parts.push(value)
  }
}

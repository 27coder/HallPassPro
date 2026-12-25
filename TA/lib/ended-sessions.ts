import 'server-only'
import { prisma } from './db'

// Logins that ended with the Logout button. Only until they would have ended anyway.

export async function endSession(id: string, maxAgeSeconds: number): Promise<void> {
  await prisma.endedSession.deleteMany({ where: { forgetAt: { lt: new Date() } } })
  const forgetAt = new Date(Date.now() + maxAgeSeconds * 1000)
  await prisma.endedSession.createMany({ data: [{ id, forgetAt }], skipDuplicates: true })
}

export async function hasEnded(id: string): Promise<boolean> {
  return (await prisma.endedSession.findUnique({ where: { id }, select: { id: true } })) !== null
}

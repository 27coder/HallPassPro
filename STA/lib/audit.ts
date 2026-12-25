import 'server-only'
import { containing, prisma } from './db'
import { addDays, startOfDate } from './school-day'

const PAGE = 25

/** `from` and `to` are dates at the school. `after` is the last id of the page before. */
export async function auditPage(from: string, to: string, q: string, after: string | null) {
  const contains = containing(q)
  const entries = await prisma.auditLog.findMany({
    where: {
      createdAt: { gte: startOfDate(from), lt: startOfDate(addDays(to, 1)) },
      ...(q && { OR: [{ details: contains }, { actor: { name: contains } }, { actor: { email: contains } }] }),
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    // The email too: a name can be changed, and two people can have the same one.
    select: { id: true, action: true, details: true, createdAt: true, actor: { select: { name: true, email: true } } },
    take: PAGE + 1,
    ...(after && { cursor: { id: after }, skip: 1 }),
  })
  const page = entries.slice(0, PAGE)
  return { entries: page, next: entries.length > PAGE ? page[PAGE - 1].id : null }
}

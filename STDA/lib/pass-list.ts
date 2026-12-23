import 'server-only'
import type { Prisma } from '@prisma/client'
import { prisma } from './db'
import { STATUS_BADGES, type ShownStatus } from './pass-rules'
import {
  beforeToday,
  fromToday,
  NEWEST_FIRST,
  olderWithStatus,
  PASS_FIELDS,
  passView,
  searchPasses,
  visibleTo,
} from './passes'
import type { CurrentUser } from './session'

const PAGE = 25

/** Today's passes. Every open pass is one of them, because older ones no longer count as open. */
export async function todaysPasses(user: CurrentUser) {
  const passes = await prisma.pass.findMany({
    where: { AND: [visibleTo(user), fromToday()] },
    orderBy: NEWEST_FIRST,
    select: PASS_FIELDS,
  })
  return passes.map((pass) => passView(pass, user))
}

export const isShownStatus = (value: string): value is ShownStatus => Object.keys(STATUS_BADGES).includes(value)

/** One page of passes from before today. `after` is the last id of the page before. */
export async function olderPasses(
  user: CurrentUser,
  { after, q, status }: { after: string | null; q: string; status: ShownStatus | null },
) {
  const where: Prisma.PassWhereInput[] = [visibleTo(user), beforeToday()]
  if (q) where.push(searchPasses(q))
  if (status) where.push(olderWithStatus(status))

  const passes = await prisma.pass.findMany({
    where: { AND: where },
    orderBy: NEWEST_FIRST,
    select: PASS_FIELDS,
    take: PAGE + 1,
    ...(after && { cursor: { id: after }, skip: 1 }),
  })
  const page = passes.slice(0, PAGE)
  return {
    passes: page.map((pass) => passView(pass, user)),
    next: passes.length > PAGE ? page[PAGE - 1].id : null,
  }
}

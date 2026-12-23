import { Prisma, PrismaClient } from '@prisma/client'

// More than the connection pool can hold.
const MAX_RETRIES = 50

const isKnownError = (error: unknown, code: string) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === code

// The database drops idle connections, for example when it restarts. Prisma only
// notices when it next uses one, and that query then fails. So try reads again,
// until every dropped connection is gone. Never do this for writes: one may have
// been saved just before the connection dropped. Each request starts with a read
// (lib/session.ts), which clears them before any write.
const createClient = () =>
  // Full error messages repeat the values in the query, and those end up in the logs.
  new PrismaClient({ errorFormat: 'minimal' }).$extends({
    query: {
      async $allOperations({ operation, args, query }) {
        const isRead =
          operation === '$queryRaw'
            ? /^\s*(SELECT|WITH)\b/.test((args as Prisma.Sql).sql)
            : /^(find|count|aggregate|groupBy)/.test(operation)
        for (let retries = 0; ; retries++) {
          try {
            return await query(args)
          } catch (error) {
            if (!isRead || retries >= MAX_RETRIES || !isKnownError(error, 'P1017')) throw error
          }
        }
      },
    },
  })

const globalForPrisma = globalThis as unknown as {
  prisma: ReturnType<typeof createClient> | undefined
}

export const prisma = globalForPrisma.prisma ?? createClient()

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma

/** True when a write broke a unique rule, such as one open pass per student. */
export function isUniqueViolation(error: unknown): boolean {
  return isKnownError(error, 'P2002')
}

/** What the functions in here take: the client itself, or a transaction. */
export type Db = Omit<typeof prisma, '$transaction' | '$extends' | '$connect' | '$disconnect' | '$on' | '$use'>

/** A database far away is slow, so allow more than the usual 5 seconds. */
export const TRANSACTION = { maxWait: 10_000, timeout: 20_000 }

/** For raw queries: the database keeps UTC times without a time zone. */
export const utc = (date: Date) => Prisma.sql`CAST(${date.toISOString().slice(0, -1)} AS timestamp)`

/** For searches: text that contains `q`, in capitals or not. % and _ are ordinary letters here. */
export const containing = (q: string) => ({
  contains: q.replace(/[\\%_]/g, '\\$&'),
  mode: 'insensitive' as const,
})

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
      $allModels: {
        async $allOperations({ operation, args, query }) {
          const isRead = /^(find|count|aggregate|groupBy)/.test(operation)
          for (let retries = 0; ; retries++) {
            try {
              return await query(args)
            } catch (error) {
              if (!isRead || retries >= MAX_RETRIES || !isKnownError(error, 'P1017')) throw error
            }
          }
        },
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

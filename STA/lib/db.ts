import { Prisma, PrismaClient } from '@prisma/client'

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

// Full error messages repeat the values in the query, and those end up in the logs.
export const prisma = globalForPrisma.prisma ?? new PrismaClient({ errorFormat: 'minimal' })

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma

/** True when a write broke a unique rule, such as one open pass per student. */
export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
}

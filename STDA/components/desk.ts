import type { listDestinations } from '@/lib/destinations'

/** A destination as the server sends it. */
export type Desk = Awaited<ReturnType<typeof listDestinations>>[number]

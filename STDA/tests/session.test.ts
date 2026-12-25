import { beforeEach, expect, test, vi } from 'vitest'

const { getServerSession, findUnique, findEnded } = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  findUnique: vi.fn(),
  findEnded: vi.fn(),
}))
vi.mock('next-auth', () => ({ getServerSession }))
vi.mock('@/lib/db', () => ({ prisma: { user: { findUnique }, endedSession: { findUnique: findEnded } } }))
vi.mock('next/navigation', () => ({
  redirect: (path: string) => {
    throw new Error(`redirect ${path}`)
  },
}))

import { z } from 'zod'
import { requirePageRole, requirePasswordWrite, requireRole, requireUser, requireWrite, requireWriteWithBody } from '@/lib/session'

const HOUR = 60 * 60 * 1000
const teacher = { id: 'u1', name: 'T', role: 'teacher', active: true, tokenVersion: 2, mustChangePassword: false }
const logIn = (claims = {}) =>
  getServerSession.mockResolvedValue({ user: { id: 'u1', sid: 's1', tokenVersion: 2, loginAt: Date.now(), ...claims } })
const request = (headers = {}) => new Request('https://app.example/api', { method: 'POST', headers })

beforeEach(() => {
  logIn()
  findUnique.mockReset().mockResolvedValue(teacher)
  findEnded.mockReset().mockResolvedValue(null)
})

test('a logged-in user is let in', async () => {
  expect((await requireUser()).user).toEqual(teacher)
  logIn({ loginAt: Date.now() - 11 * HOUR })
  expect((await requireUser()).user).toEqual(teacher)
})

test('nobody, an old session, and one from before the update are refused', async () => {
  getServerSession.mockResolvedValue(null)
  expect((await requireUser()).error?.status).toBe(401)
  logIn({ loginAt: undefined })
  expect((await requireUser()).error?.status).toBe(401)
  expect(findUnique).not.toHaveBeenCalled()
  logIn({ loginAt: Date.now() - 12 * HOUR - 1000 })
  expect((await requireUser()).error?.status).toBe(401)
})

test.each([
  ['student', 7 * 24],
  ['teacher', 12],
  ['admin', 12],
  ['staff', 12],
])('the login of a %s lasts %i hours', async (role, hours) => {
  findUnique.mockResolvedValue({ ...teacher, role })
  logIn({ loginAt: Date.now() - (hours - 1) * HOUR })
  expect((await requireUser()).error).toBeUndefined()
  logIn({ loginAt: Date.now() - hours * HOUR - 1000 })
  expect((await requireUser()).error?.status).toBe(401)
})

test.each([
  ['deleted', null],
  ['deactivated', { ...teacher, active: false }],
  ['logged out everywhere', { ...teacher, tokenVersion: 3 }],
])('a user who was %s is refused', async (_name, user) => {
  findUnique.mockResolvedValue(user)
  expect((await requireUser()).error?.status).toBe(401)
})

test('a copy of the cookie stops working after Logout', async () => {
  findEnded.mockImplementation(async ({ where }) => (where.id === 's1' ? { id: 's1' } : null))
  expect((await requireUser()).error?.status).toBe(401)
  logIn({ sid: 's2' })
  expect((await requireUser()).user).toEqual(teacher)
  logIn({ sid: undefined })
  expect((await requireUser()).error?.status).toBe(401)
})

test('half a request can not wait until after its sender was deactivated', async () => {
  const Body = z.object({ name: z.string() })
  let finish = () => {}
  const body = new ReadableStream({
    start(stream) {
      stream.enqueue(new TextEncoder().encode('{"name":'))
      finish = () => {
        stream.enqueue(new TextEncoder().encode('"x"}'))
        stream.close()
      }
    },
  })
  const slow = () =>
    new Request('https://app.example/api', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body,
      duplex: 'half',
    } as RequestInit)
  const answer = requireWriteWithBody(slow(), Body, ['teacher'])
  await new Promise((resolve) => setTimeout(resolve, 20))
  findUnique.mockResolvedValue({ ...teacher, active: false })
  finish()
  expect((await answer).error?.status).toBe(401)
})

test('a database problem is a 503, not a logout', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  findUnique.mockRejectedValue(new Error('secret details'))
  expect((await requireUser()).error?.status).toBe(503)
  expect(JSON.stringify(log.mock.calls)).not.toContain('secret details')
  log.mockRestore()
})

test('the role comes from the database, never from the session', async () => {
  logIn({ role: 'admin' })
  expect((await requireRole('admin')).error?.status).toBe(403)
  expect((await requireRole('teacher', 'admin')).user).toEqual(teacher)
  await expect(requirePageRole('admin')).rejects.toThrow('redirect /teacher')
})

test('a user who must change their password can do nothing else', async () => {
  findUnique.mockResolvedValue({ ...teacher, mustChangePassword: true })
  expect((await requireUser()).error?.status).toBe(403)
  expect((await requireWrite(request(), 'teacher')).error?.status).toBe(403)
  await expect(requirePageRole('teacher')).rejects.toThrow('redirect /account/password')
  expect((await requirePasswordWrite(request())).user?.id).toBe('u1')
})

test('changes sent by another website are refused', async () => {
  const crossSite = request({ 'sec-fetch-site': 'cross-site' })
  expect((await requireWrite(crossSite, 'teacher')).error?.status).toBe(403)
  expect((await requirePasswordWrite(crossSite)).error?.status).toBe(403)
  expect((await requireWrite(request({ 'sec-fetch-site': 'same-origin' }), 'teacher')).user).toEqual(teacher)
})

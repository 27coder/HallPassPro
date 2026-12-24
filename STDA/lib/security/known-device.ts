import 'server-only'
import { createHmac, randomBytes, timingSafeEqual } from 'crypto'
import { cookies } from 'next/headers'
import { APP } from '../app-config'

// Anyone can type somebody else's email and a wrong password, so anyone could keep a teacher locked
// out. After a right password, the browser therefore gets a cookie that says "this person has
// logged in here before". Wrong passwords from such a browser are counted on their own, and
// strangers' tries don't count against it. It never replaces the password.

const DAYS = 180
const isSecure = () => process.env.NEXTAUTH_URL?.startsWith('https://') ?? false
const prefix = () => `${isSecure() ? '__Secure-' : ''}hallpass-${APP.toLowerCase()}-device-`
// Several people can use one computer, so each has their own cookie. The name doesn't say who it is.
const MOST_PEOPLE = 8

type Person = { id: string; tokenVersion: number }

const hmac = (...parts: string[]) =>
  createHmac('sha256', process.env.NEXTAUTH_SECRET ?? '').update(JSON.stringify([APP, ...parts])).digest('base64url')

// tokenVersion is part of it, so a new password or a reset makes every old cookie worthless.
const sign = (device: string, { id, tokenVersion }: Person) =>
  hmac('known-device', device, id, String(tokenVersion))
const cookieName = ({ id }: Person) => prefix() + hmac('known-device-name', id).slice(0, 12)

/** For the cookie: a random name for this browser, and a signature that only we can make. */
export function makeDeviceValue(person: Person): string {
  const device = randomBytes(16).toString('base64url')
  return `${device}.${sign(device, person)}`
}

/** The name of the browser if this person has logged in there before. Otherwise null. */
export function readDeviceValue(value: string | undefined, person: Person): string | null {
  const [device, signature] = value?.split('.') ?? []
  if (!device || !signature) return null
  const given = Buffer.from(signature)
  const right = Buffer.from(sign(device, person))
  return given.length === right.length && timingSafeEqual(given, right) ? device : null
}

const options = () => ({
  httpOnly: true,
  secure: isSecure(),
  sameSite: 'lax' as const,
  path: '/api/auth',
  maxAge: DAYS * 24 * 60 * 60,
})

export async function knownDevice(person: Person): Promise<string | null> {
  return readDeviceValue((await cookies()).get(cookieName(person))?.value, person)
}

export async function rememberDevice(person: Person): Promise<void> {
  const jar = await cookies()
  const others = jar.getAll().filter(({ name }) => name.startsWith(prefix()) && name !== cookieName(person))
  // Browsers send the oldest first. Too many cookies would make every request too big.
  for (const { name } of others.slice(0, Math.max(0, others.length - MOST_PEOPLE + 1))) {
    jar.set(name, '', { ...options(), maxAge: 0 })
  }
  jar.set(cookieName(person), makeDeviceValue(person), options())
}

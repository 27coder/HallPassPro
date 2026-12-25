import { randomInt } from 'crypto'
import bcrypt from 'bcryptjs'
import { isCommonPassword } from './common-passwords'
import { oneAtATime } from './one-at-a-time'
import { oneTimeDays } from './one-time'

const BCRYPT_COST = 12
const STAFF_MIN_LENGTH = 15
// The school still has to agree to this one.
const STUDENT_MIN_LENGTH = 8
// bcrypt ignores everything after this many bytes.
const MAX_BYTES = 72

// A hash of nothing in particular, at BCRYPT_COST. Checking a password against it
// takes as long as a real check, so timing doesn't show which emails exist.
const FAKE_HASH = '$2a$12$m/.iNpxSGfCmCHtrVgdAJuZyJI4ie7Ix5dLfG89weH3so235x/Os.'

const WEAK_WORDS = [
  'password', 'passw0rd', 'p@ssword', 'p@ssw0rd', 'passphrase', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm', 'qwerty', 'asdf',
  'zxcv', '1q2w3e4r5t', '1q2w3e4r', '1qaz2wsx', 'letmein', 'welcome', 'iloveyou', 'changeme', 'trustno1', 'whatever',
  'sunshine', 'princess', 'football', 'baseball', 'basketball', 'superman', 'batman', 'pokemon', 'minecraft', 'fortnite',
  'dragon', 'monkey', 'shadow', 'master', 'secret', 'computer', 'internet', 'default', 'test', 'demo', 'login', 'admin',
  'administrator', 'principal', 'teacher', 'student', 'school', 'library', 'nurse', 'hallpass', 'hall', 'pass', 'pro',
  'spring', 'summer', 'autumn', 'winter', 'january', 'february', 'october', 'november', 'december',
]

export function minPasswordLength(role: string): number {
  return role === 'student' ? STUDENT_MIN_LENGTH : STAFF_MIN_LENGTH
}

export function isTooLongForBcrypt(password: string): boolean {
  return new TextEncoder().encode(password).length > MAX_BYTES
}

/** What is left after the easy-to-guess parts: common words, the person's own name, "aaa", "123". */
function hardToGuessPart(password: string, ownWords: string[]): string {
  let rest = password.toLowerCase()
  const words = [...WEAK_WORDS, ...ownWords].sort((a, b) => b.length - a.length)
  for (const word of words) rest = rest.split(word).join(' ')

  let kept = ''
  for (let i = 0; i < rest.length; ) {
    // Skip runs of 3 or more that repeat or count up or down.
    const step = rest.charCodeAt(i + 1) - rest.charCodeAt(i)
    let end = i + 1
    while (Math.abs(step) <= 1 && rest.charCodeAt(end) - rest.charCodeAt(end - 1) === step) end++
    if (end - i < 3) {
      kept += rest[i]
      i++
    } else {
      i = end
    }
  }
  return kept.replace(/\s/g, '')
}

/** Why this password can't be used, or null when it is fine. */
export function passwordProblem(password: string, user: { role: string; name: string; email: string }): string | null {
  const min = minPasswordLength(user.role)
  if ([...password].length < min) return `Use at least ${min} characters. A few random words work well.`
  if (isTooLongForBcrypt(password)) return 'That password is too long. Use 72 characters or fewer.'

  const ownWords = `${user.name} ${user.email.split('@')[0]}`
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length >= 3)
  if (isCommonPassword(password) || new Set(hardToGuessPart(password, ownWords)).size < 5) {
    return 'That password is too easy to guess. Try a few random words.'
  }
  return null
}

// One copy of the app answers 80 requests at once (apphosting.yaml), so these leave some for the rest.
// Whoever is known has a line of their own. A flood of guesses by strangers can't fill it.
const strangers = oneAtATime(50)
const known = oneAtATime(20)

/** Only for someone who has already shown the right password. */
export function hashPassword(password: string): Promise<string> {
  return known(() => bcrypt.hash(password, BCRYPT_COST))
}

/** Pass null when there is no such user. It still takes the same time. */
export async function checkPassword(password: string, hash: string | null, isKnown = false): Promise<boolean> {
  return (isKnown ? known : strangers)(async () => {
    const matches = await bcrypt.compare(password, hash ?? FAKE_HASH)
    if (hash && needsNewHash(hash)) await bcrypt.compare(password, FAKE_HASH)
    return matches && hash !== null
  })
}

export function needsNewHash(hash: string): boolean {
  return bcrypt.getRounds(hash) < BCRYPT_COST
}

// No letters or digits that look alike.
const EASY_TO_READ = 'abcdefghjkmnpqrstuvwxyz23456789'
const ONE_TIME_COST = 6

/** When a one-time password that is made now stops working. */
export const oneTimeUntil = (role: string) => new Date(Date.now() + oneTimeDays(role) * 24 * 60 * 60 * 1000)

/**
 * A random password to hand to someone, such as "k7mw-3hqd-xn4t". They must change it at their
 * first login. It is far too random to guess, so it can have a quick hash. A slow one for
 * every student in an import would take minutes. The first login saves a slow one.
 */
export async function oneTimePassword(): Promise<{ password: string; hash: string }> {
  const letters = Array.from({ length: 12 }, () => EASY_TO_READ[randomInt(EASY_TO_READ.length)]).join('')
  const password = letters.match(/.{4}/g)!.join('-')
  return { password, hash: await bcrypt.hash(password, ONE_TIME_COST) }
}

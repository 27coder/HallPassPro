import { minPasswordLength } from '@/lib/security/passwords'
import { requirePasswordPageUser } from '@/lib/session'
import PasswordForm from './PasswordForm'

export default async function PasswordPage() {
  const user = await requirePasswordPageUser()
  return <PasswordForm mustChange={user.mustChangePassword} minLength={minPasswordLength(user.role)} />
}

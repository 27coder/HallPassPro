import { connection } from 'next/server'
import LoginForm, { type DemoAccount } from './LoginForm'

// Kept in this server file so the passwords never reach the browser bundle.
const demoAccounts: DemoAccount[] = [
  { label: 'Teacher (Ms. Rivera · Rm 101)', email: 'teacher@example.com', password: 'teacher123' },
  { label: 'Teacher (Mr. Chen · Rm 204)', email: 'teacher2@example.com', password: 'teacher123' },
  { label: 'Admin (Principal Admin)', email: 'admin@example.com', password: 'admin123' },
]

export default async function LoginPage() {
  // Read DEMO_MODE on every request, not once at build time.
  await connection()

  return <LoginForm demoAccounts={process.env.DEMO_MODE === 'true' ? demoAccounts : null} />
}

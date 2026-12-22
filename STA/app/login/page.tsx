import LoginForm, { type DemoAccount } from './LoginForm'

// Read DEMO_MODE on every request, not once at build time.
export const dynamic = 'force-dynamic'

// Kept in this server file so the passwords never reach the browser bundle.
const demoAccounts: DemoAccount[] = [
  { label: 'Student (Alex Morgan)', email: 'student@example.com', password: 'student123' },
  { label: 'Student On Hold (Jordan Lee)', email: 'jordan@example.com', password: 'student123', tone: 'hold' },
  { label: 'Teacher (Ms. Rivera · Rm 101)', email: 'teacher@example.com', password: 'teacher123' },
  { label: 'Admin (Principal Admin)', email: 'admin@example.com', password: 'admin123' },
]

export default function LoginPage() {
  return <LoginForm demoAccounts={process.env.DEMO_MODE === 'true' ? demoAccounts : null} />
}

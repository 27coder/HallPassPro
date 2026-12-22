import { connection } from 'next/server'
import LoginForm, { type DemoAccount } from './LoginForm'

// Kept in this server file so the passwords never reach the browser bundle.
const demoAccounts: DemoAccount[] = [
  { label: 'Student (Alex Morgan)', email: 'student@example.com', password: 'student123' },
  { label: 'Teacher (Ms. Rivera)', email: 'teacher@example.com', password: 'teacher123' },
  { label: 'Destination: Nurse', email: 'nurse@example.com', password: 'nurse123', tone: 'destination' },
  { label: 'Destination: Library', email: 'library@example.com', password: 'library123', tone: 'destination' },
  { label: 'Admin (Principal Admin)', email: 'admin@example.com', password: 'admin123' },
]

export default async function LoginPage() {
  // Read DEMO_MODE on every request, not once at build time.
  await connection()

  return <LoginForm demoAccounts={process.env.DEMO_MODE === 'true' ? demoAccounts : null} />
}

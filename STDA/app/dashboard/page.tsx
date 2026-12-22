import { redirectToHome } from '@/lib/session'

export default async function Dashboard() {
  await redirectToHome()
}

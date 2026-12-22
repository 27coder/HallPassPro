import { redirectToHome } from '@/lib/session'

export default async function Home() {
  await redirectToHome()
}

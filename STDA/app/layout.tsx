import type { Metadata } from 'next'
import { connection } from 'next/server'
import { Inter } from 'next/font/google'
import './globals.css'
import { Providers } from './providers'

const inter = Inter({ subsets: ['latin'] })

export const metadata: Metadata = {
  title: 'HallPass Pro — STDA',
  description: 'Student → Teacher → Destination → Admin chain-of-custody hall pass workflow',
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Read DEMO_MODE on every request, not once at build time.
  await connection()

  return (
    <html lang="en">
      <body className={inter.className}>
        {process.env.DEMO_MODE === 'true' && (
          <div role="note" className="bg-amber-300 text-amber-950 text-center text-xs font-bold px-4 py-1.5">
            Demo: fake data only
          </div>
        )}
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}

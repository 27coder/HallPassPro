import type { NextConfig } from 'next'
import { API_HEADERS, SECURITY_HEADERS } from './lib/security/headers'

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Next.js keeps what is sent to a page in memory, 10 MB each. Nothing here sends anything to a page:
  // the forms use the API, which has its own limit (lib/security/body.ts).
  experimental: { proxyClientMaxBodySize: '64kb' },
  // The apps show no pictures. This turns the picture service of Next.js off.
  images: { unoptimized: true },
  serverExternalPackages: ['@google-cloud/cloud-sql-connector'],
  async headers() {
    return [
      { source: '/:path*', headers: SECURITY_HEADERS },
      { source: '/api/:path*', headers: API_HEADERS },
    ]
  },
}

export default nextConfig

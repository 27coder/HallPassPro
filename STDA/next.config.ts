import type { NextConfig } from 'next'
import { API_HEADERS, SECURITY_HEADERS } from './lib/security/headers'

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      { source: '/:path*', headers: SECURITY_HEADERS },
      { source: '/api/:path*', headers: API_HEADERS },
    ]
  },
}

export default nextConfig

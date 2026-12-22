import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

const path = (relative: string) => fileURLToPath(new URL(relative, import.meta.url))

export default defineConfig({
  // The tests don't need Tailwind.
  css: { postcss: {} },
  resolve: {
    alias: {
      // This package refuses to load outside Next.js. Next.js has an empty copy of it.
      'server-only': path('./node_modules/next/dist/compiled/server-only/empty.js'),
      '@': path('.'),
    },
  },
  test: { include: ['tests/**/*.test.ts', 'lib/*.test.ts'] },
})

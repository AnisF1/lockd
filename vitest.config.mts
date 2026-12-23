import { defineConfig } from 'vitest/config'
export default defineConfig({
  define: { __DEV_BUILD__: 'false' },
  test: { setupFiles: ['tests/setup.ts'], include: ['tests/**/*.test.ts'], environment: 'node', testTimeout: 20000 }
})

import { defineConfig, mergeConfig } from 'vitest/config'
import viteConfig from './vite.config.ts'

// Unit tests (`npm test`): the app's Vite config (React, the React Compiler)
// plus a browser-like environment (jsdom) and Testing Library's setup.
export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      include: ['src/**/*.test.{ts,tsx}'],
      css: false,
      env: { VITE_API_URL: 'http://api.test' },
    },
  }),
)

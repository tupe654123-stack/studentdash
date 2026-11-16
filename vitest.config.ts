import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// Test settings. The timezone is fixed in test/setTimezone.ts so date tests
// behave the same on every computer (the user's Mac, CI, anywhere).
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globalSetup: ['./test/setTimezone.ts'],
    setupFiles: ['./test/setup.ts'],
  },
})

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    include: ['src/__tests__/**/*.test.{ts,tsx}'],
    // Run in local mode (no database, no API server) unless a test mocks it explicitly
    env: {
      VITE_API_URL: '',
      VITE_DATABASE_URL: '',
      VITE_DATABASE_KEY: '',
      VITE_SUPABASE_URL: '',
      VITE_SUPABASE_ANON_KEY: ''
    },
    testTimeout: 30000
  }
});

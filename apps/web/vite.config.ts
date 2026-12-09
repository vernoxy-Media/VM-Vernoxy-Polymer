import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // dev server only: also reachable from other computers on the same local network
  server: { host: true },
  build: {
    rolldownOptions: {
      output: {
        // Libraries (React, icons, database client) go into their own file. They change rarely, so after a
        // new release the browser keeps them cached and downloads only the app's own, smaller file.
        codeSplitting: { groups: [{ name: 'vendor', test: /node_modules/ }] },
      },
    },
  },
})

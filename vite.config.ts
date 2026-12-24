import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: { port: 4003 },
  build: { chunkSizeWarningLimit: 1500 },
})

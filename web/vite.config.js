import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: true,
    proxy: {
      '/api': 'http://localhost:18082',
      '/files': 'http://localhost:18082',
      '/ws': { target: 'ws://localhost:18082', ws: true }
    }
  }
})

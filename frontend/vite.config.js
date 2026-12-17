import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Local development proxy: browser requests /api; Vite forwards to Express.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': {
        target: process.env.VITE_DEV_API_TARGET || 'http://localhost:5000',
        changeOrigin: true,
        secure: false,
      },
    },
  },
})

import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => ({
  base: mode === 'web' ? './' : '/', // la web puede ir en cualquier carpeta del hosting
  plugins: [react()],
  server: { port: 5180 },
  preview: { port: 5180 },
  test: { include: ['pruebas/**/*.test.js'] },
}))

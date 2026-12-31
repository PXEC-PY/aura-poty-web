import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'

const version = /versionName "([\d.]+)"/.exec(readFileSync(new URL('./android/app/build.gradle', import.meta.url), 'utf8'))[1]

export default defineConfig(({ mode }) => ({
  base: mode === 'web' ? './' : '/', // la web puede ir en cualquier carpeta del hosting
  define: { __VERSION__: JSON.stringify(version) },
  plugins: [react()],
  server: { port: 5180 },
  preview: { port: 5180 },
  test: { include: ['pruebas/**/*.test.js'] },
}))

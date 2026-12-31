import { copyFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Los textos para Google son los mismos en la web (React) y en el servidor (pagina.php).
const textos = { name: 'textos', closeBundle: () => copyFileSync('src/lib/textos.json', 'dist/textos.json') }

export default defineConfig({ plugins: [react(), textos] })

// Arma la carpeta que se copia al hosting (o a htdocs de XAMPP): la web, la API y el instalador.
import { execSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { cpSync, existsSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const aca = fileURLToPath(new URL('..', import.meta.url))
const salida = fileURLToPath(new URL('../../paquete/', import.meta.url))
rmSync(salida, { recursive: true, force: true })
execSync(`npx vite build --mode web --outDir "${salida}" --emptyOutDir`, { cwd: aca, stdio: 'inherit' })
const servidor = fileURLToPath(new URL('../../servidor/', import.meta.url))
cpSync(servidor, salida, {
  recursive: true,
  filter: (r) => !/README\.md$|\.gitkeep$|config\.php$|codigo\.php$|\.sql$|\.webp$/.test(r),
})
const c = randomBytes(6).toString('hex').toUpperCase().match(/.{4}/g).join('-')
writeFileSync(`${salida}/api/privado/codigo.php`, `<?php\nreturn '${c}';\n`)
writeFileSync(fileURLToPath(new URL('../../CODIGO.txt', import.meta.url)), `Código para instalar.php: ${c}\nNo subas este archivo al hosting.\n`)
if (!existsSync(`${salida}/.htaccess`)) throw new Error('Falta .htaccess en el paquete')
console.log(`\nListo: carpeta paquete/. Código de instalación: ${c} (también en CODIGO.txt)`)

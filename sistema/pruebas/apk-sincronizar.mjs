// En un Android simulado, contra un servidor de prueba en esta misma máquina: conectar, bajar productos y fotos,
// feria sin internet, cierre de golpe, cortes al sincronizar. Lo corre .github/workflows/probar-apk.yml.
import { _android } from 'playwright-core'
import { execSync } from 'node:child_process'
import http from 'node:http'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
mkdirSync('capturas', { recursive: true })
const API = 'http://localhost:8090/api/'
const sh = (c) => execSync(`adb ${c}`, { maxBuffer: 5e7, timeout: 120000 }).toString()
const cap = (t) => execSync(`adb exec-out screencap -p > capturas/s-${t}.png`)
const W = (ms) => new Promise((r) => setTimeout(r, ms))
const sql = (q) => execSync(`mysql -uaura -pprueba-local -h127.0.0.1 -N aura -e "${q}" 2>/dev/null`).toString().trim().replace(/\s+/g, ' ')
const igual = (que, a, b) => { if (String(a) !== String(b)) throw new Error(`${que}: dio ${a}, tenía que dar ${b}`); console.log('ok', que, a) }

// Intermediario entre la tablet y el servidor, para cortar cuando haga falta.
let modo = 'normal', envios = 0
http.createServer((q, s) => {
  const partes = []
  q.on('data', (d) => partes.push(d)).on('end', () => {
    const r = http.request({ host: 'localhost', port: 8090, path: q.url, method: q.method, headers: q.headers }, (x) => {
      const o = []
      x.on('data', (d) => o.push(d)).on('end', () => {
        if (q.url.includes('r=enviar') && q.method === 'POST') {
          envios++
          if (modo === 'cortar') { modo = 'normal'; return s.destroy() } // el servidor guardó, la respuesta no llega
          if (modo === 'colgar') return // nunca contesta
        }
        s.writeHead(x.statusCode, x.headers); s.end(Buffer.concat(o))
      })
    })
    r.on('error', () => s.destroy()); r.end(Buffer.concat(partes))
  })
}).listen(8099)

const pedir = (r, b, t) => fetch(`${API}?r=${r}`, { method: 'POST', headers: { ...(t && { 'X-Aura-Token': t }) }, body: b }).then((x) => x.json())
const { token } = await pedir('entrar', JSON.stringify({ usuario: 'prueba', clave: 'clave-larga-1', tipo: 'consulta', aparato: 'carga' }))
const ya = new Date().toISOString(), productos = [], movimientos_stock = []
for (let i = 1; i <= 9; i++) {
  const imagen = `fotos/${crypto.randomUUID()}.webp`, id = crypto.randomUUID()
  await pedir(`foto&ruta=${imagen}`, readFileSync(`public/demo/p${i}.webp`), token)
  productos.push({ id, nombre: `Producto ${i}`, marca: 'Marca', descripcion: '', precio: i * 10000, costo: i * 6000, categoria: 'Maquillaje', genero: 'unisex', emoji: '✨', imagen, colores: '[]', activo: 1, stock_minimo: 1, creado_en: ya, actualizado_en: ya })
  movimientos_stock.push({ id: crypto.randomUUID(), producto_id: id, cantidad: 10, tipo: 'inicial', motivo: null, venta_id: null, creado_en: ya })
}
await pedir('enviar', JSON.stringify({ productos, movimientos_stock }), token)

let a, p
async function abrir() {
  await a?.close().catch(() => {})
  sh('shell am force-stop com.pxec.aurapoty'); await W(1500); sh('shell am start -n com.pxec.aurapoty/.MainActivity'); await W(9000)
  ;[a] = await _android.devices()
  p = await (await a.webView({ pkg: 'com.pxec.aurapoty' }, { timeout: 120000 })).page()
  p.setDefaultTimeout(30000); p.on('pageerror', (e) => { console.log('ERR', e.message); process.exitCode = 1 })
}
const B = (t, exact = true) => p.getByRole('button', { name: t, exact })
const ir = (t) => p.getByRole('navigation').getByRole('button', { name: t }).click()
const vendidos = (n) => p.waitForFunction((n) => document.querySelector('[data-prueba="vendidos"]')?.innerText === String(n), n)
const internet = (si) => { sh(`shell cmd connectivity airplane-mode ${si ? 'disable' : 'enable'}`); si ? sh('reverse tcp:8090 tcp:8099') : execSync('adb reverse --remove-all') }
setTimeout(() => { console.log('FALLA: tardó demasiado'); cap('falla'); process.exit(1) }, 780000).unref()
try {
  sh('shell pm clear com.pxec.aurapoty'); internet(true); await abrir()
  await ir('Ajustes'); await B('Conectar').first().click()
  await p.getByLabel('Dirección del servidor').fill('localhost:8090'); await p.getByLabel('Usuario').fill('prueba'); await p.getByLabel('Contraseña').fill('clave-larga-1'); await B('Entrar').click()
  await p.getByText('Listo, quedó sincronizado').waitFor({ timeout: 120000 }); await p.getByRole('dialog').getByRole('button', { name: 'Cerrar', exact: true }).click()
  await ir('Productos'); await p.getByText('Producto 9').first().waitFor(); await W(1500); cap('productos')
  igual('fotos bajadas', await p.locator('main img').evaluateAll((l) => l.filter((i) => i.naturalWidth > 0).length), 9)

  // Con internet: dibujo, buscador y camino de verdad. Son servicios de otros: si uno no responde se avisa, pero no frena la prueba.
  await ir('Ferias'); await B('Nueva feria').click(); await p.locator('.maplibregl-canvas').waitFor()
  try {
    for (const [q, r] of [['plaza uruguaya asunción', /Plaza Uruguaya/], ['estación de tren luque', /Estación de Tren/]]) {
      await p.getByLabel('Buscar un lugar en el mapa').fill(q); await B('Buscar').click(); await p.getByRole('button', { name: r }).first().click({ timeout: 20000 }); await W(6000); cap(`mapa-${q.split(' ')[0]}`)
    }
    await p.locator('[data-camino="real"]').waitFor({ timeout: 20000 })
    await p.locator('.mapa').scrollIntoViewIfNeeded(); await B('Agrandar').click(); await W(6000); cap('mapa-cerca'); await B('Ver los dos').click(); await W(8000); cap('mapa-camino'); await B('Listo').click()
    console.log('ok servicios del mapa:', await p.getByLabel('A dónde vas, con referencia').inputValue(), '|', (await p.locator('[data-prueba="distancia"]').innerText()).replace(/\s+/g, ' '), '| referencias:', (await p.getByText('Poner de referencia:').locator('..').innerText().catch(() => 'ninguna')).replace(/\s+/g, ' '))
  } catch (e) { console.log('AVISO, un servicio del mapa no respondió:', e.message.split('\n')[0]); cap('mapa-aviso') }
  await ir('Inicio')

  internet(false); await W(3000)
  await ir('Ferias'); await B('Nueva feria').click(); await p.getByLabel('Nombre de la feria').fill('Feria en Android'); await p.getByLabel('Stand o mesa').fill('50000')
  const mapa = p.locator('.mapa')
  await p.getByText('Buscá el lugar de donde salís').waitFor(); await p.locator('.maplibregl-canvas').waitFor(); await mapa.click({ position: { x: 100, y: 120 } })
  await p.getByText('Buscá el lugar de la feria').waitFor(); await W(500); await mapa.click({ position: { x: 330, y: 230 } })
  console.log('ok mapa:', (await p.locator('[data-prueba="distancia"] p').first().innerText()).replace(/\s+/g, ' ')); await W(500); cap('mapa')
  await B('Empezar la feria').click()
  let total = 0
  const vender = async (n, i) => { await p.getByRole('button', { name: new RegExp(`Producto ${i}`) }).first().click(); await B(n % 2 ? 'Efectivo' : 'Transferencia').click(); await B('Vendido').click(); await vendidos(n); total += i * 10000 }
  for (let n = 1; n <= 6; n++) await vender(n, n)
  await abrir(); await vendidos(6); console.log('ok tras cerrar de golpe siguen las 6 ventas')
  // Lo más bravo: matarla apenas se vende, sin darle tiempo a nada. No tiene que volver la venta hecha ni perderse la siguiente.
  await p.getByText('Tocá un producto para empezar').waitFor()
  await vender(7, 7); await abrir(); await vendidos(7)
  await p.getByText('Tocá un producto para empezar').waitFor(); console.log('ok la venta hecha no vuelve al abrir')
  // Y una venta a medio armar sí tiene que volver.
  await p.getByRole('button', { name: /Producto 8/ }).first().click(); await B('Efectivo').click(); await W(300); await abrir()
  igual('venta a medio armar', (await p.locator('[data-prueba="total"]').innerText()).replace(/\D/g, ''), 80000)
  await B('Vendido').click(); await vendidos(8); total += 80000
  await W(1500); await B('Borrar').first().click(); await B('Sí, borrar').click(); await vendidos(7); total -= 80000
  await W(1000); cap('feria')
  await B('Terminar feria').click(); await B('Sí, terminar').click(); await B('Terminar la feria').click(); await B('Guardar gastos').click()
  await p.getByText('Al llegar a tu casa').waitFor(); await W(500); cap('aviso'); await B(/^Entendido/).click()
  // Sin internet: una oferta y un precio nuevo. Mientras tanto, en el sistema web cambian el costo del mismo producto.
  await ir('Ofertas'); await B('Crear una oferta').click(); await p.getByRole('dialog').locator('select').selectOption(productos[8].id); await p.getByLabel('Precio de oferta (Gs.)').fill('70000'); await B('Poner en oferta').click()
  await p.getByText('Sale al sincronizar', { exact: true }).first().waitFor(); await W(2500); cap('ofertas'); console.log('ok oferta guardada sin internet')
  await ir('Productos'); await B('Editar Producto 9').click(); await p.getByLabel('Precio (Gs.)').fill('95000'); await p.getByRole('dialog').getByRole('button', { name: /Guardar/ }).last().click(); await p.getByRole('dialog').waitFor({ state: 'detached' })
  await pedir('enviar', JSON.stringify({ productos: [{ ...productos[8], costo: 55555, actualizado_en: new Date().toISOString() }] }), token)
  await ir('Historial'); await p.locator('[data-prueba=estado]').getByText(/faltan? sincronizar/).waitFor(); await p.locator('[data-prueba=grupo] button').first().click(); await p.getByText('Falta sincronizar', { exact: false }).last().waitFor(); await W(500); cap('historial-pendiente'); console.log('ok historial muestra lo que falta, sin internet')
  await ir('Inicio'); await p.getByText('solo en esta tablet').waitFor()
  await p.getByRole('main').getByRole('button', { name: /Sincronizar/ }).first().click(); await p.getByText('No se pudo terminar').waitFor(); await B('Más tarde').click(); console.log('ok sin internet avisa y no pierde nada')

  internet(true); await W(8000); modo = 'cortar'
  await p.getByRole('main').getByRole('button', { name: /Sincronizar/ }).first().click(); await p.getByText('No se pudo terminar').waitFor(); cap('corte'); console.log('ok se cortó a la mitad')
  modo = 'colgar'; envios = 0; await B('Probar de nuevo').click(); while (!envios) await W(200)
  await abrir(); modo = 'normal'; await p.getByText('solo en esta tablet').waitFor(); console.log('ok cerrada a mitad de sincronizar: sigue pendiente')
  await p.getByRole('main').getByRole('button', { name: /Sincronizar/ }).first().click(); await p.getByText('Listo, quedó sincronizado').waitFor({ timeout: 120000 }); await W(500); cap('listo'); await p.getByRole('dialog').getByRole('button', { name: 'Cerrar', exact: true }).click()
  await p.getByRole('main').getByRole('button', { name: 'Sincronizar con el servidor' }).first().waitFor() // El historial sale justo después del aviso.
  igual('historial en el servidor', sql("SELECT SUM(estado='error'), SUM(estado='cortada'), SUM(estado='bien') > 0 FROM historial"), '2 1 1')
  await ir('Historial'); await p.getByText('Todo está en el servidor').waitFor(); await B('Sincronizaciones').click(); await p.getByText('Se cortó a la mitad').first().waitFor(); await p.locator('[data-prueba=grupo] button').first().click(); await W(500); cap('historial-veces'); await ir('Inicio')
  igual('avisos de pendientes', await p.getByText('solo en esta tablet').count(), 0)
  igual('ventas en el servidor', sql('SELECT COUNT(*), SUM(anulada_en IS NOT NULL), SUM(IF(anulada_en IS NULL,total,0)) FROM ventas'), `8 1 ${total}`)
  igual('stock en el servidor', sql('SELECT SUM(cantidad) FROM movimientos_stock'), 83)
  igual('oferta en el servidor', sql('SELECT COUNT(*), SUM(precio), SUM(termina_en IS NOT NULL) FROM ofertas'), '1 70000 1')
  igual('precio de la tablet y costo de la web, los dos', sql(`SELECT precio, costo FROM productos WHERE id = '${productos[8].id}'`), '95000 55555')
  igual('avisos de choque', sql('SELECT COUNT(*) FROM choques'), 0)
  igual('feria en el servidor', sql('SELECT estado, COUNT(*) FROM ferias GROUP BY estado'), 'cerrada 1')
  // Aviso de versión nueva.
  writeFileSync('/tmp/servidor/api/privado/app.txt', '9.9\n')
  await p.getByRole('button', { name: /Sincronizar/ }).first().click(); await p.getByText('Hay una versión nueva de la app (9.9)').waitFor(); await W(300); cap('version'); await p.getByRole('dialog').getByRole('button', { name: 'Cerrar', exact: true }).click(); console.log('ok avisa la versión nueva')
  // Catálogo en PDF, sin internet, hasta el menú de compartir de Android.
  internet(false); await W(3000); await ir('Catálogo'); await W(1500); cap('catalogo')
  await B('Compartir PDF').click()
  let menu = ''
  for (let i = 0; i < 30 && !/hooser|Resolver/.test(menu); i++) { await W(1000); menu = sh('shell dumpsys activity activities').match(/topResumedActivity.*/)?.[0] || '' }
  await W(2000); cap('compartir'); if (!/hooser|Resolver/.test(menu)) throw new Error(`No se abrió el menú de compartir: ${menu}`)
  writeFileSync('capturas/catalogo.pdf', execSync("adb exec-out run-as com.pxec.aurapoty sh -c 'cat cache/catalogos/*.pdf'", { maxBuffer: 5e7 }))
  igual('hojas del PDF', readFileSync('capturas/catalogo.pdf', 'latin1').match(/\/Type \/Page /g).length, 2)
  console.log('TODO BIEN')
} catch (e) { console.log('FALLA', e.message.slice(0, 900)); cap('falla'); process.exitCode = 1 }
process.exit()

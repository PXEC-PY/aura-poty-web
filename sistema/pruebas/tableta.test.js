import { DatabaseSync } from 'node:sqlite'
import { expect, it } from 'vitest'
import { crearNucleo, nuevoId, prepararBase } from '../src/datos/nucleo.js'
import { cargarPrueba } from '../src/datos/prueba.js'
import { abrirBase } from '../src/datos/tableta.js'

// Imita a TabletaPlugin.java: mismos nombres, mismas entradas y salidas, y respuestas en JSON.
function puenteFalso() {
  const b = new DatabaseSync(':memory:')
  b.exec('PRAGMA foreign_keys = ON')
  const p = { fallar: false }
  const json = (x) => JSON.parse(JSON.stringify(x))
  return Object.assign(p, {
    abrir: async () => ({ carpeta: '/datos' }),
    consultar: async ({ sql, params }) => json({ filas: b.prepare(sql).all(...json(params)) }),
    ejecutar: async ({ sql, params }) => { b.prepare(sql).run(...json(params)); return {} },
    empezar: async () => { b.exec('BEGIN'); return {} },
    confirmar: async () => { if (p.fallar) throw new Error('disco lleno'); b.exec('COMMIT'); return {} },
    deshacer: async () => { b.exec('ROLLBACK'); return {} },
  })
}

it('en la tablet: datos de prueba, venta, borrado y falla de disco', async () => {
  const puente = puenteFalso()
  const db = await abrirBase(puente)
  await prepararBase(db, 'aura-poty', 'Aura Poty')
  await cargarPrueba(db)
  const n = crearNucleo(db, 'aura-poty')
  const [p] = await n.productos()
  const stock = async () => (await n.productos()).find((x) => x.id === p.id).stock
  const venta = { id: nuevoId(), items: [{ productoId: p.id, cantidad: 2, precio: p.precio }], efectivo: p.precio, transferencia: p.precio }
  await Promise.all([n.registrarVenta(venta), n.registrarVenta(venta)])
  expect(await stock()).toBe(p.stock - 2)
  await n.anularVenta(venta.id)
  expect(await stock()).toBe(p.stock)
  puente.fallar = true
  await expect(n.registrarVenta({ ...venta, id: nuevoId() })).rejects.toThrow('No se pudo guardar')
  puente.fallar = false
  expect(await stock()).toBe(p.stock)
  await expect(n.registrarVenta({ ...venta, id: nuevoId(), efectivo: 1 })).rejects.toThrow('no coincide')
  expect((await n.ferias()).map((f) => f.ganancia).sort((a, b) => a - b).length).toBe(2)
  expect((await n.historial(p.id))[0].queda).toBe(p.stock)
})

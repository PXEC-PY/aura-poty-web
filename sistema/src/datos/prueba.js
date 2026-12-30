// Datos INVENTADOS para probar en la PC. Ni precios, ni costos, ni ventas son reales.
import { crearNucleo, nuevoId } from './nucleo.js'
import { NEGOCIO_ID } from './abrir.js'
import { diaLocal } from '../formato.js'

const P = [
  ['Perfume Yara', 'Lattafa', 'Perfumes', 'femenino', 1, 170000, 110000, 14, 3],
  ['Perfume Asad Bourbon', 'Lattafa', 'Perfumes', 'masculino', 2, 185000, 120000, 12, 3],
  ['Perfume Yara Rosa', 'Lattafa', 'Perfumes', 'femenino', 3, 170000, 110000, 9, 3],
  ['Meryam Qahwa', 'Meryam', 'Perfumes', 'unisex', 14, 210000, 145000, 4, 1],
  ['Gloss con llavero', null, 'Maquillaje', 'femenino', 4, 15000, 7000, 60, 10],
  ['Primer en barra', null, 'Maquillaje', 'femenino', 5, 30000, 16000, 18, 4],
  ['Máscara de pestañas', null, 'Maquillaje', 'femenino', 7, 35000, 18000, 30, 5],
  ['Crema facial HA', 'Disaar', 'Skincare', 'unisex', 6, 50000, 28000, 26, 5],
  ['Crema vitamina C', 'Disaar', 'Skincare', 'unisex', 8, 45000, 25000, 15, 4],
  ['Protector solar SPF 50', 'Disaar', 'Skincare', 'unisex', 9, 45000, 25000, 22, 5],
  ['Limpiador facial', 'Bioaqua', 'Skincare', 'unisex', 11, 38000, 21000, 12, 3],
  ['Crema corporal vainilla', 'Origem', 'Cuidado personal', 'femenino', 20, 40000, 22000, 20, 4],
  ['Crema corporal cereza', 'Origem', 'Cuidado personal', 'femenino', 21, 40000, 22000, 16, 4],
  ['Set con neceser', null, 'Neceser', 'femenino', 17, 95000, 55000, 9, 3],
]
const F = [
  { nombre: 'Feria de Luque', lugar: 'Luque', lat: -25.27, lng: -57.487, hace: 17, hora: '09:00', personas: 120, est: [70000, 50000, 150000, 20000], real: [75000, 60000, 150000, 30000],
    v: [[4, 3], [7, 2], [0, 1], [9, 2], [4, 4], [7, 1], [11, 2], [6, 3], [1, 1], [9, 3], [4, 5], [13, 1], [5, 2], [7, 3], [0, 1], [12, 2]] },
  { nombre: 'Feria de Asunción', lugar: 'Asunción', lat: -25.29, lng: -57.61, hace: 10, hora: '16:00', personas: 190, est: [100000, 80000, 350000, 40000], real: [120000, 90000, 350000, 60000],
    v: [[0, 2], [4, 6], [6, 4], [9, 5], [7, 4], [1, 2], [13, 3], [11, 4], [4, 5], [10, 3], [6, 5], [0, 2], [9, 7], [8, 3], [12, 3], [4, 5], [7, 3], [13, 2]] },
]
const TIPOS = ['combustible', 'comida', 'stand', 'otros']
const gastos = (l) => Object.fromEntries(TIPOS.map((t, i) => [t, l[i]]))

export async function cargarPrueba(db) {
  let hora = new Date(Date.now() - 45 * 86400000)
  const n = crearNucleo(db, NEGOCIO_ID, () => hora)
  if ((await n.productos()).length) throw new Error('Ya hay productos cargados')
  await n.guardarCasa({ lugar: 'Casa', lat: -25.34, lng: -57.52 })
  const ids = []
  for (const [nombre, marca, categoria, genero, foto, precio, costo, stock, minimo] of P) {
    ids.push(await n.guardarProducto({ nombre, marca, categoria, genero, precio, costo, stock_minimo: minimo, imagen: `demo/p${foto}.webp` }, { stockInicial: stock }))
  }
  for (const f of F) {
    hora = new Date(Date.now() - f.hace * 86400000)
    const [h, m] = f.hora.split(':').map(Number)
    hora.setHours(h, m, 0, 0)
    const id = await n.guardarFeria({ nombre: f.nombre, sale_de: 'Casa', lugar: f.lugar, lat: f.lat, lng: f.lng, fecha: diaLocal(hora), hora: f.hora, estimados: gastos(f.est) })
    await n.empezarFeria(id)
    for (const [k, [i, cantidad]] of f.v.entries()) {
      hora = new Date(hora.getTime() + 11 * 60000)
      const total = P[i][5] * cantidad
      const efectivo = k % 5 === 4 ? Math.round(total / 2000) * 1000 : k % 2 ? 0 : total
      await n.registrarVenta({ id: nuevoId(), feriaId: id, items: [{ productoId: ids[i], cantidad, precio: P[i][5] }], efectivo, transferencia: total - efectivo })
    }
    await n.terminarFeria(id)
    await n.guardarGastosReales(id, gastos(f.real), f.personas)
  }
}

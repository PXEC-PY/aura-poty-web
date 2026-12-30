import toast from 'react-hot-toast'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { nuevoId } from './datos/nucleo.js'
import { ES_WEB } from './modo.js'

export const useApp = create((set, get) => ({
  db: null, nucleo: null, sinc: null, conexion: null, sincronizando: false, negocio: null, productos: [], ferias: [], pendientes: 0,
  pantalla: { nombre: 'inicio' },
  ir: (nombre, extra = {}) => { set({ pantalla: { nombre, ...extra } }); window.scrollTo(0, 0) },
  iniciar: async ({ db, nucleo, sinc }) => {
    set({ db, nucleo, sinc })
    await get().recargar()
    // Si quedó una feria abierta (se bloqueó, se apagó), se vuelve directo a ella.
    if (ES_WEB) { if (get().conexion?.token) get().sincronizar(); return }
    const abierta = get().ferias.find((f) => f.estado === 'abierta')
    if (abierta) set({ pantalla: { nombre: 'modoFeria', id: abierta.id } })
  },
  recargar: async () => {
    const { nucleo, sinc } = get()
    const [negocio, productos, ferias, pendientes, conexion] = await Promise.all([nucleo.negocio(), nucleo.productos(), nucleo.ferias(), nucleo.pendientes(), sinc.conexion()])
    set({ negocio, productos, ferias, pendientes, conexion })
  },
  sincronizar: async () => {
    if (get().sincronizando) return
    set({ sincronizando: true })
    try {
      await get().sinc.sincronizar({ soloTraer: ES_WEB })
      toast.success(ES_WEB ? 'Datos al día' : 'Todo sincronizado')
    } catch (e) {
      toast.error(e.message, { duration: 6000 })
    }
    await get().recargar()
    set({ sincronizando: false })
  },
  // Hace un cambio, refresca los datos y avisa si algo falla. Devuelve true si salió bien.
  hacer: async (fn, aviso) => {
    if (ES_WEB) return false // La web solo consulta. El servidor también lo controla.
    try {
      await fn(get().nucleo)
      await get().recargar()
      if (aviso) toast.success(aviso)
      return true
    } catch (e) {
      toast.error(e.message)
      return false
    }
  },
}))

// La venta a medio armar también sobrevive si se bloquea la tablet. Una por lugar: 'tienda' o el id de la feria.
const vacia = () => ({ id: nuevoId(), items: [], pago: null, efectivo: 0 })
export const useVenta = create(persist((set, get) => {
  const cambiar = (lugar, fn) => set((s) => ({ ventas: { ...s.ventas, [lugar]: fn(s.ventas[lugar] || vacia()) } }))
  return {
    ventas: {},
    ocultarGanancia: false,
    alternarGanancia: () => set((s) => ({ ocultarGanancia: !s.ocultarGanancia })),
    agregar: (lugar, p) => cambiar(lugar, (v) => {
      const esta = v.items.some((i) => i.productoId === p.id)
      return { ...v, items: esta ? v.items.map((i) => (i.productoId === p.id ? { ...i, cantidad: i.cantidad + 1 } : i)) : [...v.items, { productoId: p.id, precio: p.precio, cantidad: 1 }] }
    }),
    cantidad: (lugar, id, n) => cambiar(lugar, (v) => ({ ...v, items: n < 1 ? v.items.filter((i) => i.productoId !== id) : v.items.map((i) => (i.productoId === id ? { ...i, cantidad: n } : i)) })),
    precio: (lugar, id, n) => cambiar(lugar, (v) => ({ ...v, items: v.items.map((i) => (i.productoId === id ? { ...i, precio: n } : i)) })),
    pagar: (lugar, pago, efectivo = 0) => cambiar(lugar, (v) => ({ ...v, pago, efectivo })),
    vaciar: (lugar) => { const { [lugar]: _, ...resto } = get().ventas; set({ ventas: resto }) },
  }
}, { name: 'aura-poty-venta' }))

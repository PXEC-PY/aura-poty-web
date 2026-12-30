import toast from 'react-hot-toast'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { nuevoId } from './datos/nucleo.js'

export const useApp = create((set, get) => ({
  db: null, nucleo: null, negocio: null, productos: [], ferias: [], pendientes: 0,
  pantalla: { nombre: 'inicio' },
  ir: (nombre, extra = {}) => { set({ pantalla: { nombre, ...extra } }); window.scrollTo(0, 0) },
  iniciar: async ({ db, nucleo }) => {
    set({ db, nucleo })
    await get().recargar()
    // Si quedó una feria abierta (se bloqueó, se apagó), se vuelve directo a ella.
    const abierta = get().ferias.find((f) => f.estado === 'abierta')
    if (abierta) set({ pantalla: { nombre: 'modoFeria', id: abierta.id } })
  },
  recargar: async () => {
    const { nucleo } = get()
    const [negocio, productos, ferias, pendientes] = await Promise.all([nucleo.negocio(), nucleo.productos(), nucleo.ferias(), nucleo.pendientes()])
    set({ negocio, productos, ferias, pendientes })
  },
  // Hace un cambio, refresca los datos y avisa si algo falla. Devuelve true si salió bien.
  hacer: async (fn, aviso) => {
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

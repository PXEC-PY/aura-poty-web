import toast from 'react-hot-toast'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { nuevoId } from './datos/nucleo.js'
import { VACIO } from './datos/panel.js'
import { llamar } from './datos/sincronizar.js'
import { ES_WEB, esMasNueva } from './modo.js'
import { apagar as apagarMapa } from './servicios-mapa.js'

export const useApp = create((set, get) => ({
  db: null, nucleo: null, sinc: null, conexion: null, sincronizando: false, negocio: null, productos: [], ferias: [], pendientes: 0,
  versionNueva: null, // { version, url } si el servidor avisa que hay una app más nueva.
  avance: null, // Cómo va la sincronización de la tablet: parte (0 a 1), texto, error o listo.
  rol: null, porMandar: false, // En la web, un administrador carga y los demás consultan. En la tablet, solo un administrador maneja las ofertas.
  panel: VACIO, // Ofertas, delivery y avisos. Ver datos/panel.js
  pantalla: { nombre: 'inicio' },
  ir: (nombre, extra = {}) => { set({ pantalla: { nombre, ...extra } }); window.scrollTo(0, 0) },
  iniciar: async ({ db, nucleo, sinc }) => {
    set({ db, nucleo, sinc })
    await get().recargar()
    useVenta.setState({ ventas: await nucleo.borradores() })
    // Cada cambio de la venta a medio armar va a la base. Si falla no se corta la venta: al tocar Vendido se avisa.
    useVenta.subscribe((s, antes) => {
      for (const lugar of new Set([...Object.keys(s.ventas), ...Object.keys(antes.ventas)])) {
        if (s.ventas[lugar] !== antes.ventas[lugar]) nucleo.guardarBorrador(lugar, s.ventas[lugar]).catch(() => {})
      }
    })
    // Si quedó una feria abierta (se bloqueó, se apagó), se vuelve directo a ella.
    if (ES_WEB) { if (get().conexion?.token) get().sincronizar(); return }
    const abierta = get().ferias.find((f) => f.estado === 'abierta')
    if (abierta) set({ pantalla: { nombre: 'modoFeria', id: abierta.id } })
  },
  recargar: async () => {
    const { nucleo, sinc } = get()
    const [negocio, productos, ferias, pendientes, conexion] = await Promise.all([nucleo.negocio(), nucleo.productos(), nucleo.ferias(), nucleo.pendientes(), sinc.conexion()])
    const panel = await sinc.panel.leer(productos)
    set({ negocio, productos, ferias, pendientes, conexion, panel, rol: panel.rol, porMandar: await sinc.hayPendientes() })
  },
  sincronizar: async ({ callado = false } = {}) => {
    if (get().sincronizando) return
    const mandadas = get().pendientes
    set({ sincronizando: true, avance: ES_WEB ? null : { parte: 0, texto: 'Conectando…', desde: Date.now() } })
    try {
      if (ES_WEB) { // Primero el permiso: de eso depende si puede mandar.
        const c = await get().sinc.conexion()
        if (c?.token) await get().sinc.traerPanel(c).catch((e) => { if (e.estado !== 401) throw e })
        await get().recargar()
      }
      const alTerminar = async () => {
        if (ES_WEB) return
        const { url } = await get().sinc.conexion()
        const { app, mapa } = await llamar(url, 'estado').catch(() => ({}))
        if (app !== undefined) apagarMapa(mapa)
        set({ versionNueva: app && esMasNueva(app) ? { version: app, url: url.replace(/api\/$/, 'aura-poty.apk') } : null })
        const quedan = await get().sinc.hayPendientes()
        await get().recargar()
        set({ avance: { parte: 1, listo: true, mandadas, quedan } })
      }
      await get().sinc.sincronizar({ alTerminar, anotarVacias: !ES_WEB, soloTraer: ES_WEB && get().rol !== 'admin', alTraer: get().recargar, alAvanzar: (parte, texto) => { if (!ES_WEB) set((s) => ({ avance: { ...s.avance, parte, texto } })) } })
      if (!callado && ES_WEB) toast.success('Datos al día')
    } catch (e) {
      if (ES_WEB) toast.error(e.message, { duration: 6000 })
      else set({ avance: { ...get().avance, error: e.message } })
    }
    await get().recargar()
    set({ sincronizando: false })
  },
  // Hace un cambio, refresca los datos y avisa si algo falla. Devuelve true si salió bien.
  hacer: async (fn, aviso) => {
    if (ES_WEB && get().rol !== 'admin') return false // El servidor también lo controla.
    try {
      await fn(get().nucleo)
      await get().recargar()
      if (ES_WEB) {
        while (get().sincronizando) await new Promise((ok) => setTimeout(ok, 100))
        await get().sincronizar({ callado: true })
        if (get().porMandar) return true // Ya se avisó el problema. Queda guardado y con el cartel para mandarlo.
      }
      if (aviso) toast.success(aviso)
      return true
    } catch (e) {
      toast.error(e.message)
      return false
    }
  },
}))

/** Ofertas, delivery y avisos. En la web sale al momento; en la tablet queda guardado hasta sincronizar. */
export async function accionPanel(accion, cuerpo, aviso) {
  const { sinc, recargar } = useApp.getState()
  try {
    if (ES_WEB) {
      const c = await sinc.conexion()
      await llamar(c.url, accion, { token: c.token, cuerpo })
      await sinc.traerPanel(c)
    } else await sinc.panel.encolar(accion, cuerpo)
    await recargar()
    if (aviso) toast.success(ES_WEB ? aviso : `${aviso}. Sale al sincronizar`)
    return true
  } catch (e) { toast.error(e.message); return false }
}

export const usePuedeCargar = () => useApp((s) => !ES_WEB || s.rol === 'admin')

// La venta a medio armar también sobrevive si se bloquea la tablet: queda en la base (ver iniciar), no en localStorage,
// que Android guarda con demora. Una por lugar: 'tienda' o el id de la feria.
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
}, { name: 'aura-poty-vista', partialize: ({ ocultarGanancia }) => ({ ocultarGanancia }) }))

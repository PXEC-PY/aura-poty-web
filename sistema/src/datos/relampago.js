// Propone ofertas relámpago: lo que tiene más stock y hace más tiempo que no se vende. Nada se publica sin el OK de un administrador.
export const MINIMO = 3
export const IDEAL = 10
export const DIAS = 3
const DESCANSO = 7 // Lo que se vendió hace menos días no necesita oferta.
const MARGEN = 1.1 // Nunca se sugiere un precio que deje menos de 10 % sobre el costo.

const redondo = (n) => Math.ceil(n / 500) * 500

/** Precio sugerido, o por qué no se puede sugerir: 'sin-costo' o 'margen-chico'. */
export function precioSugerido({ precio, costo }) {
  if (!(costo > 0)) return { falta: 'sin-costo' }
  const rebaja = precio >= 40000 ? 10000 : precio >= 15000 ? 5000 : redondo(precio * 0.15)
  const sugerido = Math.max(redondo(precio - rebaja), redondo(costo * MARGEN))
  return sugerido <= precio * 0.95 ? { precio: sugerido } : { falta: 'margen-chico' }
}

export const vigente = (o, hoy = new Date()) => !o.termina_en || new Date(o.termina_en) > hoy
/** Las que de verdad se ven en la web. */
export const seVen = (ofertas, productos, hoy = new Date()) => ofertas.filter((o) => {
  const p = productos.find((x) => x.id === o.producto_id)
  return p?.activo && p.stock > 0 && o.precio < p.precio && vigente(o, hoy)
})

export function sugerencias(productos, ofertas, no = {}, hoy = new Date()) {
  const activas = seVen(ofertas, productos, hoy)
  const ocupados = new Set(ofertas.filter((o) => vigente(o, hoy)).map((o) => o.producto_id))
  const faltan = Math.max(0, IDEAL - activas.length)
  const porCategoria = {}
  return productos
    .filter((p) => p.activo && p.stock >= 2 && !ocupados.has(p.id) && !(no[p.id] && new Date(no[p.id]) > hoy))
    // Todavía no vendido: se cuenta desde que se cargó.
    .map((p) => ({ ...p, dias: Math.max(0, Math.floor((hoy - new Date(p.ultima_venta || p.creado_en)) / 86400000)) }))
    .filter((p) => !p.ultima_venta || p.dias >= DESCANSO)
    .map((p) => ({ ...p, puntos: Math.min(p.dias, 180) / 30 + Math.min(p.stock, 30) / 5, sugerido: precioSugerido(p) }))
    .filter((p) => p.sugerido.falta !== 'margen-chico')
    .sort((a, b) => b.puntos - a.puntos || b.stock - a.stock)
    // Variedad: no más de 3 del mismo rubro por vez.
    .filter((p) => (porCategoria[p.categoria] = (porCategoria[p.categoria] || 0) + 1) <= 3)
    .slice(0, faltan)
}

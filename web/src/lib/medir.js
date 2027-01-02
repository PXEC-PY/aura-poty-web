// Google Analytics: cuenta visitas, productos vistos, agregados al carrito y pedidos por WhatsApp.
// Las páginas vistas las cuenta Google solo ("Medición mejorada", incluye los cambios de página sin recargar).
// Si Google no carga o está bloqueado, la web sigue igual.
const ID = 'G-Y7ZLQ6SDYL' // ID de medición de la cuenta Aura Poty. Es público. Vacío: no mide.
const activo = /^G-[A-Z0-9]+$/.test(ID) && location.hostname === 'aurapoty.com'

function gtag() { window.dataLayer.push(arguments) } // Google pide "arguments", no un array.

if (activo) {
  window.dataLayer = window.dataLayer || []
  gtag('js', new Date())
  gtag('config', ID, { allow_google_signals: false, allow_ad_personalization_signals: false })
  const s = document.createElement('script')
  s.async = true
  s.src = `https://www.googletagmanager.com/gtag/js?id=${ID}`
  document.head.append(s)
}

const articulo = (p, variante, cantidad = 1) => ({
  item_id: String(p.product_id || p.id),
  item_name: p.name,
  item_brand: p.brand || undefined,
  item_category: p.category || undefined,
  item_variant: variante || undefined,
  price: p.price,
  quantity: cantidad,
})

const enviar = (evento, items, value) => { if (activo) gtag('event', evento, { currency: 'PYG', value, items }) }

export const medirVisto = (p) => enviar('view_item', [articulo(p)], p.price)
export const medirAgregado = (p, variante) => enviar('add_to_cart', [articulo(p, variante)], p.price)
// Tocó "Pedir por WhatsApp". No es una venta confirmada.
export const medirPedido = (items, total) => enviar('begin_checkout', items.map(i => articulo(i, i.color_name, i.quantity)), total)

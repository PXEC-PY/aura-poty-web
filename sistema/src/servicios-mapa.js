// Servicios gratis del mapa, sin clave. Todos usan datos de OpenStreetMap. Si alguno falla, la feria se arma igual.
// - Dibujo: OpenFreeMap. Permite uso comercial y no tiene límite de pedidos (openfreemap.org).
// - Buscador: Nominatim. Permite uso comercial, 1 pedido por segundo, sin sugerencias mientras se escribe,
//   y pide poder apagarlo sin actualizar la app (operations.osmfoundation.org/policies/nominatim).
// - Camino: OSRM de FOSSGIS. 1 pedido por segundo, uso liviano (routing.openstreetmap.de/about.html).
// Para apagar uno desde el servidor: api/privado/mapa.txt con "sin-buscador" o "sin-camino" (la app lo lee al sincronizar).
export const ESTILO = 'https://tiles.openfreemap.org/styles/liberty'
const BUSCAR = 'https://nominatim.openstreetmap.org/search'
const CAMINO = 'https://routing.openstreetmap.de/routed-car/route/v1/driving/'

const leer = (k, si) => { try { return JSON.parse(localStorage.getItem(k)) ?? si } catch { return si } }
const guardar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* sin lugar: no importa */ } }
export const apagar = (texto) => guardar('aura.mapa.apagado', texto || '')
export const encendido = (que) => !leer('aura.mapa.apagado', '').includes(`sin-${que}`)

let ultimo = 0
async function pedir(url) {
  const falta = ultimo + 1100 - Date.now() // Nunca más de un pedido por segundo.
  ultimo = Date.now() + Math.max(0, falta)
  if (falta > 0) await new Promise((r) => setTimeout(r, falta))
  const r = await fetch(url, { signal: AbortSignal.timeout(12000) })
  if (!r.ok) throw new Error(`Respondió ${r.status}`)
  return r.json()
}

const TIPOS = { supermarket: 'Supermercado', mall: 'Shopping', park: 'Plaza o parque', playground: 'Plaza', station: 'Estación', halt: 'Estación', marketplace: 'Mercado', place_of_worship: 'Iglesia', school: 'Colegio', city: 'Ciudad', town: 'Ciudad', suburb: 'Barrio', neighbourhood: 'Barrio', stadium: 'Estadio', university: 'Universidad', hospital: 'Hospital', square: 'Plaza' }
export function acomodar(lista) {
  const vistos = new Set()
  return lista.map((x) => {
    const partes = x.display_name.split(', ').filter((t) => !/^\d+$/.test(t) && t !== 'Paraguay' && !/^Región /.test(t))
    const nombre = x.name || partes[0]
    const a = x.address || {}
    const zona = [...new Set([a.road, a.suburb || a.neighbourhood, a.city || a.town || a.village || a.municipality])].filter((t) => t && t !== nombre)
    return { id: String(x.place_id), nombre, tipo: TIPOS[x.type] || '', donde: (zona.length ? zona : partes.slice(1, 4)).join(', '), ciudad: a.city || a.town || a.village || '', lat: Number(Number(x.lat).toFixed(6)), lng: Number(Number(x.lon).toFixed(6)) }
  }).filter((x) => { const k = `${x.nombre}|${x.donde}`; return !vistos.has(k) && vistos.add(k) })
}

const guardadas = new Map()
// zona: [oeste, sur, este, norte]. Con "soloAca" busca nada más que en lo que se ve del mapa.
export async function buscarLugar(texto, zona, soloAca = false) {
  const url = `${BUSCAR}?${new URLSearchParams({ q: texto, format: 'jsonv2', addressdetails: 1, countrycodes: 'py', 'accept-language': 'es', limit: soloAca ? 20 : 8, ...(zona && { viewbox: zona.map((n) => n.toFixed(3)).join(',') }), ...(soloAca && { bounded: 1 }) })}`
  if (!guardadas.has(url)) guardadas.set(url, acomodar(await pedir(url)))
  return guardadas.get(url)
}

const clave = (a, b) => [a.lat, a.lng, b.lat, b.lng].join(',')
export const caminoGuardado = (a, b) => (a?.lat == null || b?.lat == null ? null : leer('aura.caminos', {})[clave(a, b)] ?? null)
export async function buscarCamino(a, b) {
  const d = await pedir(`${CAMINO}${a.lng},${a.lat};${b.lng},${b.lat}?overview=simplified&geometries=geojson`)
  const r = d.routes?.[0]
  if (d.code !== 'Ok' || !r) throw new Error('No hay camino')
  // Con un punto lejos de cualquier calle, el camino no sirve para calcular.
  if (d.waypoints?.some((w) => w.distance > 1500)) throw new Error('Lejos de una calle')
  const camino = { km: r.distance / 1000, minutos: Math.round(r.duration / 60), linea: r.geometry.coordinates }
  guardar('aura.caminos', Object.fromEntries([...Object.entries(leer('aura.caminos', {})).slice(-19), [clave(a, b), camino]]))
  return camino
}

export function metros(a, b) {
  const x = (b.lng - a.lng) * Math.cos((a.lat * Math.PI) / 180) * 111320, y = (b.lat - a.lat) * 110540
  return Math.hypot(x, y)
}

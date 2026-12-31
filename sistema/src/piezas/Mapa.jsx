import 'maplibre-gl/dist/maplibre-gl.css'
import { Maximize2, Minimize2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useConexion } from '../App.jsx'
import { ESTILO, metros } from '../servicios-mapa.js'

const ASUNCION = [-57.58, -25.3]
const VACIO = { type: 'FeatureCollection', features: [] }
const conCamino = (estilo) => ({
  ...estilo,
  sources: { ...estilo.sources, camino: { type: 'geojson', data: VACIO } },
  layers: [...estilo.layers,
    { id: 'camino-borde', type: 'line', source: 'camino', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#fff', 'line-width': 9 } },
    { id: 'camino', type: 'line', source: 'camino', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#1f6feb', 'line-width': 5 } }],
})
// Sin internet: fondo liso. Los puntos se marcan igual.
const LISO = conCamino({ version: 8, sources: {}, layers: [{ id: 'fondo', type: 'background', paint: { 'background-color': '#efe9dd' } }] })

const CASA = '<path d="M11.5 19.5 18 14l6.5 5.5V26a1 1 0 0 1-1 1h-3.7v-4.6h-3.6V27h-3.7a1 1 0 0 1-1-1z" fill="#fff"/>'
const FERIA = '<path d="M11.5 14h13l1.6 4.4c0 1.3-1 2.2-2.2 2.2s-2-.9-2-1.8c0 .9-.9 1.8-2 1.8h-3.8c-1.1 0-2-.9-2-1.8 0 .9-.8 1.8-2 1.8s-2.2-.9-2.2-2.2zM12.5 21.8h11V27h-11z" fill="#fff"/>'
function alfiler(texto, color, dibujo) {
  const d = document.createElement('div')
  d.className = 'alfiler'
  d.innerHTML = `<svg width="46" height="58" viewBox="0 0 36 46" aria-hidden="true"><ellipse cx="18" cy="43.6" rx="6" ry="2" fill="#0004"/><path d="M18 1.5C8.9 1.5 1.8 8.6 1.8 17.6c0 11.6 14 24 15.4 25.4a1.2 1.2 0 0 0 1.6 0C20.200 41.600 34.200 29.200 34.200 17.600 34.200 8.600 27.100 1.500 18 1.500z" fill="${color}" stroke="#fff" stroke-width="2"/>${dibujo}</svg><span style="background:${color}">${texto}</span>`
  return d
}
const punto = (p) => (p?.lat == null ? null : [p.lng, p.lat])
const redondo = ({ lng, lat }) => ({ lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) })

// alMarcar(punto, cual): cual es 'salida' o 'feria'. Al tocar se mueve el punto "activo"; cada punto también se arrastra.
// alVer(zona): lo que se ve, para el buscador. alCerca(nombres): lugares con nombre al lado del punto activo.
export default function Mapa({ casa, feria, activo = 'salida', camino, alMarcar, alVer, alCerca, className = 'h-64' }) {
  const caja = useRef(null), mapa = useRef(null), gl = useRef(null), marcas = useRef({})
  const vivo = useRef({}); vivo.current = { casa, feria, activo, alMarcar, alVer, alCerca }
  const hayInternet = useConexion()
  const [listo, setListo] = useState(false), [dibujado, setDibujado] = useState(false), [falla, setFalla] = useState(false), [grande, setGrande] = useState(false)
  const ultimoMio = useRef('') // Último punto puesto con el dedo: el mapa no se tiene que mover.

  useEffect(() => {
    let m, chau = false
    Promise.all([import('maplibre-gl'), import('maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url')]).then(([L, w]) => {
      if (chau) return
      L.setWorkerUrl(new URL(w.default, location.href).href)
      gl.current = L
      const { casa: c, feria: f } = vivo.current
      const pts = [punto(c), punto(f)].filter(Boolean)
      m = new L.Map({ container: caja.current, style: LISO, center: pts.at(-1) || ASUNCION, zoom: pts.length ? 14 : 11, maxZoom: 19, dragRotate: false, pitchWithRotate: false, touchPitch: false, attributionControl: { compact: false },
        ...(pts.length === 2 && { bounds: L.LngLatBounds.convert([pts[0], pts[0]]).extend(pts[1]), fitBoundsOptions: { padding: { top: 85, bottom: 40, left: 60, right: 60 }, maxZoom: 15 } }) })
      m.touchZoomRotate.disableRotation()
      m.addControl(new L.NavigationControl({ showCompass: false }), 'top-right')
      m.on('click', (e) => { const v = vivo.current; if (!v.alMarcar) return; const p = redondo(e.lngLat); ultimoMio.current = `${p.lat},${p.lng}`; v.alMarcar(p, v.activo) })
      const ver = () => { const b = m.getBounds(); vivo.current.alVer?.([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()]) }
      m.on('moveend', ver)
      m.on('idle', () => {
        const v = vivo.current, p = v.activo === 'feria' ? v.feria : v.casa
        if (!v.alCerca || p?.lat == null || !m.getSource('openmaptiles')) return
        const cerca = new Map()
        for (const x of m.querySourceFeatures('openmaptiles', { sourceLayer: 'poi' })) {
          const n = x.properties.name, d = x.geometry.type === 'Point' && metros(p, { lng: x.geometry.coordinates[0], lat: x.geometry.coordinates[1] })
          if (n && d !== false && d < 300 && !(cerca.get(n) < d)) cerca.set(n, d)
        }
        v.alCerca([...cerca].sort((a, b) => a[1] - b[1]).slice(0, 4).map(([n]) => n))
      })
      mapa.current = m; ver(); setListo(true)
    }).catch(() => setFalla(true))
    return () => { chau = true; m?.remove(); mapa.current = null }
  }, [])

  // El dibujo se pide aparte: si no hay internet, el mapa sigue funcionando sobre el fondo liso.
  useEffect(() => {
    if (!listo || dibujado || !hayInternet) return
    let chau = false
    const probar = () => fetch(ESTILO).then((r) => { if (!r.ok) throw 0; return r.json() }).then((e) => { if (chau) return; mapa.current.setStyle(conCamino(e), { diff: false }); setDibujado(true) }).catch(() => {})
    probar()
    const reloj = setInterval(probar, 15000)
    return () => { chau = true; clearInterval(reloj) }
  }, [listo, dibujado, hayInternet])

  const [ca, cg, fa, fg] = [casa?.lat, casa?.lng, feria?.lat, feria?.lng]
  useEffect(() => {
    if (!listo) return
    const m = mapa.current
    for (const [k, lat, lng] of [['salida', ca, cg], ['feria', fa, fg]]) {
      let x = marcas.current[k]
      if (lat == null) { x?.remove(); delete marcas.current[k]; continue }
      if (!x || x._map !== m) {
        x = marcas.current[k] = new gl.current.Marker({ element: k === 'feria' ? alfiler('Feria', '#b02a1c', FERIA) : alfiler('Salida', '#151413', CASA), anchor: 'bottom', offset: [0, 3], draggable: !!vivo.current.alMarcar }).setLngLat([lng, lat]).addTo(m)
        x.getElement().setAttribute('data-prueba', `punto-${k}`)
        x.getElement().addEventListener('click', (e) => e.stopPropagation()) // Tocar el marcador no lo mueve.
        x.on('dragend', () => { const p = redondo(x.getLngLat()); ultimoMio.current = `${p.lat},${p.lng}`; vivo.current.alMarcar(p, k) })
      } else x.setLngLat([lng, lat])
    }
  }, [listo, ca, cg, fa, fg])

  // Se acomoda solo cuando el punto vino del buscador o de "Estoy acá". Si se marcó con el dedo, el mapa queda quieto.
  const primera = useRef(true)
  useEffect(() => {
    if (!listo) return
    if (primera.current) { primera.current = false; return }
    const [lat, lng] = activo === 'feria' ? [fa, fg] : [ca, cg]
    if (lat == null || ultimoMio.current === `${lat},${lng}`) return
    mapa.current.jumpTo({ center: [lng, lat], zoom: Math.max(16, mapa.current.getZoom()) })
  }, [listo, ca, cg, fa, fg]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!listo) return
    const m = mapa.current
    const poner = () => m.getSource('camino')?.setData(ca == null || fa == null ? VACIO : { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: camino?.linea || [[cg, ca], [fg, fa]] } })
    poner(); m.on('style.load', poner)
    return () => m.off('style.load', poner)
  }, [listo, dibujado, camino, ca, cg, fa, fg])

  const verTodo = () => mapa.current.fitBounds(gl.current.LngLatBounds.convert([[cg, ca], [cg, ca]]).extend([fg, fa]), { padding: { top: 85, bottom: 40, left: 60, right: 60 }, maxZoom: 16, animate: false })
  return (
    <div className={grande ? 'fixed inset-0 z-40 bg-nude-fondo p-3 flex flex-col' : ''} style={grande ? { paddingTop: 'calc(.75rem + var(--arriba))', paddingBottom: 'calc(.75rem + var(--abajo))' } : undefined}>
      <div className={`relative ${grande ? 'flex-1 min-h-0' : className}`}>
        <div ref={caja} className="mapa w-full h-full rounded-xl border border-nude-linea bg-nude-light overflow-hidden" />
        {listo && <div className="absolute left-2 top-2 flex gap-2">
          {alMarcar && <button type="button" onClick={() => setGrande(!grande)} className="boton bg-white border border-nude-linea px-3 text-sm shadow">{grande ? <Minimize2 size={18} /> : <Maximize2 size={18} />}{grande ? 'Listo' : 'Agrandar'}</button>}
          {ca != null && fa != null && <button type="button" onClick={verTodo} className="boton bg-white border border-nude-linea px-3 text-sm shadow">Ver los dos</button>}
        </div>}
      </div>
      {falla ? <p className="text-sm text-tinta-media mt-1">Este aparato no puede mostrar el mapa. Podés empezar la feria igual.</p>
        : !hayInternet && !dibujado && <p className="text-sm text-tinta-media mt-1">Sin conexión no se ve el dibujo del mapa. El punto igual queda guardado.</p>}
    </div>
  )
}

export function pedirUbicacion() {
  return new Promise((ok, mal) => {
    if (!navigator.geolocation) return mal(new Error('Este aparato no puede dar la ubicación. Tocá el mapa para marcarla.'))
    navigator.geolocation.getCurrentPosition(
      (p) => ok({ lat: Number(p.coords.latitude.toFixed(6)), lng: Number(p.coords.longitude.toFixed(6)) }),
      () => mal(new Error('No se pudo tomar la ubicación. Tocá el mapa para marcarla.')),
      { enableHighAccuracy: true, timeout: 15000 },
    )
  })
}

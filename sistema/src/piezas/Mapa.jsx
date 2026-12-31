import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useEffect, useRef, useState } from 'react'

const icono = (texto, color) => L.divIcon({
  className: '', iconSize: [0, 0],
  html: `<div style="transform:translate(-50%,-100%);width:max-content;text-align:center"><div style="background:${color};color:#fff;font:600 13px Poppins;padding:4px 9px;border-radius:8px">${texto}</div><div style="width:0;margin:auto;border:7px solid transparent;border-top-color:${color};border-bottom:0"></div></div>`,
})
const ASUNCION = [-25.3, -57.58]

// El punto se guarda siempre. El dibujo del mapa necesita internet.
export default function Mapa({ casa, feria, alMarcar, className = 'h-64' }) {
  const caja = useRef(null), mapa = useRef(null), capa = useRef(null), marcar = useRef(alMarcar)
  marcar.current = alMarcar
  const [sinDibujo, setSinDibujo] = useState(!navigator.onLine)

  useEffect(() => {
    const m = L.map(caja.current, { attributionControl: true }).setView(ASUNCION, 11)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' })
      .on('tileerror', () => setSinDibujo(true)).on('tileload', () => setSinDibujo(false)).addTo(m)
    m.on('click', (e) => marcar.current?.({ lat: Number(e.latlng.lat.toFixed(6)), lng: Number(e.latlng.lng.toFixed(6)) }))
    capa.current = L.layerGroup().addTo(m)
    mapa.current = m
    const o = new ResizeObserver(() => m.invalidateSize())
    o.observe(caja.current)
    return () => { o.disconnect(); m.remove() }
  }, [])

  const [ca, cg, fa, fg] = [casa?.lat, casa?.lng, feria?.lat, feria?.lng]
  useEffect(() => {
    capa.current.clearLayers()
    const puntos = []
    if (ca != null) { puntos.push([ca, cg]); L.marker([ca, cg], { icon: icono('Salida', '#151413'), interactive: false }).addTo(capa.current) }
    if (fa != null) { puntos.push([fa, fg]); L.marker([fa, fg], { icon: icono('Feria', '#b02a1c'), interactive: false }).addTo(capa.current) }
    if (puntos.length === 2) { L.polyline(puntos, { color: '#76592b', weight: 4, dashArray: '8 8' }).addTo(capa.current); mapa.current.fitBounds(puntos, { padding: [50, 50], maxZoom: 14, animate: false }) }
    else if (puntos.length) mapa.current.setView(puntos[0], 12, { animate: false })
  }, [ca, cg, fa, fg])

  return (
    <div>
      <div ref={caja} className={`w-full rounded-xl border border-nude-linea bg-nude-light ${className}`} />
      {sinDibujo && <p className="text-sm text-tinta-media mt-1">Sin conexión no se ve el dibujo del mapa. El punto igual queda guardado.</p>}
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

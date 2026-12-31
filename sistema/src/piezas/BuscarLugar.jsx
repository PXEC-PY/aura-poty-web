import { MapPin, Search } from 'lucide-react'
import { useState } from 'react'
import { useConexion } from '../App.jsx'
import { buscarLugar, encendido } from '../servicios-mapa.js'

const RAPIDOS = [['Plazas', 'plaza'], ['Súper', 'supermercado'], ['Tren', 'estación de tren'], ['Iglesias', 'iglesia']]

// Busca al tocar el botón, no mientras se escribe: así lo pide el servicio gratis.
export default function BuscarLugar({ zona, alElegir, para }) {
  const hayInternet = useConexion()
  const [texto, setTexto] = useState(''), [estado, setEstado] = useState(null)
  if (!encendido('buscador')) return null
  async function buscar(q, soloAca) {
    if (!q.trim() || estado === 'buscando') return
    setEstado('buscando')
    try { setEstado({ lista: await buscarLugar(q.trim(), zona.current, soloAca), soloAca }) }
    catch { setEstado({ error: true }) }
  }
  return (
    <div>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); document.activeElement?.blur(); buscar(texto, false) }}>
        <input type="search" enterKeyHint="search" className="campo flex-1 min-w-0" aria-label="Buscar un lugar en el mapa" placeholder="Plaza de Luque, Superseis…" value={texto} disabled={!hayInternet} onChange={(e) => { setTexto(e.target.value); setEstado(null) }} />
        <button type="submit" className="boton-negro shrink-0" disabled={!hayInternet || !texto.trim()}><Search size={18} aria-hidden="true" /> Buscar</button>
      </form>
      {!hayInternet ? <p className="text-sm text-tinta-media mt-1">Para buscar hace falta internet. Sin internet podés marcar tocando el mapa.</p> : (
        <div className="flex flex-wrap items-center gap-2 mt-2"><span className="text-sm text-tinta-media">En lo que se ve del mapa:</span>
          {RAPIDOS.map(([t, q]) => <button type="button" key={t} className="min-h-10 px-3 rounded-full border border-gold-dark bg-white text-sm font-medium" onClick={() => buscar(q, true)}>{t}</button>)}
        </div>)}
      <div role="status" aria-live="polite">
        {estado === 'buscando' && <p className="mt-2">Buscando…</p>}
        {estado?.error && <p className="mt-2 text-alerta">No se pudo buscar ahora. Probá de nuevo o marcá tocando el mapa.</p>}
        {estado?.lista?.length === 0 && <p className="mt-2">{estado.soloAca ? 'No hay ninguno en esta parte del mapa. Movelo o alejalo y probá de nuevo.' : 'No se encontró. Probá con otro nombre, o sumale la ciudad.'}</p>}
      </div>
      {estado?.lista?.length > 0 && (
        <ul className="mt-2 border border-nude-linea rounded-xl bg-white max-h-64 overflow-y-auto" aria-label={`Lugares encontrados para la ${para}`}>
          {estado.lista.map((x) => <li key={x.id} className="border-t border-nude-light first:border-t-0">
            <button type="button" className="w-full text-left flex items-center gap-3 px-3 py-2 min-h-12" onClick={() => { alElegir(x); setEstado(null); setTexto('') }}>
              <MapPin size={20} className="shrink-0 text-gold-tinta" aria-hidden="true" /><span className="min-w-0"><span className="block font-medium leading-tight">{x.nombre}</span><span className="block text-sm text-tinta-media leading-tight">{[x.tipo, x.donde].filter(Boolean).join(' · ')}</span></span>
            </button></li>)}
        </ul>)}
    </div>
  )
}

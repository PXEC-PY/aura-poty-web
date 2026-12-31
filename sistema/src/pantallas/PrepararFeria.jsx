import { Check, MapPin } from 'lucide-react'
import { useState } from 'react'
import toast from 'react-hot-toast'
import { TIPOS_GASTO } from '../datos/nucleo.js'
import { useApp } from '../estado.js'
import { diaLocal, gs, NOMBRE_GASTO } from '../formato.js'
import { Campo, Monto } from '../piezas/basicas.jsx'
import Distancia from '../piezas/Distancia.jsx'
import Mapa, { pedirUbicacion } from '../piezas/Mapa.jsx'

export default function PrepararFeria({ id }) {
  const { ferias, negocio, hacer, ir } = useApp()
  const f = ferias.find((x) => x.id === id)
  const [d, setD] = useState(f || { nombre: '', sale_de: negocio.casa_lugar || 'Casa', lugar: '', lat: null, lng: null, fecha: diaLocal(), hora: '', estimados: {} })
  const [ocupado, setOcupado] = useState(false)
  const poner = (k) => (e) => setD((x) => ({ ...x, [k]: e.target.value }))
  const [casa, setCasa] = useState({ lat: negocio.casa_lat, lng: negocio.casa_lng })
  const [marcando, setMarcando] = useState(casa.lat == null ? 'salida' : 'feria') // Qué se marca al tocar el mapa.
  const marcar = (p) => {
    if (marcando === 'feria') return setD((x) => ({ ...x, ...p }))
    setCasa(p)
    if (d.lat == null) setMarcando('feria')
  }
  const total = TIPOS_GASTO.reduce((s, t) => s + (d.estimados[t] ?? 0), 0)
  const abierta = ferias.find((x) => x.estado === 'abierta')
  const aca = async () => { try { const p = await pedirUbicacion(); marcar(p) } catch (e) { toast.error(e.message) } }

  async function guardar(empezar) {
    if (ocupado) return
    setOcupado(true)
    let nueva
    const ok = await hacer(async (n) => {
      if (casa.lat !== negocio.casa_lat || casa.lng !== negocio.casa_lng) await n.guardarCasa({ lugar: negocio.casa_lugar || d.sale_de, ...casa })
      nueva = await n.guardarFeria({ ...d, estimados: Object.fromEntries(TIPOS_GASTO.map((t) => [t, d.estimados[t] ?? 0])) })
    }, empezar ? null : 'Feria guardada')
    if (ok) setD((x) => ({ ...x, id: nueva }))
    if (ok && !empezar) ir('ferias')
    if (ok && empezar && await hacer((n) => n.empezarFeria(nueva))) ir('modoFeria', { id: nueva })
    setOcupado(false)
  }
  return (
    <div className="max-w-5xl">
      <h1 className="titulo mb-4">Preparar feria</h1>
      <div className="grid md:grid-cols-2 gap-4 items-start">
        <section className="tarjeta p-5 grid gap-4">
          <Campo etiqueta="Nombre de la feria"><input className="campo" value={d.nombre} onChange={poner('nombre')} placeholder="Feria de…" /></Campo>
          <div className="grid grid-cols-2 gap-3">
            <Campo etiqueta="De dónde salís"><input className="campo" value={d.sale_de || ''} onChange={poner('sale_de')} /></Campo>
            <Campo etiqueta="A dónde vas"><input className="campo" value={d.lugar || ''} onChange={poner('lugar')} placeholder="Luque, Areguá…" /></Campo>
            {[['salida', 'Marcar la salida', casa.lat], ['feria', 'Marcar la feria', d.lat]].map(([k, t, lat]) => (
              <button type="button" key={k} aria-pressed={marcando === k} onClick={() => setMarcando(k)}
                className={`min-h-12 px-2 rounded-xl border-2 font-medium flex items-center justify-center gap-2 ${marcando === k ? (k === 'feria' ? 'bg-alerta border-alerta text-white' : 'bg-tinta border-tinta text-white') : 'bg-white border-nude-linea'}`}>
                {lat == null ? <MapPin size={18} aria-hidden="true" /> : <Check size={18} aria-label="Marcada:" />} {t}
              </button>
            ))}
          </div>
          <p className="font-semibold" role="status">{marcando === 'feria' ? 'Tocá en el mapa el lugar de la feria.' : 'Tocá en el mapa el lugar de donde salís. Queda guardado para las próximas.'}</p>
          <Mapa casa={casa} feria={d} alMarcar={marcar} className="h-80" />
          <Distancia casa={casa} feria={d} />
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="boton-claro" onClick={aca}>Estoy acá</button>
            <p className="text-sm text-tinta-media flex-1">Marca el lugar donde estás ahora. El mapa es opcional: podés empezar la feria igual.</p>
          </div>
        </section>
        <div className="grid gap-4">
          <section className="tarjeta p-5">
            <h2 className="font-semibold text-lg mb-3">Cuánto calculás gastar</h2>
            <div className="grid grid-cols-2 gap-3">{TIPOS_GASTO.map((t) => <Campo key={t} etiqueta={NOMBRE_GASTO[t]}><Monto valor={d.estimados[t] || null} alCambiar={(n) => setD((x) => ({ ...x, estimados: { ...x.estimados, [t]: n } }))} /></Campo>)}</div>
            <p className="flex justify-between mt-4 text-lg"><span>Total estimado</span><strong className="tabular-nums">{gs(total)}</strong></p>
          </section>
          <section className="tarjeta p-5 grid grid-cols-2 gap-3">
            <Campo etiqueta="Día"><input type="date" className="campo" value={d.fecha} onChange={poner('fecha')} /></Campo>
            <Campo etiqueta="Hora"><input type="time" className="campo" value={d.hora || ''} onChange={poner('hora')} /></Campo>
          </section>
          <button type="button" className="boton-oro min-h-14 text-lg" disabled={ocupado || !!abierta} onClick={() => guardar(true)}>Empezar la feria</button>
          {abierta && <p className="text-sm">Primero terminá {abierta.nombre}, que sigue abierta.</p>}
          <button type="button" className="boton-claro" disabled={ocupado} onClick={() => guardar(false)}>Guardar para después</button>
        </div>
      </div>
    </div>
  )
}

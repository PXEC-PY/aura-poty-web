import { Check, MapPin } from 'lucide-react'
import { useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { TIPOS_GASTO } from '../datos/nucleo.js'
import { useApp } from '../estado.js'
import { diaLocal, gs, NOMBRE_GASTO } from '../formato.js'
import { ES_WEB } from '../modo.js'
import { Campo, Monto } from '../piezas/basicas.jsx'
import BuscarLugar from '../piezas/BuscarLugar.jsx'
import Distancia, { useCamino } from '../piezas/Distancia.jsx'
import Mapa, { pedirUbicacion } from '../piezas/Mapa.jsx'

export default function PrepararFeria({ id, volver = 'resumenFeria' }) {
  const { ferias, negocio, hacer, ir } = useApp()
  const f = ferias.find((x) => x.id === id)
  const [d, setD] = useState(f || { nombre: '', sale_de: negocio.casa_lugar || 'Casa', lugar: '', lat: null, lng: null, fecha: diaLocal(), hora: '', estimados: {} })
  // Si ya empezó o terminó se corrigen el lugar y los gastos. Las ventas no.
  const hecha = !!f && f.estado !== 'preparada', campo = f?.estado === 'cerrada' ? 'gasto' : 'estimados'
  const [ocupado, setOcupado] = useState(false)
  const poner = (k) => (e) => setD((x) => ({ ...x, [k]: e.target.value }))
  const [casa, setCasa] = useState({ lat: negocio.casa_lat, lng: negocio.casa_lng })
  const [marcando, setMarcando] = useState(casa.lat == null ? 'salida' : 'feria') // Qué se marca al tocar el mapa.
  const zona = useRef(null)
  const [cerca, setCerca] = useState([])
  const camino = useCamino(casa, d)
  const marcar = ({ lat, lng }, cual = marcando) => {
    if (cual === 'feria') { setMarcando('feria'); return setD((x) => ({ ...x, lat, lng })) }
    setCasa({ lat, lng })
    setMarcando(d.lat == null ? 'feria' : 'salida')
  }
  const elegir = (x) => {
    if (marcando === 'feria' && !d.lugar?.trim()) setD((y) => ({ ...y, lugar: [x.nombre, x.ciudad].filter((t, i, l) => t && l.indexOf(t) === i).join(', ').slice(0, 200) }))
    marcar(x)
  }
  const referencia = (n) => setD((x) => ({ ...x, lugar: (x.lugar?.trim() ? `${x.lugar.trim()}, cerca de ${n}` : `Cerca de ${n}`).slice(0, 200) }))
  const sugeridos = marcando === 'feria' ? cerca.filter((n) => !d.lugar?.includes(n)) : []
  const total = TIPOS_GASTO.reduce((s, t) => s + (d[campo][t] ?? 0), 0)
  const abierta = ferias.find((x) => x.estado === 'abierta')
  const aca = async () => { try { const p = await pedirUbicacion(); marcar(p) } catch (e) { toast.error(e.message) } }

  const guardarCasa = async (n) => { if (casa.lat !== negocio.casa_lat || casa.lng !== negocio.casa_lng) await n.guardarCasa({ lugar: negocio.casa_lugar || d.sale_de, ...casa }) }
  async function corregir() {
    if (ocupado) return
    setOcupado(true)
    const g = Object.fromEntries(TIPOS_GASTO.map((t) => [t, d[campo][t] ?? 0]))
    const cambio = TIPOS_GASTO.some((t) => g[t] !== f[campo][t]) || d.personas !== f.personas
    if (await hacer(async (n) => { await guardarCasa(n); await n.corregirFeria(d, cambio ? g : null, d.personas) }, 'Cambios guardados')) ir(volver, { id })
    setOcupado(false)
  }
  async function guardar(empezar) {
    if (ocupado) return
    setOcupado(true)
    let nueva
    const ok = await hacer(async (n) => {
      await guardarCasa(n)
      nueva = await n.guardarFeria({ ...d, estimados: Object.fromEntries(TIPOS_GASTO.map((t) => [t, d.estimados[t] ?? 0])) })
    }, empezar ? null : 'Feria guardada')
    if (ok) setD((x) => ({ ...x, id: nueva }))
    if (ok && !empezar) ir('ferias')
    if (ok && empezar && await hacer((n) => n.empezarFeria(nueva))) ir('modoFeria', { id: nueva })
    setOcupado(false)
  }
  return (
    <div className="max-w-5xl">
      <h1 className="titulo mb-4">{hecha ? 'Editar feria' : 'Preparar feria'}</h1>
      <div className="grid md:grid-cols-2 gap-4 items-start">
        <section className="tarjeta p-5 grid gap-4">
          <Campo etiqueta="Nombre de la feria"><input className="campo" value={d.nombre} onChange={poner('nombre')} placeholder="Feria de…" /></Campo>
          <div className="grid grid-cols-2 gap-3">
            <Campo etiqueta="De dónde salís"><input className="campo" value={d.sale_de || ''} onChange={poner('sale_de')} /></Campo>
            <Campo etiqueta="A dónde vas, con referencia"><input className="campo" maxLength={200} value={d.lugar || ''} onChange={poner('lugar')} placeholder="Plaza de Luque, frente al súper…" /></Campo>
            {[['salida', 'Marcar la salida', casa.lat], ['feria', 'Marcar la feria', d.lat]].map(([k, t, lat]) => (
              <button type="button" key={k} aria-pressed={marcando === k} onClick={() => setMarcando(k)}
                className={`min-h-12 px-2 rounded-xl border-2 font-medium flex items-center justify-center gap-2 ${marcando === k ? (k === 'feria' ? 'bg-alerta border-alerta text-white' : 'bg-tinta border-tinta text-white') : 'bg-white border-nude-linea'}`}>
                {lat == null ? <MapPin size={18} aria-hidden="true" /> : <Check size={18} aria-label="Marcada:" />} {t}
              </button>
            ))}
          </div>
          <p className="font-semibold min-h-12" role="status">{marcando === 'feria' ? 'Buscá el lugar de la feria o tocalo en el mapa.' : 'Buscá el lugar de donde salís o tocalo en el mapa. Queda guardado para las próximas.'}</p>
          <BuscarLugar zona={zona} alElegir={elegir} para={marcando} />
          <Mapa casa={casa} feria={d} activo={marcando} camino={camino} alMarcar={marcar} alVer={(z) => { zona.current = z }} alCerca={setCerca} className="h-[26rem]" />
          {(casa.lat != null || d.lat != null) && <p className="text-sm text-tinta-media -mt-2">¿No quedó justo? Mantené el dedo sobre el marcador y arrastralo.</p>}
          {sugeridos.length > 0 && <div className="flex flex-wrap items-center gap-2"><span className="text-sm">Poner de referencia:</span>{sugeridos.map((n) => <button type="button" key={n} className="min-h-10 px-3 rounded-full border border-gold-dark bg-white text-sm font-medium" onClick={() => referencia(n)}>{n}</button>)}</div>}
          <Distancia casa={casa} feria={d} camino={camino} />
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="boton-claro" onClick={aca}>Estoy acá</button>
            <p className="text-sm text-tinta-media flex-1">Marca el lugar donde estás ahora. {hecha ? 'Si no hay internet, el mapa se completa después.' : 'El mapa es opcional: podés empezar la feria igual.'}</p>
          </div>
        </section>
        <div className="grid gap-4">
          <section className="tarjeta p-5">
            <h2 className="font-semibold text-lg mb-3">{campo === 'gasto' ? 'Cuánto se gastó' : 'Cuánto calculás gastar'}</h2>
            <div className="grid grid-cols-2 gap-3">{TIPOS_GASTO.map((t) => <Campo key={t} etiqueta={NOMBRE_GASTO[t]}><Monto valor={d[campo][t] || null} alCambiar={(n) => setD((x) => ({ ...x, [campo]: { ...x[campo], [t]: n } }))} /></Campo>)}</div>
            <p className="flex justify-between mt-4 text-lg"><span>{campo === 'gasto' ? 'Total' : 'Total estimado'}</span><strong className="tabular-nums">{gs(total)}</strong></p>
            {campo === 'gasto' && <Campo etiqueta="Personas que se acercaron (opcional)" className="mt-4"><Monto valor={d.personas} alCambiar={(n) => setD((x) => ({ ...x, personas: n }))} /></Campo>}
          </section>
          <section className="tarjeta p-5 grid grid-cols-2 gap-3">
            <Campo etiqueta="Día"><input type="date" className="campo" value={d.fecha} onChange={poner('fecha')} /></Campo>
            <Campo etiqueta="Hora"><input type="time" className="campo" value={d.hora || ''} onChange={poner('hora')} /></Campo>
          </section>
          {hecha ? <>
            <button type="button" className="boton-oro min-h-14 text-lg" disabled={ocupado} onClick={corregir}>Guardar cambios</button>
            <button type="button" className="boton-claro" onClick={() => ir(volver, { id })}>Cancelar</button>
            <p className="text-sm">{ES_WEB ? 'Las ventas de la feria no cambian.' : 'Las ventas de la feria no cambian. El cambio queda en la tablet y sale al sincronizar.'}</p>
          </> : <>{ES_WEB
            ? <><button type="button" className="boton-oro min-h-14 text-lg" disabled={ocupado} onClick={() => guardar(false)}>Guardar feria</button><p className="text-sm">La feria se empieza en la tablet. Antes de salir, tocá Sincronizar en la tablet para que aparezca.</p></>
            : <button type="button" className="boton-oro min-h-14 text-lg" disabled={ocupado || !!abierta} onClick={() => guardar(true)}>Empezar la feria</button>}
          {!ES_WEB && abierta && <p className="text-sm">Primero terminá {abierta.nombre}, que sigue abierta.</p>}
          {!ES_WEB && <button type="button" className="boton-claro" disabled={ocupado} onClick={() => guardar(false)}>Guardar para después</button>}</>}
        </div>
      </div>
    </div>
  )
}

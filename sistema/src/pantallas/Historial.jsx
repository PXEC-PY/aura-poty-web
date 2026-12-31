import { ChevronDown, Download, Pencil } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { BotonSincronizar, useConexion } from '../App.jsx'
import { planilla } from '../datos/historial.js'
import { compartirPlanilla, EN_TABLETA } from '../datos/tableta.js'
import { useApp, usePuedeCargar } from '../estado.js'
import { diaLocal, fecha, fechaHora, gs } from '../formato.js'
import { ES_WEB } from '../modo.js'
import { Vacio } from '../piezas/basicas.jsx'
import Vendidos, { comoPago } from '../piezas/Vendidos.jsx'

const cuantos = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`
const sumar = (l) => l.reduce((s, v) => (v.anulada_en || v.borrada ? s : { total: s.total + v.total, efectivo: s.efectivo + v.efectivo, transferencia: s.transferencia + v.transferencia }), { total: 0, efectivo: 0, transferencia: 0 })
const Plata = ({ de }) => <span className="block text-sm text-tinta-media">Efectivo {gs(de.efectivo)}, transferencia {gs(de.transferencia)}</span>

// Todo lo que se cargó, sincronizado o no, y cada vez que se tocó Sincronizar. Las ventas no se tocan; de una feria se pueden corregir el lugar y los gastos.
export default function Historial() {
  const { nucleo, sinc, productos, ferias, sincronizando, pendientes, porMandar, conexion } = useApp()
  const ir = useApp((s) => s.ir)
  const puede = usePuedeCargar()
  const hayInternet = useConexion()
  const [ver, setVer] = useState('ventas')
  const [solo, setSolo] = useState(false)
  const [ventas, setVentas] = useState(null)
  const [veces, setVeces] = useState(null)
  const [cuantas, setCuantas] = useState(30)
  useEffect(() => {
    let vivo = true
    Promise.all([nucleo.todasLasVentas(), sinc.historial.lista(200)]).then(([v, h]) => { if (vivo) { setVentas(v); setVeces(h) } })
    return () => { vivo = false }
  }, [nucleo, sinc, productos, ferias, sincronizando])

  const grupos = useMemo(() => {
    const m = new Map()
    for (const v of ventas || []) {
      if (solo && v.sincronizado) continue
      const dia = diaLocal(new Date(v.creado_en)), k = v.feria_id || dia
      if (!m.has(k)) m.set(k, { k, titulo: v.feria || 'Ventas fuera de ferias', dia, ventas: [] })
      m.get(k).ventas.push(v)
    }
    // Las ferias van con su día, también las que todavía no tienen ventas.
    for (const f of ferias) {
      if (!m.has(f.id) && !(solo && f.sincronizado)) m.set(f.id, { k: f.id, titulo: f.nombre, ventas: [] })
      if (m.has(f.id)) Object.assign(m.get(f.id), { feria: f, titulo: f.nombre, dia: f.fecha })
    }
    return [...m.values()].sort((a, b) => b.dia.localeCompare(a.dia))
  }, [ventas, ferias, solo])
  const faltan = (ventas || []).filter((v) => !v.sincronizado)

  async function copia() {
    try {
      const nombre = `Ventas Aura Poty ${diaLocal()}`
      const blob = new Blob([planilla(ventas, fechaHora)], { type: 'text/csv' })
      if (EN_TABLETA) return await compartirPlanilla(nombre, blob)
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `${nombre}.csv`
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 60000)
    } catch (e) { toast.error(e.message) }
  }
  if (!ventas) return <><h1 className="titulo mb-4">Historial</h1><p role="status">Buscando…</p></>
  return (
    <div className="max-w-5xl">
      <header className="flex flex-wrap items-center justify-between gap-3 mb-4"><h1 className="titulo">Historial</h1>
        <button type="button" className="boton-claro" disabled={!ventas.length} onClick={copia}><Download size={20} /> Guardar una copia</button></header>
      <div className={`rounded-xl p-4 mb-4 flex flex-wrap items-center justify-between gap-3 ${pendientes || porMandar ? 'border-2 border-gold bg-nude-light' : 'bg-nude-light'}`} role="status" data-prueba="estado">
        <p><strong className="block text-lg">{pendientes ? `${cuantos(pendientes, 'venta falta', 'ventas faltan')} sincronizar: ${gs(sumar(faltan).total)}` : porMandar && conexion ? 'Hay cambios sin sincronizar' : pendientes === 0 && conexion ? 'Todo está en el servidor' : 'Este aparato todavía no se conectó con el servidor'}</strong>
          {pendientes || porMandar ? 'Todo está guardado en este aparato y no se pierde aunque falle la conexión.' : 'Lo que cargues aparece acá en el momento, aunque no haya internet.'}</p>
        {!ES_WEB && hayInternet && <BotonSincronizar />}
      </div>
      <div className="grid grid-cols-2 gap-2 mb-4 max-w-xl">
        {[['ventas', 'Ventas'], ['veces', 'Sincronizaciones']].map(([k, t]) => <button type="button" key={k} aria-pressed={ver === k} onClick={() => setVer(k)} className={`min-h-12 rounded-xl border-2 font-medium ${ver === k ? 'border-gold-tinta bg-nude-light' : 'border-nude-linea bg-white'}`}>{t}</button>)}
      </div>
      {ver === 'ventas' ? <>
        {(faltan.length > 0 || ferias.some((f) => !f.sincronizado) || solo) && <label className="flex items-center gap-3 min-h-11 mb-2"><input type="checkbox" className="w-6 h-6 accent-gold-tinta" checked={solo} onChange={(e) => setSolo(e.target.checked)} /> Ver solo lo que falta sincronizar</label>}
        {!grupos.length && <div className="tarjeta"><Vacio>{solo ? 'No falta nada.' : 'Todavía no hay ventas.'}</Vacio></div>}
        <div className="grid gap-3">{grupos.slice(0, cuantas).map((g) => {
          const t = sumar(g.ventas), n = g.ventas.filter((v) => !v.sincronizado).length, hechas = g.ventas.filter((v) => !v.anulada_en).length
          return <Pliegue key={g.k} titulo={g.titulo} aviso={n > 0 ? `${n} sin sincronizar` : g.feria && !g.feria.sincronizado && 'Cambios sin sincronizar'} sub={<>{fecha(g.dia)}, {cuantos(hechas, 'venta', 'ventas')}{hechas < g.ventas.length && ` y ${cuantos(g.ventas.length - hechas, 'borrada', 'borradas')}`}<Plata de={t} /></>} monto={t.total}>
            {g.feria && <div className="flex flex-wrap items-center gap-3 pt-3">
              <p className="flex-1 min-w-48">{g.feria.lugar || (g.feria.lat == null ? 'Falta el lugar' : 'Marcada en el mapa')}. Gastos: {gs(g.feria.totalGastos)}{!g.feria.gastos_confirmados && ' (estimados)'}</p>
              {puede && <button type="button" className="boton-claro" onClick={() => ir('prepararFeria', { id: g.feria.id, volver: 'historial' })}><Pencil size={18} /> Editar feria</button>}
            </div>}
            <Vendidos ventas={g.ventas} soloVer estado />
          </Pliegue>
        })}</div>
        {grupos.length > cuantas && <button type="button" className="boton-claro w-full mt-3" onClick={() => setCuantas((x) => x + 30)}>Ver más</button>}
      </> : <>
        {!veces.length && <div className="tarjeta"><Vacio>Todavía no hay registros. Desde ahora, cada vez que se sincronice queda anotado acá.</Vacio></div>}
        <div className="grid gap-3">{veces.map((r) => <Vez key={r.id} r={r.estado === 'curso' && !sincronizando ? { ...r, estado: 'cortada' } : r} />)}</div>
      </>}
    </div>
  )
}

function Pliegue({ titulo, sub, monto, aviso, mal, children }) {
  const [abierto, setAbierto] = useState(false)
  return (
    <section className="tarjeta" data-prueba="grupo">
      <button type="button" aria-expanded={abierto} className="w-full text-left p-4 flex flex-wrap items-center gap-x-4 gap-y-1" onClick={() => setAbierto(!abierto)}>
        <span className="flex-1 min-w-48"><strong className="text-lg">{titulo}</strong> {aviso && <span className="inline-block rounded-full bg-gold px-2.5 py-0.5 text-sm font-medium">{aviso}</span>}<span className={`block ${mal ? 'text-alerta' : 'text-tinta-media'}`}>{sub}</span></span>
        {monto !== undefined && <strong className="tabular-nums text-lg">{gs(monto)}</strong>}
        <ChevronDown className={`shrink-0 transition-transform ${abierto ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {abierto && <div className="px-4 pb-4 border-t border-nude-light">{children}</div>}
    </section>
  )
}

const TIPO = { inicial: 'carga inicial', compra: 'mercadería', ajuste: 'corrección' }
const ESTADO = { preparada: 'preparada', abierta: 'abierta', cerrada: 'terminada' }
function Vez({ r }) {
  const d = r.detalle, t = sumar(d.ventas)
  const resumen = [d.ventas.length && cuantos(d.ventas.length, 'venta', 'ventas'), d.ferias.length && cuantos(d.ferias.length, 'feria', 'ferias'), d.productos.length && cuantos(d.productos.length, 'producto', 'productos'),
    d.stock.length && cuantos(d.stock.length, 'cambio de stock', 'cambios de stock'), d.ofertas && cuantos(d.ofertas, 'cambio de ofertas', 'cambios de ofertas')].filter(Boolean).join(', ')
  const como = r.estado === 'bien' ? 'Se sincronizó bien' : r.estado === 'curso' ? 'Sincronizando…' : r.estado === 'cortada' ? 'Se cortó a la mitad' : 'No se pudo terminar'
  return (
    <Pliegue titulo={fechaHora(r.empezo_en)} mal={!['bien', 'curso'].includes(r.estado)} monto={d.ventas.length ? t.total : undefined}
      sub={<>{como}{r.aparato ? `, ${r.aparato} (${r.usuario})` : ', este aparato'}<span className="block text-sm text-tinta-media">{resumen || 'No había nada nuevo para mandar'}</span>{d.ventas.length > 0 && <Plata de={t} />}</>}>
      {r.estado !== 'bien' && r.estado !== 'curso' && <p className="pt-3">{r.mensaje ? `${r.mensaje} ` : ''}Lo que faltó quedó guardado para la siguiente.</p>}
      {d.ventas.length > 0 && <ul>{d.ventas.map((v) => <li key={v.id} className={`linea ${v.borrada ? 'text-tinta-suave' : ''}`}><span className="flex-1 min-w-0"><span className={v.borrada ? 'line-through' : ''}>{v.items.map((i) => `${i.cantidad} x ${i.nombre}`).join(', ')}</span>
        <span className="block text-sm text-tinta-media">{fechaHora(v.creado_en)}. {v.feria || 'Fuera de ferias'}. {v.borrada ? 'Borrada' : comoPago(v)}</span></span><strong className="tabular-nums whitespace-nowrap">{gs(v.total)}</strong></li>)}</ul>}
      {d.ferias.length > 0 && <p className="pt-3"><strong>Ferias:</strong> {d.ferias.map((f) => `${f.nombre} (${ESTADO[f.estado]})`).join(', ')}</p>}
      {d.productos.length > 0 && <p className="pt-3"><strong>Productos cargados o cambiados:</strong> {d.productos.join(', ')}</p>}
      {d.stock.length > 0 && <p className="pt-3"><strong>Stock:</strong> {d.stock.map((m) => `${m.nombre} ${m.cantidad > 0 ? '+' : '−'}${Math.abs(m.cantidad)} (${TIPO[m.tipo] || m.tipo})`).join(', ')}</p>}
      {!resumen && <p className="pt-3">Se trajo lo nuevo del servidor.</p>}
    </Pliegue>
  )
}

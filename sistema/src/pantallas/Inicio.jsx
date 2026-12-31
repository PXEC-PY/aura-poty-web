import { ChevronLeft, ChevronRight, Zap } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { BotonSincronizar, useConexion } from '../App.jsx'
import { avisos } from '../datos/nucleo.js'
import { useApp } from '../estado.js'
import { gs, MESES, periodoMes } from '../formato.js'
import { ES_WEB } from '../modo.js'
import { Foto, Vacio } from '../piezas/basicas.jsx'
import { MINIMO, seVen } from '../datos/relampago.js'
import Choques from '../piezas/Choques.jsx'

export default function Inicio() {
  const { nucleo, rol, productos, ferias, ir, sincronizando } = useApp()
  const hayInternet = useConexion()
  const hoy = new Date()
  const [mes, setMes] = useState([hoy.getFullYear(), hoy.getMonth()])
  const [d, setD] = useState(null)
  useEffect(() => {
    let vivo = true
    const p = periodoMes(...mes)
    Promise.all([nucleo.resumen(p), nucleo.ranking(p)]).then(([r, k]) => { if (vivo) setD({ ...r, ranking: k.slice(0, 5) }) })
    return () => { vivo = false }
  }, [nucleo, mes, productos, ferias])
  const a = useMemo(() => avisos(productos), [productos])
  const mover = (n) => { const x = new Date(mes[0], mes[1] + n, 1); setMes([x.getFullYear(), x.getMonth()]) }

  if (!productos.length && ES_WEB && sincronizando) return <p className="tarjeta p-8 max-w-xl" role="status">Buscando tus datos…</p>
  if (!productos.length && ES_WEB) return <section className="tarjeta p-8 max-w-xl"><h1 className="titulo mb-2">Todavía no hay datos</h1><p className="mb-5">Van a aparecer cuando la tablet sincronice o cuando un administrador cargue productos.</p><BotonSincronizar /></section>
  if (!productos.length) return (
    <section className="tarjeta p-8 max-w-xl">
      <h1 className="titulo mb-2">Empecemos</h1>
      <p className="mb-5">Todavía no hay productos. Podés cargar el primero, o usar datos de prueba inventados para recorrer el sistema.</p>
      <div className="flex flex-wrap gap-3">
        <button type="button" className="boton-oro" onClick={() => ir('productos', { nuevo: true })}>Cargar un producto</button>
        <button type="button" className="boton-claro" onClick={() => ir('ajustes')}>Usar datos de prueba</button>
      </div>
    </section>
  )

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-1">
          <button type="button" aria-label="Mes anterior" className="p-3 rounded-lg hover:bg-nude-light" onClick={() => mover(-1)}><ChevronLeft /></button>
          <h1 className="titulo min-w-52 text-center">{MESES[mes[1]]} {mes[0]}</h1>
          <button type="button" aria-label="Mes siguiente" className="p-3 rounded-lg hover:bg-nude-light disabled:opacity-30" disabled={mes[0] === hoy.getFullYear() && mes[1] === hoy.getMonth()} onClick={() => mover(1)}><ChevronRight /></button>
        </div>
        {hayInternet && <BotonSincronizar />}
      </header>
      {rol === 'admin' && <><Choques /><PocasOfertas /></>}
      {d && (
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 mb-4">
          <Dato t="Ventas" n={d.ventas} sub={`${d.unidades} ${d.unidades === 1 ? 'producto' : 'productos'}`} />
          <Dato t="Cobrado en efectivo" n={d.efectivo} sub="del total de ventas" />
          <Dato t="Cobrado por transferencia" n={d.transferencia} sub="del total de ventas" />
          <Dato t="Costo de productos" n={d.costo} />
          <Dato t="Gastos de ferias" n={d.gastos} />
          <Dato t="Ganancia" n={d.ganancia} sub="ventas menos costo y gastos" fuerte />
        </div>
      )}
      <div className="grid md:grid-cols-2 gap-4 items-start">
        <section className="tarjeta p-5">
          <h2 className="font-semibold text-lg mb-2">Lo más vendido</h2>
          {d && !d.ranking.length && <Vacio>No hubo ventas este mes.</Vacio>}
          {d?.ranking.map((p) => (
            <div key={p.id} className="linea"><Foto producto={p} className="w-12 h-12 rounded-lg" /><span className="flex-1">{p.nombre}</span><strong className="whitespace-nowrap">{p.unidades} unid.</strong></div>
          ))}
        </section>
        <section className="tarjeta p-5">
          <h2 className="font-semibold text-lg mb-2">Avisos</h2>
          {!a.reponer.length && !a.quietos.length && <Vacio>Todo en orden.</Vacio>}
          {a.reponer.length > 0 && <h3 className="text-sm font-medium text-tinta-media mt-2">Para reponer</h3>}
          {a.reponer.map((p) => <Aviso key={p.id} p={p} ir={ir}><strong className="text-alerta whitespace-nowrap">{p.stock > 0 ? `Quedan ${p.stock}` : 'Sin stock'}</strong></Aviso>)}
          {a.quietos.length > 0 && <h3 className="text-sm font-medium text-tinta-media mt-4">Hace tiempo que no se venden</h3>}
          {a.quietos.map((p) => <Aviso key={p.id} p={p} ir={ir} sub={`Costó ${gs(p.costo)}, se vende a ${gs(p.precio)}`}><strong className="text-gold-tinta whitespace-nowrap">{p.dias} días</strong></Aviso>)}
        </section>
      </div>
    </>
  )
}

// Avisa a la dueña cuando quedan pocas ofertas relámpago en la web.
function PocasOfertas() {
  const { productos, ir, panel: datos } = useApp()
  if (!datos.ofertas) return null
  const hay = seVen(datos.ofertas, productos).length
  if (hay >= MINIMO) return null
  return (
    <button type="button" className="w-full text-left tarjeta p-4 mb-4 flex items-center gap-3 border-2 !border-gold" onClick={() => ir('ofertas')}>
      <Zap className="text-gold-tinta shrink-0" /><span className="flex-1"><strong className="block">{hay === 0 ? 'No hay ofertas relámpago en la web' : hay === 1 ? 'Queda 1 oferta relámpago en la web' : `Quedan ${hay} ofertas relámpago en la web`}</strong>Ya preparamos las próximas, solo falta tu OK.</span><ChevronRight className="shrink-0" />
    </button>
  )
}

const Dato = ({ t, n, sub, fuerte }) => (
  <div className={`rounded-2xl border p-4 ${fuerte ? (n < 0 ? 'bg-alerta border-alerta text-white' : 'bg-sage-tinta border-sage-tinta text-white') : 'bg-white border-nude-linea'}`}>
    <p className="text-sm">{t}</p><p className="text-xl lg:text-2xl font-semibold whitespace-nowrap tabular-nums">{gs(n)}</p>{sub && <p className="text-sm">{sub}</p>}
  </div>
)
const Aviso = ({ p, ir, sub, children }) => (
  <button type="button" className="linea w-full text-left" onClick={() => ir('productos', { ver: p.id })}>
    <Foto producto={p} className="w-12 h-12 rounded-lg" /><span className="flex-1">{p.nombre}{sub && <span className="block text-sm text-tinta-media">{sub}</span>}</span>{children}
  </button>
)

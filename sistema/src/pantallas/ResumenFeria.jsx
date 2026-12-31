import { Pencil } from 'lucide-react'
import { useEffect, useState } from 'react'
import { TIPOS_GASTO } from '../datos/nucleo.js'
import { useApp, usePuedeCargar } from '../estado.js'
import { BotonSincronizar, useConexion } from '../App.jsx'
import { fecha, gs, NOMBRE_GASTO } from '../formato.js'
import { Campo, Foto, Monto, Vacio, Ventana } from '../piezas/basicas.jsx'
import Distancia, { useCamino } from '../piezas/Distancia.jsx'
import Mapa from '../piezas/Mapa.jsx'
import Vendidos from '../piezas/Vendidos.jsx'

export function veredicto(f) {
  const fijo = f.gasto.stand + f.gasto.combustible
  if (f.estado === 'preparada') return 'Esta feria todavía no empezó. Los gastos son los estimados.'
  if (f.estado === 'abierta') return `La feria sigue abierta. Hasta la última sincronización se vendieron ${f.unidades} productos.`
  if (!f.ventas) return 'No hubo ventas en esta feria.'
  if (f.ganancia > 0) return `Valió la pena: la mesa y el combustible costaron ${gs(fijo)} y quedaron ${gs(f.ganancia)}.`
  if (f.gananciaProductos >= fijo) return `Los productos pagaron la mesa y el combustible (${gs(fijo)}), pero con la comida y otros gastos no quedó ganancia.`
  return `No valió la pena: los productos dejaron ${gs(f.gananciaProductos)} y la mesa y el combustible costaron ${gs(fijo)}.`
}

export default function ResumenFeria({ id, cargarGastos }) {
  const { nucleo, negocio, ir, sincronizando, avance } = useApp()
  const puede = usePuedeCargar()
  const hayInternet = useConexion()
  const f = useApp((s) => s.ferias.find((x) => x.id === id))
  const [ventas, setVentas] = useState(null)
  const [gastos, setGastos] = useState(!!cargarGastos)
  const [recordar, setRecordar] = useState(!!cargarGastos)
  useEffect(() => { nucleo.ventasDeFeria(id).then(setVentas) }, [nucleo, id])
  const casa = { lat: negocio.casa_lat, lng: negocio.casa_lng }
  const camino = useCamino(casa, f)
  const productos = new Map()
  for (const v of ventas || []) if (!v.anulada_en) for (const i of v.items) {
    const x = productos.get(i.producto_id) || { ...i, cantidad: 0, total: 0 }
    productos.set(i.producto_id, { ...x, cantidad: x.cantidad + i.cantidad, total: x.total + i.cantidad * i.precio })
  }
  return (
    <div className="max-w-6xl">
      <header className="flex flex-wrap items-end justify-between gap-3 mb-4">
        <div><h1 className="titulo">{f.nombre}</h1><p className="text-tinta-media">{fecha(f.fecha)}{f.hora && `, ${f.hora}`}{f.lugar && ` · de ${f.sale_de || 'casa'} a ${f.lugar}`}</p></div>
        {puede && f.estado !== 'preparada' && <button type="button" className="boton-claro ml-auto" onClick={() => ir('prepararFeria', { id })}><Pencil size={18} /> Editar feria</button>}
        <button type="button" className="boton-claro" onClick={() => ir('ferias')}>Ver todas las ferias</button>
      </header>
      <p className="bg-nude-light border border-gold rounded-2xl p-4 mb-4 text-lg font-medium" data-prueba="veredicto">{veredicto(f)}</p>
      {!f.gastos_confirmados && <p className="mb-4">Los gastos todavía son los estimados. {puede && f.estado === 'cerrada' && <button type="button" className="underline font-semibold p-2" onClick={() => setGastos(true)}>Cargar lo que se gastó</button>}</p>}
      <div className="grid md:grid-cols-2 gap-4 items-start mb-4">
        <section className="tarjeta p-5">
          <h2 className="font-semibold text-lg mb-1">Cuánto quedó</h2>
          <Linea t="Ventas" n={f.ventas} /><Linea t="Costo de lo vendido" n={-f.costo} />
          <Linea t="Ganancia de los productos" n={f.gananciaProductos} fuerte />
          {['stand', 'combustible', 'comida', 'otros'].map((t) => <Linea key={t} t={NOMBRE_GASTO[t]} n={-f.gasto[t]} sub={f.gastos_confirmados && f.gasto[t] !== f.estimados[t] ? `Se calculó ${gs(f.estimados[t])}` : null} />)}
          <div className={`rounded-xl p-4 mt-3 text-white flex justify-between items-center ${f.ganancia < 0 ? 'bg-alerta' : 'bg-sage-tinta'}`}><span>Ganancia real</span><strong className="text-2xl tabular-nums" data-prueba="ganancia-real">{gs(f.ganancia)}</strong></div>
          {!!f.gastos_confirmados && puede && <button type="button" className="underline p-2 mt-2" onClick={() => setGastos(true)}>Corregir gastos</button>}
        </section>
        <section className="tarjeta p-5">
          <h2 className="font-semibold text-lg mb-1">Cobrado</h2>
          <Linea t="En efectivo" n={f.efectivo} /><Linea t="Por transferencia" n={f.transferencia} />
          <div className="linea"><span>Ventas hechas</span><strong>{f.compras}</strong></div>
          {f.personas !== null && <div className="linea"><span>Personas que se acercaron</span><strong>{f.personas}</strong></div>}
          {f.lat != null && <div className="mt-3"><Mapa casa={casa} feria={f} camino={camino} className="h-64" /><div className="mt-2"><Distancia casa={casa} feria={f} camino={camino} /></div></div>}
        </section>
      </div>
      <section className="tarjeta p-5 mb-4">
        <h2 className="font-semibold text-lg mb-3">Productos vendidos: {f.unidades}</h2>
        {ventas && !productos.size && <Vacio>No se vendió nada.</Vacio>}
        <div className="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-3">
          {[...productos.values()].sort((a, b) => b.cantidad - a.cantidad).map((p) => <figure key={p.producto_id} className="border border-nude-linea rounded-xl overflow-hidden"><Foto producto={p} className="w-full h-24" /><figcaption className="p-2.5 text-sm"><strong className="block">{p.cantidad} x {p.nombre}</strong>{gs(p.total)}</figcaption></figure>)}
        </div>
      </section>
      <details className="tarjeta p-5"><summary className="font-semibold text-lg cursor-pointer">Ver venta por venta</summary><Vendidos ventas={ventas || []} soloVer /></details>
      {recordar && !gastos && !sincronizando && !avance && (
        <Ventana titulo="Feria terminada" alCerrar={() => setRecordar(false)}>
          <p className="text-2xl font-semibold leading-snug mb-3">Al llegar a tu casa, tocá “Sincronizar con el servidor”.</p>
          <p className="mb-5">Todo quedó guardado en esta tablet, aunque la apagues. Hasta que sincronices, no borres la app ni sus datos.</p>
          <div className="grid gap-3">
            <button type="button" className="boton-oro min-h-14 text-lg" onClick={() => setRecordar(false)}>Entendido, sincronizo en casa</button>
            {hayInternet && <BotonSincronizar className="boton-claro min-h-14" alTocar={() => setRecordar(false)} />}
          </div>
        </Ventana>
      )}
      {gastos && <GastosReales f={f} alCerrar={() => setGastos(false)} />}
    </div>
  )
}

const Linea = ({ t, n, sub, fuerte }) => <div className={`linea ${fuerte ? 'font-semibold' : ''}`}><span>{t}{sub && <span className="block text-sm text-tinta-media font-normal">{sub}</span>}</span><span className="tabular-nums whitespace-nowrap font-medium">{gs(n)}</span></div>

function GastosReales({ f, alCerrar }) {
  const hacer = useApp((s) => s.hacer)
  const [g, setG] = useState(f.gasto)
  const [personas, setPersonas] = useState(f.personas)
  return (
    <Ventana titulo="¿Cuánto se gastó de verdad?" alCerrar={alCerrar}>
      <p className="mb-4">Están los montos que calculaste antes. Corregí los que cambiaron.</p>
      <form className="grid grid-cols-2 gap-4" onSubmit={async (e) => { e.preventDefault(); if (await hacer((n) => n.guardarGastosReales(f.id, Object.fromEntries(TIPOS_GASTO.map((t) => [t, g[t] ?? 0])), personas), 'Gastos guardados')) { alCerrar(); } }}>
        {TIPOS_GASTO.map((t) => <Campo key={t} etiqueta={NOMBRE_GASTO[t]}><Monto valor={g[t]} alCambiar={(n) => setG({ ...g, [t]: n })} /></Campo>)}
        <Campo etiqueta="Personas que se acercaron (opcional)" className="col-span-2"><Monto valor={personas} alCambiar={setPersonas} /></Campo>
        <button type="button" className="boton-claro" onClick={alCerrar}>Más tarde</button><button type="submit" className="boton-oro">Guardar gastos</button>
      </form>
    </Ventana>
  )
}

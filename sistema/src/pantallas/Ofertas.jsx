import { Check, Plus, Trash2, Truck, X } from 'lucide-react'
import { useState } from 'react'
import toast from 'react-hot-toast'
import { DIAS, IDEAL, MINIMO, seVen, sugerencias, vigente } from '../datos/relampago.js'
import { accionPanel, useApp } from '../estado.js'
import { fechaHora, gs } from '../formato.js'
import { ES_WEB } from '../modo.js'
import { Campo, Foto, Monto, Vacio, Ventana } from '../piezas/basicas.jsx'

const enDias = (n) => new Date(Date.now() + n * 86400000).toISOString()
const dia = (iso) => iso.slice(0, 10)
const Espera = () => <span className="inline-block rounded-full bg-gold px-2.5 py-0.5 text-sm font-medium">Sale al sincronizar</span>

// Ofertas relámpago de la web pública (aurapoty.com). El sistema las propone y un administrador las acepta.
// En la tablet se maneja igual, sin internet: queda guardado y se publica al sincronizar. En las ferias no se usan.
export default function Ofertas() {
  const { productos, hacer, panel, rol } = useApp()
  const [ocupado, setOcupado] = useState(false)
  const [crear, setCrear] = useState(false)

  async function mandar(...x) {
    setOcupado(true)
    const ok = await accionPanel(...x)
    setOcupado(false)
    return ok
  }
  if (rol !== 'admin' || !panel.ofertas) return (
    <><h1 className="titulo mb-4">Ofertas relámpago</h1>
      <p className="tarjeta p-6 max-w-xl">{rol && rol !== 'admin' ? 'Las ofertas las maneja un administrador.' : ES_WEB ? 'Buscando…' : 'Conectate con tu usuario de administrador y sincronizá una vez. Después vas a poder manejar las ofertas también sin internet.'}</p></>
  )
  const activas = seVen(panel.ofertas, productos).length
  const propuestas = sugerencias(productos, panel.ofertas, panel.no)
  const sinCosto = propuestas.filter((p) => !p.sugerido.precio).length
  return (
    <div className="max-w-5xl">
      <header className="flex flex-wrap items-center justify-between gap-3 mb-4"><h1 className="titulo">Ofertas relámpago</h1>
        <button type="button" className="boton-oro" onClick={() => setCrear(true)}><Plus size={20} /> Crear una oferta</button></header>
      <p className={`rounded-xl p-4 mb-5 ${activas < MINIMO ? 'bg-alerta text-white' : 'bg-nude-light'}`} role="status" data-prueba="activas">
        <strong className="block text-lg">{ES_WEB ? (activas === 1 ? 'Hay 1 oferta en la web' : `Hay ${activas} ofertas en la web`) : (activas === 1 ? 'Hay 1 oferta para la web' : `Hay ${activas} ofertas para la web`)}</strong>
        {activas < MINIMO ? `Tiene que haber ${MINIMO} como mínimo. Aceptá ${MINIMO - activas} más de las de abajo o creá una.` : `Lo ideal es tener entre 5 y ${IDEAL}.`}
      </p>

      <section className="tarjeta p-5 mb-4">
        <h2 className="font-semibold text-lg mb-1">Las más convenientes para hoy</h2>
        <p className="text-sm text-tinta-media mb-3">Son los que tienen más stock y hace más tiempo que no se venden. Duran {DIAS} días. Nada se publica hasta que toques Aceptar.{sinCosto > 0 && ' Donde falta el costo, cargalo primero: con eso se calcula un precio sin perder plata.'}</p>
        {!propuestas.length && <Vacio>{activas >= IDEAL ? 'Ya hay suficientes ofertas.' : 'No hay más productos para proponer por ahora.'}</Vacio>}
        <ul className="grid gap-3">{propuestas.map((p) => <Propuesta key={`${p.id}-${p.costo}`} p={p} ocupado={ocupado}
          alAceptar={(precio) => mandar('oferta_guardar', { producto_id: p.id, precio, dias: DIAS }, ES_WEB ? `${p.nombre} ya está en oferta` : 'Oferta aceptada')}
          alRechazar={() => mandar('oferta_no', { producto_id: p.id }, 'Listo, no se propone por 14 días')}
          alCosto={(costo) => hacer((n) => n.guardarProducto({ ...productos.find((x) => x.id === p.id), costo }), 'Costo guardado')} />)}</ul>
      </section>

      <section className="tarjeta p-5 mb-4">
        <h2 className="font-semibold text-lg mb-1">Publicadas</h2>
        {!panel.ofertas.length && <Vacio>Todavía no hay ofertas.</Vacio>}
        <ul>{panel.ofertas.map((o) => {
          const p = productos.find((x) => x.id === o.producto_id), vence = vigente(o)
          const normal = p?.precio ?? o.precio_normal
          const problema = !vence ? 'Terminó' : !(p ? p.activo : o.producto_activo) ? 'No se ve: el producto está inactivo' : o.precio >= normal ? 'No se ve: ya no es menor que el precio normal' : p?.stock <= 0 ? 'No se ve: sin stock' : null
          return <li key={o.id} className="flex items-center gap-3 border-t border-nude-light py-2" data-prueba="oferta">
            {p && <Foto producto={p} className="w-12 h-12 rounded-lg shrink-0" />}
            <div className="flex-1 min-w-0"><p className="font-medium leading-tight">{p?.nombre ?? o.nombre} {o.pendiente && <Espera />}</p>
              <p className="text-sm text-tinta-media"><strong>{gs(o.precio)}</strong> en vez de {gs(normal)}. {o.pendiente && o.dias ? `Dura ${o.dias} días desde que sincronices` : o.termina_en ? `${vence ? 'Hasta' : 'Terminó'} ${fechaHora(o.termina_en)}` : 'Sin fecha de fin'}</p>
              {problema && vence && <p className="text-sm font-medium text-alerta">{problema}</p>}</div>
            {!vence && o.precio < normal && p?.stock > 0 && <button type="button" className="boton-claro shrink-0" disabled={ocupado} onClick={() => mandar('oferta_guardar', { producto_id: o.producto_id, precio: o.precio, dias: DIAS }, 'Vuelve por 3 días')}>Repetir</button>}
            <button type="button" aria-label={`Sacar ${o.nombre}`} className="boton-claro shrink-0 px-3" disabled={ocupado} onClick={() => mandar('oferta_sacar', { id: o.id, producto_id: o.producto_id }, 'Oferta sacada')}><Trash2 size={18} /></button>
          </li>
        })}</ul>
      </section>

      <Delivery key={JSON.stringify(panel.envio)} inicial={panel.envio} ocupado={ocupado} mandar={mandar} />
      {crear && <AMano productos={productos} ocupado={ocupado} mandar={mandar} alCerrar={() => setCrear(false)} />}
    </div>
  )
}

function Propuesta({ p, ocupado, alAceptar, alRechazar, alCosto }) {
  const [precio, setPrecio] = useState(p.sugerido.precio ?? null)
  const [costo, setCosto] = useState(null)
  const falta = !p.sugerido.precio
  const gana = precio === null ? null : precio - p.costo
  return (
    <li className="border border-nude-linea rounded-xl p-3 grid grid-cols-[4rem_1fr] sm:grid-cols-[4rem_1fr_auto] gap-x-3 gap-y-2 items-center" data-prueba="propuesta">
      <Foto producto={p} className="w-16 h-16 rounded-lg" />
      <div className="min-w-0"><p className="font-medium leading-tight">{p.nombre}</p>
        <p className="text-sm text-tinta-media">{p.stock} en stock. {p.ultima_venta ? `Hace ${p.dias} días que no se vende` : `Sin ventas desde que se cargó${p.dias ? `, hace ${p.dias} ${p.dias === 1 ? 'día' : 'días'}` : ''}`}.</p>
        <p className="text-sm">Precio normal: {gs(p.precio)}</p></div>
      <div className="col-span-2 sm:col-span-1 sm:w-[22rem] flex flex-wrap items-center gap-2 sm:justify-end">
        {falta ? <>
          <div className="w-36"><Monto aria-label={`Costo de ${p.nombre}`} placeholder="Cuánto costó" valor={costo} alCambiar={setCosto} /></div>
          <button type="button" className="boton-claro" disabled={ocupado || !costo} onClick={() => alCosto(costo)}>Guardar costo</button>
        </> : <>
          <div className="w-32"><Monto aria-label={`Precio de oferta de ${p.nombre}`} valor={precio} alCambiar={setPrecio} /></div>
          <button type="button" className="boton-oro" disabled={ocupado || !precio || precio >= p.precio} onClick={() => alAceptar(precio)}><Check size={18} /> Aceptar</button>
        </>}
        <button type="button" className="boton-claro px-3" disabled={ocupado} onClick={alRechazar}><X size={18} /> No</button>
        {!falta && gana !== null && <p className={`w-full sm:text-right text-sm font-medium ${gana < 0 || precio >= p.precio ? 'text-alerta' : 'text-sage-tinta'}`}>{precio >= p.precio ? 'Tiene que ser menor que el precio normal' : `${gana < 0 ? 'Perdés' : 'Ganás'} ${gs(Math.abs(gana))} por unidad`}</p>}
      </div>
    </li>
  )
}

function AMano({ productos, ocupado, mandar, alCerrar }) {
  const [d, setD] = useState({ producto_id: '', precio: null, dia: dia(enDias(DIAS)) })
  const elegido = productos.find((p) => p.id === d.producto_id)
  async function guardar(e) {
    e.preventDefault()
    if (d.precio === null) return toast.error('Falta el precio de oferta')
    if (elegido && d.precio >= elegido.precio) return toast.error('Tiene que ser menor que el precio normal')
    // Vale hasta el final del día elegido.
    if (await mandar('oferta_guardar', { producto_id: d.producto_id, precio: d.precio, termina_en: d.dia ? new Date(`${d.dia}T23:59:59`).toISOString() : null }, ES_WEB ? 'Oferta publicada' : 'Oferta guardada')) alCerrar()
  }
  return (
    <Ventana titulo="Crear una oferta" alCerrar={alCerrar}>
      <form onSubmit={guardar} className="grid sm:grid-cols-2 gap-4">
        <Campo etiqueta="Producto" className="sm:col-span-2"><select className="campo" required value={d.producto_id} onChange={(e) => setD({ ...d, producto_id: e.target.value })}>
          <option value="">Elegí uno</option>
          {productos.filter((p) => p.activo && p.stock > 0).map((p) => <option key={p.id} value={p.id}>{p.nombre} ({gs(p.precio)})</option>)}
        </select></Campo>
        <Campo etiqueta="Precio de oferta (Gs.)"><Monto valor={d.precio} alCambiar={(precio) => setD({ ...d, precio })} /></Campo>
        <Campo etiqueta="Último día"><input type="date" className="campo" value={d.dia} onChange={(e) => setD({ ...d, dia: e.target.value })} /></Campo>
        {elegido && d.precio !== null && (elegido.costo > 0 ? d.precio < elegido.costo && <p className="sm:col-span-2 -mt-2 text-sm font-medium text-alerta">Con ese precio perdés {gs(elegido.costo - d.precio)} por unidad.</p>
          : <p className="sm:col-span-2 -mt-2 text-sm font-medium text-alerta">Este producto no tiene costo cargado: no se sabe si ganás o perdés.</p>)}
        <button type="submit" className="boton-oro sm:col-span-2" disabled={ocupado}>Poner en oferta</button>
      </form>
    </Ventana>
  )
}

function Delivery({ inicial, ocupado, mandar }) {
  const [d, setD] = useState(inicial)
  return (
    <details className="tarjeta" data-prueba="delivery">
      <summary className="p-4 font-medium cursor-pointer"><Truck size={18} className="inline mr-2" />Delivery gratis: {inicial.activo ? 'activado' : 'apagado'} {inicial.pendiente && <Espera />}</summary>
      <form className="grid sm:grid-cols-2 gap-4 p-4 pt-0" onSubmit={(e) => { e.preventDefault(); mandar('envio_guardar', { activo: d.activo, ciudades: d.ciudades, desde: d.desde ?? 0, cosmeticos: d.cosmeticos ?? 0 }, 'Delivery guardado') }}>
        <label className="sm:col-span-2 flex items-center gap-3 min-h-11"><input type="checkbox" className="w-6 h-6 accent-gold-tinta" checked={d.activo} onChange={(e) => setD({ ...d, activo: e.target.checked })} /> Mostrarlo en la web y en el carrito</label>
        <Campo etiqueta="Gratis desde (Gs.)"><Monto valor={d.desde} alCambiar={(desde) => setD({ ...d, desde })} /></Campo>
        <Campo etiqueta="O llevando esta cantidad de cosméticos"><Monto valor={d.cosmeticos} alCambiar={(cosmeticos) => setD({ ...d, cosmeticos })} /></Campo>
        <Campo etiqueta="Ciudades" className="sm:col-span-2"><input className="campo" maxLength={200} value={d.ciudades} onChange={(e) => setD({ ...d, ciudades: e.target.value })} /></Campo>
        <p className="sm:col-span-2 text-sm text-tinta-media">Cuentan como cosméticos Maquillaje, Skincare y Cuidado personal. Con 0, esa condición no se usa.</p>
        <button type="submit" className="boton-oro sm:col-span-2" disabled={ocupado}>Guardar delivery</button>
      </form>
    </details>
  )
}

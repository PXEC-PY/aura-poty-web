import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { llamar } from '../datos/sincronizar.js'
import { useApp } from '../estado.js'
import { fechaHora, gs } from '../formato.js'
import { Campo, Monto, Vacio, Ventana } from '../piezas/basicas.jsx'

const nueva = () => ({ producto_id: '', precio: null, dia: '' })

// Ofertas de la web pública (aurapoty.com). La tablet no las usa: ahí el precio se cambia al vender.
export default function Ofertas({ alCerrar }) {
  const { conexion, productos } = useApp()
  const [lista, setLista] = useState(null)
  const [d, setD] = useState(nueva)
  const [ocupado, setOcupado] = useState(false)
  const elegido = productos.find((p) => p.id === d.producto_id)
  const pedir = useCallback((accion, cuerpo) => llamar(conexion.url, accion, { token: conexion.token, cuerpo }), [conexion.url, conexion.token])
  const traer = useCallback(() => pedir('ofertas').then((x) => setLista(x.ofertas)).catch((e) => toast.error(e.message)), [pedir])
  useEffect(() => { traer() }, [traer])

  async function mandar(accion, cuerpo, aviso) {
    setOcupado(true)
    try { await pedir(accion, cuerpo); await traer(); toast.success(aviso); return true } catch (e) { toast.error(e.message) } finally { setOcupado(false) }
  }
  async function guardar(e) {
    e.preventDefault()
    if (d.precio === null) return toast.error('Falta el precio de oferta')
    // Vale hasta el final del día elegido.
    const termina_en = d.dia ? new Date(`${d.dia}T23:59:59`).toISOString() : null
    if (await mandar('oferta_guardar', { producto_id: d.producto_id, precio: d.precio, termina_en }, 'Oferta guardada')) setD(nueva())
  }
  return (
    <Ventana titulo="Ofertas de la web" alCerrar={alCerrar} ancho="max-w-2xl">
      <p className="mb-4">Se ven en aurapoty.com, en un par de minutos. En la feria se sigue vendiendo al precio normal.</p>
      <form onSubmit={guardar} className="grid sm:grid-cols-2 gap-4 mb-6">
        <Campo etiqueta="Producto" className="sm:col-span-2"><select className="campo" required value={d.producto_id} onChange={(e) => setD({ ...d, producto_id: e.target.value })}>
          <option value="">Elegí uno</option>
          {productos.filter((p) => p.activo).map((p) => <option key={p.id} value={p.id}>{p.nombre} ({gs(p.precio)})</option>)}
        </select></Campo>
        <Campo etiqueta="Precio de oferta (Gs.)"><Monto valor={d.precio} alCambiar={(precio) => setD({ ...d, precio })} /></Campo>
        <Campo etiqueta="Último día (vacío: hasta que la saques)"><input type="date" className="campo" value={d.dia} onChange={(e) => setD({ ...d, dia: e.target.value })} /></Campo>
        {elegido && d.precio !== null && elegido.costo > 0 && d.precio < elegido.costo && <p className="sm:col-span-2 -mt-2 text-sm font-medium text-alerta">Con ese precio perdés {gs(elegido.costo - d.precio)} por unidad.</p>}
        <button type="submit" className="boton-oro sm:col-span-2" disabled={ocupado}>Poner en oferta</button>
      </form>
      <h3 className="font-semibold mb-1">Cargadas</h3>
      {!lista ? <p>Buscando…</p> : !lista.length ? <Vacio>No hay ofertas.</Vacio> : <ul>{lista.map((o) => {
        const vencida = o.termina_en && new Date(o.termina_en) <= new Date()
        const problema = vencida ? 'Terminó' : !o.producto_activo ? 'No se ve: el producto está inactivo' : o.precio >= o.precio_normal ? 'No se ve: ya no es menor que el precio normal'
          : productos.find((p) => p.id === o.producto_id)?.stock <= 0 ? 'No se ve: sin stock' : null
        return <li key={o.id} className="flex items-center justify-between gap-3 border-t border-nude-light py-2">
          <div><p className="font-medium leading-tight">{o.nombre}</p>
            <p className="text-sm text-tinta-media"><strong>{gs(o.precio)}</strong> en vez de {gs(o.precio_normal)}. {o.termina_en ? `Hasta ${fechaHora(o.termina_en)}` : 'Sin fecha de fin'}</p>
            {problema && <p className="text-sm font-medium text-alerta">{problema}</p>}</div>
          <button type="button" className="boton-claro shrink-0" disabled={ocupado} onClick={() => mandar('oferta_sacar', { id: o.id }, 'Oferta sacada')}>Sacar</button>
        </li>
      })}</ul>}
    </Ventana>
  )
}

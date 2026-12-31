import { Minus, Plus, Search, X } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { CATEGORIAS } from '../datos/nucleo.js'
import { useApp, useVenta } from '../estado.js'
import { gs, sinAcentos } from '../formato.js'
import { Foto, Monto, Vacio } from './basicas.jsx'

export function Buscador({ valor, alCambiar, entrada }) {
  return (
    <div className="relative">
      <Search size={22} className="absolute left-4 top-1/2 -translate-y-1/2 text-tinta-media" aria-hidden="true" />
      <input ref={entrada} type="text" value={valor} onChange={(e) => alCambiar(e.target.value)} placeholder="Buscar producto o marca" aria-label="Buscar producto o marca"
        autoComplete="off" className="campo h-14 pl-12 pr-14 text-lg" />
      {valor && <button type="button" aria-label="Borrar búsqueda" onClick={() => { alCambiar(''); entrada?.current?.focus() }} className="absolute right-1 top-1 w-12 h-12 flex items-center justify-center"><X size={22} /></button>}
    </div>
  )
}

export function Categorias({ valor, alCambiar }) {
  return (
    <div className="flex flex-wrap gap-2 my-3">
      {['Todos', ...CATEGORIAS].map((c) => (
        <button type="button" key={c} aria-pressed={valor === c} onClick={() => alCambiar(c)}
          className={`min-h-11 px-4 rounded-full border text-sm font-medium ${valor === c ? 'bg-tinta text-white border-tinta' : 'bg-white border-gold-dark'}`}>{c}</button>
      ))}
    </div>
  )
}

export function filtrar(productos, texto, categoria) {
  const palabras = sinAcentos(texto).split(/\s+/).filter(Boolean)
  return productos.filter((p) => {
    // Al buscar se mira todo el catálogo, igual que en la web.
    if (!palabras.length) return categoria === 'Todos' || p.categoria === categoria
    const donde = sinAcentos(`${p.nombre} ${p.marca || ''} ${p.categoria}`)
    return palabras.every((x) => donde.includes(x))
  })
}

// La caja: se usa igual en Vender y en el modo feria.
export default function Caja({ lugar, feriaId = null, alVender }) {
  const todos = useApp((s) => s.productos)
  const hacer = useApp((s) => s.hacer)
  const venta = useVenta((s) => s.ventas[lugar])
  const { agregar, cantidad, precio, pagar, vaciar } = useVenta.getState()
  const [texto, setTexto] = useState('')
  const [categoria, setCategoria] = useState('Todos')
  const [guardando, setGuardando] = useState(false)
  const entrada = useRef(null)

  const lista = useMemo(() => filtrar(todos.filter((p) => p.activo), texto, categoria), [todos, texto, categoria])
  const items = (venta?.items || []).map((i) => ({ ...i, p: todos.find((p) => p.id === i.productoId) })).filter((i) => i.p)
  const total = items.reduce((s, i) => s + (i.precio ?? 0) * i.cantidad, 0)
  const pago = venta?.pago
  const efectivo = pago === 'efectivo' ? total : pago === 'dividido' ? venta.efectivo ?? 0 : 0
  const partidoOk = pago !== 'dividido' || (efectivo > 0 && efectivo < total)
  const listo = items.length > 0 && pago && partidoOk && items.every((i) => i.precio !== null)

  async function vender() {
    if (guardando) return
    setGuardando(true)
    const ok = await hacer((n) => n.registrarVenta({
      id: venta.id, lugar, feriaId, efectivo, transferencia: total - efectivo,
      items: items.map(({ productoId, cantidad: c, precio: x }) => ({ productoId, cantidad: c, precio: x })),
    }), `Vendido: ${gs(total)}`)
    if (ok) { vaciar(lugar); setTexto(''); setCategoria('Todos'); window.scrollTo(0, 0); alVender?.() }
    setGuardando(false)
  }

  return (
    <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_17.5rem] lg:grid-cols-[minmax(0,1fr)_20rem] items-start">
      <section aria-label="Productos">
        <Buscador valor={texto} alCambiar={setTexto} entrada={entrada} />
        <Categorias valor={categoria} alCambiar={setCategoria} />
        {lista.length === 0 && <Vacio>{todos.length ? 'No hay productos con esa búsqueda.' : 'Todavía no hay productos. Cargalos en Productos.'}</Vacio>}
        <div className="grid gap-3 grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))]">
          {lista.map((p) => {
            const enVenta = items.find((i) => i.productoId === p.id)?.cantidad
            return (
              <button type="button" key={p.id} onClick={() => agregar(lugar, p)}
                className={`relative text-left bg-white rounded-2xl overflow-hidden border-2 active:scale-[.98] transition-transform ${enVenta ? 'border-gold-tinta' : 'border-nude-linea'}`}>
                <Foto producto={p} className="w-full h-28" />
                {enVenta && <span className="absolute top-2 right-2 bg-tinta text-white font-semibold rounded-full min-w-9 h-9 px-2 flex items-center justify-center">{enVenta}</span>}
                <span className="block p-3">
                  <span className="block text-sm leading-tight min-h-[2.2rem]">{p.nombre}</span>
                  <span className="block font-semibold mt-1">{gs(p.precio)}</span>
                  <span className={`block text-sm ${p.stock <= p.stock_minimo ? 'text-alerta font-semibold' : 'text-tinta-media'}`}>{p.stock > 0 ? `Stock: ${p.stock}` : 'Sin stock'}</span>
                </span>
              </button>
            )
          })}
        </div>
      </section>

      <section aria-label="Venta actual" className="tarjeta p-4 sm:sticky sm:top-3 sm:max-h-[calc(100vh-5.5rem)] flex flex-col">
        <div className="flex items-center justify-between mb-1">
          <h2 className="font-semibold text-lg">Venta actual</h2>
          {items.length > 0 && <button type="button" className="text-sm underline p-2" onClick={() => vaciar(lugar)}>Vaciar</button>}
        </div>
        {items.length === 0 && <Vacio>Tocá un producto para empezar.</Vacio>}
        <ul className="overflow-y-auto min-h-0">
          {items.map((i) => (
            <li key={i.productoId} className="border-t border-nude-light py-2.5">
              <p className="text-sm font-medium leading-tight">{i.p.nombre}</p>
              {i.cantidad > i.p.stock && <p className="text-sm text-alerta font-semibold">Ojo: figuran {Math.max(0, i.p.stock)} en stock</p>}
              <div className="flex items-center gap-1 mt-1.5">
                <button type="button" aria-label={`Quitar uno de ${i.p.nombre}`} className="w-11 h-11 shrink-0 rounded-lg border border-gold-dark flex items-center justify-center" onClick={() => cantidad(lugar, i.productoId, i.cantidad - 1)}><Minus size={18} /></button>
                <span className="w-8 text-center font-semibold tabular-nums">{i.cantidad}</span>
                <button type="button" aria-label={`Agregar uno de ${i.p.nombre}`} className="w-11 h-11 shrink-0 rounded-lg border border-gold-dark flex items-center justify-center" onClick={() => cantidad(lugar, i.productoId, i.cantidad + 1)}><Plus size={18} /></button>
                <Monto valor={i.precio} alCambiar={(n) => precio(lugar, i.productoId, n)} aria-label={`Precio de ${i.p.nombre}`} className="ml-auto w-24 min-w-0 h-11 border border-nude-linea rounded-lg px-2" />
              </div>
            </li>
          ))}
        </ul>
        {items.length > 0 && (
          <div className="pt-3 border-t border-nude-linea">
            <div className="flex items-baseline justify-between mb-3"><span>Total</span><strong className="text-2xl tabular-nums" data-prueba="total">{gs(total)}</strong></div>
            <div className="grid grid-cols-2 gap-2">
              {[['efectivo', 'Efectivo'], ['transferencia', 'Transfer.'], ['dividido', 'Dividir el pago']].map(([k, t]) => (
                <button type="button" key={k} aria-pressed={pago === k} aria-label={k === 'transferencia' ? 'Transferencia' : t} onClick={() => pagar(lugar, k, k === 'dividido' ? null : 0)}
                  className={`min-h-12 rounded-xl border-2 font-medium ${k === 'dividido' ? 'col-span-2' : ''} ${pago === k ? 'border-gold-tinta bg-nude-light font-semibold' : 'border-nude-linea bg-white'}`}>{t}</button>
              ))}
            </div>
            {pago === 'dividido' && (
              <div className="grid grid-cols-2 gap-2 mt-2">
                <Campo2 etiqueta="Efectivo" valor={venta.efectivo} alCambiar={(n) => pagar(lugar, 'dividido', n === null ? null : Math.min(n, total))} />
                <Campo2 etiqueta="Transferencia" valor={venta.efectivo === null ? null : Math.max(0, total - venta.efectivo)} alCambiar={(n) => pagar(lugar, 'dividido', n === null ? null : Math.max(0, total - n))} />
                {!partidoOk && <p className="col-span-2 text-sm text-tinta-media">Escribí una parte y la otra se completa sola.</p>}
              </div>
            )}
            <button type="button" className="boton-oro w-full mt-3 min-h-14 text-lg" disabled={!listo || guardando} onClick={vender}>Vendido</button>
          </div>
        )}
      </section>
    </div>
  )
}

const Campo2 = ({ etiqueta, valor, alCambiar }) => (
  <label className="block"><span className="etiqueta">{etiqueta}</span><Monto valor={valor} alCambiar={alCambiar} className="campo px-2" /></label>
)

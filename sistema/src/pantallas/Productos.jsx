import { Camera, Check, History, Pencil, Plus, X } from 'lucide-react'
import { hexDe, problema, tipoDe, TIPOS } from '../datos/opciones.js'
import { useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { prepararFoto } from '../datos/fotos.js'
import { EN_TABLETA } from '../datos/tableta.js'
import { CATEGORIAS, GENEROS } from '../datos/nucleo.js'
import { useApp, usePuedeCargar } from '../estado.js'
import { fechaHora, gs, miles } from '../formato.js'
import { ES_WEB } from '../modo.js'
import { Campo, Foto, Monto, Vacio, Ventana } from '../piezas/basicas.jsx'
import { Buscador, Categorias, filtrar, Parecidos } from '../piezas/Caja.jsx'

const ORDEN = {
  nombre: ['Nombre', (a, b) => a.nombre.localeCompare(b.nombre, 'es')],
  mayorCosto: ['Mayor costo', (a, b) => b.costo - a.costo],
  menorCosto: ['Menor costo', (a, b) => a.costo - b.costo],
  stock: ['Menos stock', (a, b) => a.stock - b.stock],
  vendidos: ['Más vendidos', (a, b) => b.vendidos - a.vendidos],
}

export default function Productos({ nuevo, ver }) {
  const puede = usePuedeCargar()
  const productos = useApp((s) => s.productos)
  const [texto, setTexto] = useState('')
  const [categoria, setCategoria] = useState('Todos')
  const [orden, setOrden] = useState('nombre')
  const [editar, setEditar] = useState(nuevo ? {} : null)
  const [stockDe, setStockDe] = useState(ver || null)
  const lista = useMemo(() => { const l = filtrar(productos, texto, categoria); return texto.trim() && orden === 'nombre' ? l : l.sort(ORDEN[orden][1]) }, [productos, texto, categoria, orden])
  const elegido = productos.find((p) => p.id === stockDe)

  return (
    <>
      <header className="flex items-center justify-between gap-3 mb-4">
        <h1 className="titulo">Productos</h1>
        {puede && <button type="button" className="boton-oro" onClick={() => setEditar({})}><Plus size={20} /> Nuevo producto</button>}
      </header>
      <Buscador valor={texto} alCambiar={setTexto} />
      <Categorias valor={categoria} alCambiar={setCategoria} />
      <label className="flex items-center gap-2 mb-3 text-sm font-medium">Ordenar por
        <select className="campo w-auto" value={orden} onChange={(e) => setOrden(e.target.value)}>{Object.entries(ORDEN).map(([k, [t]]) => <option key={k} value={k}>{t}</option>)}</select>
      </label>
      <Parecidos lista={lista} texto={texto} />
      <div className="tarjeta relative overflow-x-auto">
        <table className="w-full text-right tabular-nums">
          <thead className="text-sm text-tinta-media"><tr>
            <th scope="col" className="text-left font-medium p-3">Producto</th>
            {['Costo', 'Precio', 'Ganás', 'Vendidos', 'Stock actual'].map((t) => <th scope="col" key={t} className={`font-medium p-2 ${['Precio', 'Stock actual'].includes(t) ? '' : 'hidden sm:table-cell'}`}>{t}</th>)}
            <th scope="col"><span className="sr-only">Acciones</span></th>
          </tr></thead>
          <tbody>
            {lista.map((p) => (
              <tr key={p.id} className={`border-t border-nude-light ${p.activo ? '' : 'text-tinta-suave'}`}>
                <td className="text-left p-3"><div className="flex items-center gap-3"><Foto producto={p} className="w-12 h-12 rounded-lg shrink-0" />
                  <div><p className="font-medium leading-tight">{p.nombre}</p><p className="text-sm text-tinta-media">{[p.marca, p.categoria, !p.activo && 'Inactivo'].filter(Boolean).join(' · ')}</p></div></div></td>
                <td className="p-2 hidden sm:table-cell">{p.costo ? miles(p.costo) : <span className="text-alerta text-sm">Falta</span>}</td>
                <td className="p-2">{miles(p.precio)}</td>
                <td className={`hidden sm:table-cell p-2 font-semibold ${p.precio < p.costo ? 'text-alerta' : 'text-sage-tinta'}`}>{p.costo ? `${p.precio < p.costo ? '− ' : ''}${miles(p.precio - p.costo)}` : '—'}</td>
                <td className="p-2 hidden sm:table-cell">{p.vendidos}</td>
                <td className={`p-2 font-semibold ${p.stock <= p.stock_minimo ? 'text-alerta' : ''}`}>{puede ? <StockRapido p={p} /> : p.stock}</td>
                <td className="p-2 whitespace-nowrap">
                  <button type="button" className="boton-claro px-3 mr-1" onClick={() => setStockDe(p.id)}><History size={18} /> <span className="sr-only sm:not-sr-only">Stock</span></button>
                  {puede && <button type="button" aria-label={`Editar ${p.nombre}`} className="boton px-3 hover:bg-nude-light" onClick={() => setEditar(p)}><Pencil size={18} /></button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!lista.length && <Vacio>{productos.length ? 'No hay productos con esa búsqueda.' : 'Todavía no hay productos.'}</Vacio>}
      </div>
      <p className="text-sm text-tinta-media mt-2">Montos en guaraníes.{puede && ' Para cambiar el stock, tocá el número, escribí cuántos hay y guardá.'}{puede && ES_WEB && ' Si hubo una feria, primero sincronizá la tablet: si no, lo vendido se descuenta dos veces.'}</p>
      {editar && <Editar producto={editar} alCerrar={() => setEditar(null)} />}
      {elegido && <Stock producto={elegido} alCerrar={() => setStockDe(null)} />}
    </>
  )
}

/** El stock se cambia ahí mismo, sin abrir nada. */
function StockRapido({ p }) {
  const hacer = useApp((s) => s.hacer)
  const [n, setN] = useState(p.stock)
  const [ocupado, setOcupado] = useState(false)
  useEffect(() => setN(p.stock), [p.stock])
  const cambio = n !== null && n !== p.stock
  async function guardar(e) {
    e.preventDefault()
    if (!cambio || ocupado) return
    setOcupado(true)
    await hacer((x) => x.ajustarStock(p.id, n), `${p.nombre}: ahora hay ${n}`)
    setOcupado(false)
  }
  return (
    <form onSubmit={guardar} className="inline-flex items-center gap-1">
      <Monto valor={n} alCambiar={setN} aria-label={`Stock actual de ${p.nombre}`} className="w-16 h-11 border border-nude-linea rounded-lg px-2 bg-white font-semibold" onBlur={() => n === null && setN(p.stock)} />
      {cambio && <button type="submit" disabled={ocupado} aria-label={`Guardar stock de ${p.nombre}`} className="w-11 h-11 rounded-lg bg-gold flex items-center justify-center"><Check size={20} /></button>}
    </form>
  )
}

function Editar({ producto, alCerrar }) {
  const hacer = useApp((s) => s.hacer)
  const [d, setD] = useState({ nombre: '', marca: '', descripcion: '', precio: null, costo: null, categoria: CATEGORIAS[0], genero: 'unisex', emoji: '✨', imagen: null, colores: [], activo: true, stock_minimo: 1, ...producto })
  const [stock, setStock] = useState(producto.stock ?? null)
  const [ocupado, setOcupado] = useState(false)
  const poner = (k) => (e) => setD((x) => ({ ...x, [k]: e?.target ? e.target.value : e }))

  // Prepara una o varias fotos y las entrega juntas.
  async function fotos(e, alTener) {
    const f = [...e.target.files]
    e.target.value = ''
    if (!f.length) return
    setOcupado(true)
    try {
      const rutas = []
      for (const x of f) rutas.push(await prepararFoto(x))
      alTener(rutas)
    } catch (err) { toast.error(err.message) }
    setOcupado(false)
  }
  const foto = (e) => fotos(e, ([ruta]) => setD((x) => ({ ...x, imagen: ruta })))
  async function guardar(e) {
    e.preventDefault()
    if (d.precio === null || d.costo === null) return toast.error('Faltan el costo o el precio')
    if (d.id && stock === null) return toast.error('Falta el stock actual')
    const mal = problema(d.colores)
    if (mal) return toast.error(mal)
    const colores = d.colores.map((c) => ({ id: c.id || crypto.randomUUID(), nombre: c.nombre.trim(), tipo: tipoDe(d), ...(c.hex && { hex: c.hex }), ...(c.imagen && { imagen: c.imagen }) }))
    setOcupado(true)
    const ok = await hacer((n) => n.guardarProducto({ ...d, colores, imagen: d.imagen || colores.find((c) => c.imagen)?.imagen || null, stock_minimo: d.stock_minimo ?? 0 }, d.id ? { stock: stock === producto.stock ? null : stock } : { stockInicial: stock ?? 0 }), 'Producto guardado')
    setOcupado(false)
    if (ok) alCerrar()
  }
  return (
    <Ventana titulo={d.id ? 'Editar producto' : 'Nuevo producto'} alCerrar={alCerrar} ancho="max-w-2xl">
      <form onSubmit={guardar} className="grid sm:grid-cols-2 gap-4">
        <div className="sm:col-span-2 flex flex-wrap items-center gap-4">
          <Foto producto={d} className="w-24 h-24 rounded-xl" />
          {EN_TABLETA && <label className="boton-claro cursor-pointer focus-within:outline focus-within:outline-2"><Camera size={20} /> Sacar foto<input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => foto(e)} /></label>}
          <label className="boton-claro cursor-pointer focus-within:outline focus-within:outline-2"><Camera size={20} /> {EN_TABLETA ? 'Elegir foto' : d.imagen ? 'Cambiar foto' : 'Poner foto'}<input type="file" accept="image/*" className="sr-only" onChange={(e) => foto(e)} /></label>
          {d.imagen && <button type="button" className="underline p-2" onClick={() => setD((x) => ({ ...x, imagen: null }))}>Quitar</button>}
        </div>
        <Campo etiqueta="Nombre" className="sm:col-span-2"><input className="campo" value={d.nombre} onChange={poner('nombre')} required /></Campo>
        <Campo etiqueta="Marca"><input className="campo" value={d.marca || ''} onChange={poner('marca')} /></Campo>
        <Campo etiqueta="Categoría"><select className="campo" value={d.categoria} onChange={poner('categoria')}>{CATEGORIAS.map((c) => <option key={c}>{c}</option>)}</select></Campo>
        <Campo etiqueta="Costo (Gs.)"><Monto valor={d.costo} alCambiar={poner('costo')} /></Campo>
        <Campo etiqueta="Precio (Gs.)"><Monto valor={d.precio} alCambiar={poner('precio')} /></Campo>
        {d.precio !== null && d.costo !== null && <p className={`sm:col-span-2 -mt-2 text-sm font-medium ${d.precio < d.costo ? 'text-alerta' : 'text-sage-tinta'}`}>{d.precio < d.costo ? 'Perdés' : 'Ganás'} {gs(Math.abs(d.precio - d.costo))} por unidad</p>}
        <Campo etiqueta="Stock actual (cuántos hay)"><Monto valor={stock} alCambiar={setStock} /></Campo>
        <Campo etiqueta="Género"><select className="campo" value={d.genero} onChange={poner('genero')}>{GENEROS.map((g) => <option key={g} value={g}>{g[0].toUpperCase() + g.slice(1)}</option>)}</select></Campo>
        <Campo etiqueta="Emoji (si no hay foto)"><input className="campo" maxLength={8} value={d.emoji || ''} onChange={poner('emoji')} /></Campo>
        <Campo etiqueta="Descripción" className="sm:col-span-2"><textarea rows={6} className="campo py-2" value={d.descripcion || ''} onChange={poner('descripcion')} /></Campo>
        <Variantes d={d} setD={setD} alElegirFotos={fotos} ocupado={ocupado} />
        <label className="sm:col-span-2 flex items-center gap-3 min-h-11"><input type="checkbox" className="w-6 h-6 accent-gold-tinta" checked={d.activo} onChange={(e) => setD((x) => ({ ...x, activo: e.target.checked }))} /> Activo (aparece para vender)</label>
        <button type="button" className="boton-claro" onClick={alCerrar}>Cancelar</button>
        <button type="submit" className="boton-oro" disabled={ocupado}>Guardar</button>
      </form>
    </Ventana>
  )
}

/** Colores, sabores o tonos: cada uno con su nombre y su foto. */
function Variantes({ d, setD, alElegirFotos, ocupado }) {
  const tipo = tipoDe(d)
  const conColor = tipo === 'Color' || tipo === 'Tono'
  const nombre = tipo.toLowerCase()
  const poner = (f) => setD((x) => ({ ...x, colores: f(x.colores, x) }))
  const cambiar = (i, x) => poner((l) => l.map((c, j) => (j === i ? { ...c, ...x } : c)))
  const nuevo = (imagen) => ({ id: crypto.randomUUID(), nombre: '', tipo, ...(imagen && { imagen }) })
  // La foto que ya tenía el producto suele ser la del primer color: entra en la lista para ponerle nombre.
  const agregar = (rutas) => poner((l, x) => [...l, ...(!l.length && x.imagen ? [nuevo(x.imagen)] : []), ...rutas.map(nuevo)])
  return (
    <fieldset className="sm:col-span-2 border border-nude-linea rounded-xl p-4" data-prueba="variantes">
      <legend className="etiqueta px-1 mb-0">Viene en varios colores o sabores</legend>
      {!!d.colores.length && <>
        <Campo etiqueta="Qué cambia de uno a otro" className="mb-3 max-w-56"><select className="campo" value={tipo} onChange={(e) => poner((l) => l.map((c) => ({ ...c, tipo: e.target.value })))}>{TIPOS.map((t) => <option key={t}>{t}</option>)}</select></Campo>
        <ul className="grid gap-2 mb-3">
          {d.colores.map((c, i) => (
            <li key={c.id || i} className="flex items-center gap-2">
              <label className="relative shrink-0 cursor-pointer rounded-xl focus-within:outline focus-within:outline-2">
                {c.imagen ? <Foto producto={{ ...d, imagen: c.imagen }} className="w-16 h-16 rounded-xl" /> : <span className="grid place-items-center w-16 h-16 rounded-xl border-2 border-dashed border-nude-linea"><Camera size={20} /></span>}
                <span className="sr-only">{c.imagen ? 'Cambiar' : 'Poner'} foto de {c.nombre || `${nombre} ${i + 1}`}</span>
                <input type="file" accept="image/*" className="sr-only" onChange={(e) => alElegirFotos(e, ([imagen]) => cambiar(i, { imagen }))} />
              </label>
              <input className="campo" placeholder={`Nombre del ${nombre}`} aria-label={`Nombre del ${nombre} ${i + 1}`} value={c.nombre} onChange={(e) => cambiar(i, { nombre: e.target.value, ...(conColor && hexDe(e.target.value) && { hex: hexDe(e.target.value) }) })} />
              {conColor && <input type="color" aria-label={`Color de ${c.nombre || i + 1}`} className="h-12 w-12 shrink-0" value={c.hex || '#cccccc'} onChange={(e) => cambiar(i, { hex: e.target.value })} />}
              <button type="button" aria-label={`Quitar ${c.nombre || `${nombre} ${i + 1}`}`} className="p-3 shrink-0" onClick={() => poner((l) => l.filter((_, j) => j !== i))}><X size={18} /></button>
            </li>
          ))}
        </ul>
      </>}
      <div className="flex flex-wrap gap-2">
        <label className={`boton-claro cursor-pointer focus-within:outline focus-within:outline-2 ${ocupado ? 'opacity-50' : ''}`}><Camera size={20} /> Agregar con fotos<input type="file" accept="image/*" multiple disabled={ocupado} className="sr-only" onChange={(e) => alElegirFotos(e, agregar)} /></label>
        <button type="button" className="boton-claro" onClick={() => agregar([null])}>Agregar sin foto</button>
      </div>
      <p className="text-sm text-tinta-media mt-2">{d.colores.length ? `En el catálogo sale una foto por cada ${nombre}. El precio y el stock son los mismos para todos.` : 'Podés elegir varias fotos juntas y después ponerle el nombre a cada una.'}</p>
    </fieldset>
  )
}

const TIPO = { inicial: 'Carga inicial', compra: 'Llegó mercadería', venta: 'Venta', anulacion: 'Venta borrada', ajuste: 'Ajuste' }

function Stock({ producto: p, alCerrar }) {
  const { nucleo, hacer } = useApp()
  const puede = usePuedeCargar()
  const [modo, setModo] = useState('compra')
  const [cantidad, setCantidad] = useState(null)
  const [costo, setCosto] = useState(p.costo)
  const [motivo, setMotivo] = useState('')
  const [mov, setMov] = useState([])
  useEffect(() => { nucleo.historial(p.id).then(setMov) }, [nucleo, p])
  async function guardar(e) {
    e.preventDefault()
    if (cantidad === null) return toast.error('Escribí la cantidad')
    const ok = modo === 'compra'
      ? await hacer((n) => n.cargarMercaderia(p.id, cantidad, costo !== null && costo !== p.costo ? costo : null), 'Mercadería cargada')
      : await hacer((n) => n.ajustarStock(p.id, cantidad, motivo), 'Stock ajustado')
    if (ok) { setCantidad(null); setMotivo('') }
  }
  return (
    <Ventana titulo={p.nombre} alCerrar={alCerrar} ancho="max-w-2xl">
      {ES_WEB && <p className="mb-2">Precio {gs(p.precio)}, {p.costo ? `costo ${gs(p.costo)}` : 'falta el costo'}. Se vendieron {p.vendidos}.</p>}
      <p className="mb-4">Hay <strong className="text-2xl" data-prueba="stock">{p.stock}</strong> en stock.</p>
      {puede && <><div className="grid grid-cols-2 gap-2 mb-4">
        {[['compra', 'Llegó mercadería'], ['ajuste', 'Corregir stock']].map(([k, t]) => <button type="button" key={k} aria-pressed={modo === k} onClick={() => { setModo(k); setCantidad(null) }} className={`min-h-12 rounded-xl border-2 font-medium ${modo === k ? 'border-gold-tinta bg-nude-light' : 'border-nude-linea'}`}>{t}</button>)}
      </div>
      <form onSubmit={guardar} className="grid sm:grid-cols-[1fr_1fr_auto] gap-3 items-end mb-5">
        <Campo etiqueta={modo === 'compra' ? '¿Cuántos llegaron?' : '¿Cuántos hay de verdad?'}><Monto valor={cantidad} alCambiar={setCantidad} /></Campo>
        {modo === 'compra' ? <Campo etiqueta="Costo por unidad (Gs.)"><Monto valor={costo} alCambiar={setCosto} /></Campo>
          : <Campo etiqueta="Motivo (si querés)"><input className="campo" placeholder="Conteo, rotura, pérdida…" value={motivo} onChange={(e) => setMotivo(e.target.value)} /></Campo>}
        <button type="submit" className="boton-oro">Guardar</button>
        {ES_WEB && modo === 'ajuste' && <p className="sm:col-span-3 text-sm">Si hubo una feria, primero sincronizá la tablet. Si no, lo vendido se descuenta dos veces.</p>}
      </form></>}
      <h3 className="font-semibold mb-1">Historial</h3>
      <table className="w-full text-sm tabular-nums">
        <thead className="text-tinta-media text-left"><tr><th scope="col" className="font-medium py-2">Fecha</th><th scope="col" className="font-medium">Qué pasó</th><th scope="col" className="font-medium text-right">Cambio</th><th scope="col" className="font-medium text-right">Queda</th></tr></thead>
        <tbody>{mov.map((m) => <tr key={m.id} className="border-t border-nude-light"><td className="py-2 pr-2">{fechaHora(m.creado_en)}</td><td>{TIPO[m.tipo]}{m.motivo ? `: ${m.motivo}` : ''}</td><td className={`text-right font-semibold ${m.cantidad < 0 ? 'text-alerta' : 'text-sage-tinta'}`}>{m.cantidad > 0 ? '+' : '−'}{Math.abs(m.cantidad)}</td><td className="text-right">{m.queda}</td></tr>)}</tbody>
      </table>
      {!mov.length && <Vacio>Sin movimientos todavía.</Vacio>}
    </Ventana>
  )
}

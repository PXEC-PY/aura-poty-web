import { Share2 } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { compartirPdf, EN_TABLETA } from '../datos/tableta.js'
import { useApp } from '../estado.js'
import { gs } from '../formato.js'
import { publico } from '../modo.js'
import { Campo, Foto, Vacio } from '../piezas/basicas.jsx'
import { Buscador, Categorias, filtrar } from '../piezas/Caja.jsx'
import { armarPdf } from '../piezas/pdf.js'

const SITIO = 'aurapoty.com'
const WHATSAPP = '0994 442 400'
// Filas que quedan bien según cuántos productos van por fila.
const FILAS = { 1: 2, 2: 3, 3: 4, 4: 5 }
const LETRA = { 1: ['19px', '16px'], 2: ['15px', '13px'], 3: ['12px', '11px'], 4: ['10.5px', '9.5px'] }

// Lo elegido queda guardado en este aparato.
const useCatalogo = create(persist((set) => ({
  modo: 'todo', elegidos: [], titulo: '', porFila: 2, filas: 0, colores: 'debajo', conPrecio: true, conDescripcion: false, soloStock: true, categoria: 'Todos',
  poner: (x) => set(x),
  alternar: (id) => set((s) => ({ elegidos: s.elegidos.includes(id) ? s.elegidos.filter((x) => x !== id) : [...s.elegidos, id] })),
}), { name: 'aura-poty-catalogo' }))

/** Cada tarjeta del catálogo. Con "una foto por color", cada color con foto propia va aparte. */
function tarjetas(lista, colores) {
  if (colores !== 'aparte') return lista.map((p) => ({ clave: p.id, p, nombre: p.nombre, colores: colores === 'debajo' ? p.colores : [] }))
  return lista.flatMap((p) => {
    const conFoto = p.colores.filter((c) => c.imagen)
    const principal = { clave: p.id, p, nombre: p.nombre, colores: p.colores.filter((c) => !c.imagen) }
    return [principal, ...conFoto.map((c, i) => ({ clave: `${p.id}-${i}`, p: { ...p, imagen: c.imagen }, nombre: c.titulo || `${p.nombre}, ${c.nombre}`, colores: [] }))]
  })
}

function Opciones({ titulo, valor, alElegir, opciones }) {
  return (
    <div>
      <p className="etiqueta">{titulo}</p>
      <div className="flex flex-wrap gap-2">{opciones.map(([k, t]) => <button type="button" key={k} aria-pressed={valor === k} onClick={() => alElegir(k)} className={`flex-1 min-w-fit px-3 min-h-12 rounded-xl border-2 font-medium ${valor === k ? 'border-gold-tinta bg-nude-light' : 'border-nude-linea'}`}>{t}</button>)}</div>
    </div>
  )
}

// En la computadora se guarda con el cuadro de impresión del navegador. En la tablet se arma el archivo y se comparte.
export default function Catalogo() {
  const productos = useApp((s) => s.productos)
  const c = useCatalogo()
  const [texto, setTexto] = useState('')
  const [grupo, setGrupo] = useState('Todos')
  const activos = useMemo(() => productos.filter((p) => p.activo).sort((a, b) => a.categoria.localeCompare(b.categoria, 'es') || a.nombre.localeCompare(b.nombre, 'es')), [productos])
  const categorias = ['Todos', ...new Set(activos.map((p) => p.categoria))]
  const categoria = categorias.includes(c.categoria) ? c.categoria : 'Todos'
  const lista = c.modo === 'elegir' ? activos.filter((p) => c.elegidos.includes(p.id))
    : activos.filter((p) => (!c.soloStock || p.stock > 0) && (categoria === 'Todos' || p.categoria === categoria))
  const visibles = filtrar(activos, texto, grupo)
  const items = tarjetas(lista, c.colores)
  const filas = c.filas || FILAS[c.porFila]
  const porHoja = c.porFila * filas
  const hojas = Array.from({ length: Math.ceil(items.length / porHoja) }, (_, i) => items.slice(i * porHoja, (i + 1) * porHoja))
  const [grande, chica] = LETRA[c.porFila]
  const marcados = visibles.every((p) => c.elegidos.includes(p.id))

  const papel = useRef(null)
  const [hojaActual, setHojaActual] = useState(0)
  const nombre = `Catálogo Aura Poty${c.titulo ? ` - ${c.titulo}` : ''}`

  async function compartir() {
    setHojaActual(1)
    try {
      // Las fotos se leen de la tablet: se espera un momento a que estén todas.
      const conFoto = items.filter((t) => t.p.imagen).length
      for (let i = 0; i < 25 && papel.current.querySelectorAll('figure > img').length < conFoto; i++) await new Promise((ok) => setTimeout(ok, 200))
      await compartirPdf(nombre, await armarPdf([...papel.current.children], setHojaActual))
    } catch (e) {
      toast.error(e.message)
    }
    setHojaActual(0)
  }

  function guardar() {
    const antes = document.title // El navegador lo usa como nombre del archivo.
    document.title = nombre
    window.addEventListener('afterprint', () => { document.title = antes }, { once: true })
    window.print()
  }
  return (
    <>
      <section className="print:hidden">
        <h1 className="titulo mb-4">Catálogo en PDF</h1>
        <div className="grid xl:grid-cols-2 gap-4 mb-6 items-start">
          <div className="tarjeta p-5 grid gap-4">
            <Opciones titulo="Qué productos" valor={c.modo} alElegir={(modo) => c.poner({ modo })} opciones={[['todo', 'Todos'], ['elegir', 'Los que elija']]} />
            {c.modo === 'todo' ? <>
              <Campo etiqueta="Categoría"><select className="campo" value={categoria} onChange={(e) => c.poner({ categoria: e.target.value })}>{categorias.map((x) => <option key={x}>{x}</option>)}</select></Campo>
              <label className="flex items-center gap-3 min-h-11"><input type="checkbox" className="w-6 h-6 accent-gold-tinta" checked={c.soloStock} onChange={(e) => c.poner({ soloStock: e.target.checked })} /> Solo lo que hay en stock</label>
            </> : <div>
              <Buscador valor={texto} alCambiar={setTexto} />
              <Categorias valor={grupo} alCambiar={setGrupo} />
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <p className="font-medium" role="status">{lista.length} {lista.length === 1 ? 'elegido' : 'elegidos'}</p>
                <span>
                  <button type="button" className="underline p-2" disabled={!visibles.length} onClick={() => { const v = visibles.map((p) => p.id); c.poner({ elegidos: marcados ? c.elegidos.filter((x) => !v.includes(x)) : [...new Set([...c.elegidos, ...v])] }) }}>{marcados && visibles.length ? 'Sacar estos' : 'Elegir estos'}</button>
                  {!!lista.length && <button type="button" className="underline p-2" onClick={() => c.poner({ elegidos: [] })}>Empezar de nuevo</button>}
                </span>
              </div>
              <ul className="max-h-96 overflow-y-auto border border-nude-linea rounded-xl px-3">
                {visibles.map((p) => <li key={p.id} className="border-t first:border-t-0 border-nude-light"><label className="flex items-center gap-3 py-2 min-h-14 cursor-pointer">
                  <input type="checkbox" className="w-6 h-6 shrink-0 accent-gold-tinta" checked={c.elegidos.includes(p.id)} onChange={() => c.alternar(p.id)} />
                  <Foto producto={p} className="w-11 h-11 rounded-lg shrink-0" />
                  <span className="min-w-0"><span className="block font-medium leading-tight">{p.nombre}</span><span className="block text-sm text-tinta-media">{gs(p.precio)}{p.stock <= 0 && ', sin stock'}</span></span>
                </label></li>)}
                {!visibles.length && <Vacio>No hay productos con esa búsqueda.</Vacio>}
              </ul>
            </div>}
          </div>
          <div className="tarjeta p-5 grid gap-4">
            <Opciones titulo="Productos por fila" valor={c.porFila} alElegir={(porFila) => c.poner({ porFila, filas: 0 })} opciones={[1, 2, 3, 4].map((n) => [n, n])} />
            <Opciones titulo="Filas por hoja" valor={filas} alElegir={(x) => c.poner({ filas: x })} opciones={[1, 2, 3, 4, 5].map((n) => [n, n])} />
            <Opciones titulo="Colores" valor={c.colores} alElegir={(colores) => c.poner({ colores })} opciones={[['debajo', 'Debajo de la foto'], ['aparte', 'Una foto por color'], ['no', 'Sin colores']]} />
            <Campo etiqueta="Título (opcional)"><input className="campo" maxLength={60} placeholder="Regalos de fin de año" value={c.titulo} onChange={(e) => c.poner({ titulo: e.target.value })} /></Campo>
            <div>
              <label className="flex items-center gap-3 min-h-11"><input type="checkbox" className="w-6 h-6 accent-gold-tinta" checked={c.conPrecio} onChange={(e) => c.poner({ conPrecio: e.target.checked })} /> Mostrar precios</label>
              <label className="flex items-center gap-3 min-h-11"><input type="checkbox" className="w-6 h-6 accent-gold-tinta" checked={c.conDescripcion} onChange={(e) => c.poner({ conDescripcion: e.target.checked })} /> Mostrar descripción</label>
            </div>
            {EN_TABLETA
              ? <button type="button" className="boton-oro min-h-14 text-lg" disabled={!items.length || !!hojaActual} onClick={compartir}><Share2 size={20} aria-hidden="true" /> {hojaActual ? `Armando hoja ${hojaActual} de ${hojas.length}…` : 'Compartir PDF'}</button>
              : <button type="button" className="boton-oro" disabled={!items.length} onClick={guardar}>Guardar como PDF</button>}
            <p className="text-sm text-tinta-media">Son {items.length} fotos en {hojas.length} {hojas.length === 1 ? 'hoja' : 'hojas'}. {EN_TABLETA ? 'Se abre el menú para mandarlo por WhatsApp o por donde quieras. El PDF se arma sin internet; para mandarlo sí hace falta.' : 'En el cuadro que se abre, elegí “Guardar como PDF”.'}</p>
          </div>
        </div>
      </section>
      {!items.length && <div className="print:hidden"><Vacio>{c.modo === 'elegir' ? 'Elegí por lo menos un producto.' : 'No hay productos para mostrar.'}</Vacio></div>}
      <div ref={papel} className="overflow-x-auto print:overflow-visible">
        {hojas.map((hoja, n) => (
          <section key={n} aria-label={`Hoja ${n + 1}`} className="hoja bg-white flex flex-col shadow mb-4 print:shadow-none print:mb-0">
            <header className="flex items-center gap-3 pb-2 mb-3 border-b-2 border-gold">
              <img src={publico('logo.webp')} alt="" className="w-14 h-14 rounded-full" />
              <div className="flex-1 min-w-0"><p className="font-display font-bold text-2xl leading-none">Aura Poty</p>{c.titulo && <p className="mt-1 leading-tight">{c.titulo}</p>}</div>
              <p className="text-right text-xs leading-snug"><strong className="block">{SITIO}</strong>WhatsApp {WHATSAPP}</p>
            </header>
            <div className="flex-1 min-h-0 grid gap-x-4 gap-y-3" style={{ gridTemplateColumns: `repeat(${c.porFila}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${filas}, minmax(0, 1fr))` }}>
              {hoja.map((t) => (
                <figure key={t.clave} className="flex flex-col min-h-0 text-center">
                  <Foto producto={t.p} className="flex-1 min-h-0 w-full !object-contain !bg-transparent" />
                  <figcaption className="pt-1.5 leading-tight" style={{ fontSize: chica }}>
                    <strong className="line-clamp-2" style={{ fontSize: grande }}>{t.nombre}</strong>
                    {t.p.marca && <span className="block text-tinta-media">{t.p.marca}</span>}
                    {c.conDescripcion && t.p.descripcion && <span className="line-clamp-2 text-tinta-media">{t.p.descripcion}</span>}
                    {!!t.colores.length && <span className="flex flex-wrap justify-center gap-x-2 gap-y-0.5 mt-1">{t.colores.slice(0, 10).map((x, i) => <span key={i} className="inline-flex items-center gap-1">{x.imagen ? <Foto producto={{ ...t.p, imagen: x.imagen }} className="w-5 h-5 rounded" /> : <span className="w-3 h-3 rounded-full border border-tinta-suave" style={{ background: x.hex }} />}{x.nombre}</span>)}{t.colores.length > 10 && <span>y {t.colores.length - 10} más</span>}</span>}
                    {c.conPrecio && <span className="block font-semibold text-gold-tinta" style={{ fontSize: grande }}>{gs(t.p.precio)}</span>}
                  </figcaption>
                </figure>
              ))}
            </div>
            <footer className="pt-2 text-center text-[10px] text-tinta-media">Envíos a todo el Paraguay. {hojas.length > 1 && `Hoja ${n + 1} de ${hojas.length}`}</footer>
          </section>
        ))}
      </div>
    </>
  )
}

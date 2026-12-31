import { useState } from 'react'
import { accionPanel, useApp } from '../estado.js'
import { gs, miles } from '../formato.js'
import { ES_WEB } from '../modo.js'

const CAMPO = { nombre: 'el nombre', marca: 'la marca', descripcion: 'la descripción', precio: 'el precio', costo: 'el costo', categoria: 'la categoría', genero: 'para quién es', emoji: 'el dibujo',
  imagen: 'la foto', colores: 'los colores o sabores', activo: 'si está activo', stock_minimo: 'el stock mínimo', casa_lugar: 'el lugar de salida', casa_lat: 'el lugar de salida en el mapa', casa_lng: 'el lugar de salida en el mapa',
  sale_de: 'de dónde sale', lugar: 'el lugar', lat: 'el lugar en el mapa', lng: 'el lugar en el mapa', fecha: 'el día', hora: 'la hora', personas: 'las personas', estimado: 'el gasto estimado', gastado: 'lo que se gastó', envio: 'las condiciones' }
const NUMEROS = ['precio', 'costo', 'stock_minimo']
const PLATA = ['precio', 'costo', 'estimado', 'gastado']
const ver = (campo, v) => {
  if (v === null || v === '') return 'vacío'
  if (PLATA.includes(campo)) return gs(Number(v))
  if (NUMEROS.includes(campo)) return miles(Number(v))
  if (campo === 'activo') return v === '1' ? 'activo' : 'inactivo'
  if (campo === 'colores') return JSON.parse(v).map((c) => c.nombre).filter(Boolean).join(', ') || 'ninguno'
  if (campo === 'imagen' || ['lat', 'lng', 'casa_lat', 'casa_lng'].includes(campo)) return null
  return v.length > 120 ? `${v.slice(0, 120)}…` : v
}

/** Lo que se cambió en la tablet y en el sistema a la vez: quedó un valor y acá se puede elegir el otro. */
export default function Choques() {
  const { panel, productos, hacer, ir, sinc, recargar } = useApp()
  const [ocupado, setOcupado] = useState(false)
  if (!panel.choques.length && !panel.rechazos.length) return null
  const visto = (c) => accionPanel('choque_visto', { id: c.id })
  const de = async (fn) => { setOcupado(true); await fn(); setOcupado(false) }
  async function usarOtro(c) {
    const v = c.otro
    const ok = c.tabla === 'ofertas' ? await accionPanel('oferta_guardar', { producto_id: c.fila_id, precio: Number(v), dias: 3 })
      : await hacer((n) => n.guardarProducto({ ...productos.find((p) => p.id === c.fila_id), [c.campo]: NUMEROS.includes(c.campo) ? Number(v) : c.campo === 'activo' ? v === '1' : c.campo === 'colores' ? JSON.parse(v) : v }), 'Listo, quedó el otro')
    if (ok) await visto(c)
  }
  return (
    <section className="tarjeta p-5 mb-4 border-2 !border-gold" data-prueba="choques">
      <h2 className="font-semibold text-lg">Para revisar</h2>
      <ul>
        {panel.rechazos.map((r) => <li key={r.id} className="linea"><span className="flex-1">{r.texto}</span><button type="button" className="boton-claro" disabled={ocupado} onClick={() => de(async () => { await sinc.panel.entendido(r.id); await recargar() })}>Entendido</button></li>)}
        {panel.choques.map((c) => {
          const contar = c.campo === 'stock'
          const quedo = !contar && ver(c.campo, c.quedo), otro = !contar && ver(c.campo, c.otro)
          const cambiable = !contar && (c.tabla === 'ofertas' || (c.tabla === 'productos' && productos.some((p) => p.id === c.fila_id)))
          return (
            <li key={c.id} className="linea flex-wrap">
              <span className="flex-1 min-w-64"><strong className="block">{c.nombre}</strong>
                {contar ? 'Se corrigió el stock en la tablet y también en el sistema, y se sumaron las dos correcciones. Contá cuántos hay y corregilo.'
                  : <>Se cambió {c.tabla === 'ofertas' ? 'el precio de oferta' : CAMPO[c.campo] || c.campo} en los dos lados. Quedó lo {c.tabla === 'envio' ? 'de la tablet' : `último, ${c.quedo_de === 'tablet' ? 'de la tablet' : 'del sistema'}`}{quedo && <>: <strong>{quedo}</strong></>}.{otro && <> Lo otro era: <strong>{otro}</strong>.</>}</>}
              </span>
              <span className="flex flex-wrap gap-2">
                {contar && <button type="button" className="boton-oro" onClick={() => ir('productos', { ver: c.fila_id })}>Ver stock</button>}
                {cambiable && <button type="button" className="boton-claro" disabled={ocupado} onClick={() => de(() => usarOtro(c))}>Usar el otro</button>}
                <button type="button" className="boton-claro" disabled={ocupado} onClick={() => de(() => visto(c))}>{contar ? 'Ya lo conté' : 'Dejar así'}</button>
              </span>
            </li>
          )
        })}
      </ul>
      {!ES_WEB && <p className="text-sm text-tinta-media mt-2">Lo que elijas acá sale al sincronizar.</p>}
    </section>
  )
}

import { X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useFoto } from '../datos/fotos.js'
import { miles } from '../formato.js'

export function Foto({ producto, className = '' }) {
  const url = useFoto(producto.imagen)
  return url
    ? <img src={url} alt="" className={`object-cover bg-nude-light ${className}`} />
    : <span className={`flex items-center justify-center bg-nude-light text-2xl ${className}`} aria-hidden="true">{producto.emoji || '✨'}</span>
}

// Campo de guaraníes: muestra los puntos de miles y entrega un entero.
export function Monto({ valor, alCambiar, className = 'campo', ...resto }) {
  return (
    <input {...resto} type="text" inputMode="numeric" autoComplete="off" className={`${className} text-right tabular-nums`}
      value={valor === null || valor === undefined ? '' : miles(valor)}
      onFocus={(e) => e.target.select()}
      onChange={(e) => { const n = e.target.value.replace(/\D/g, '').slice(0, 11); alCambiar(n === '' ? null : Number(n)) }} />
  )
}

export function Campo({ etiqueta, children, className = '' }) {
  return <label className={`block ${className}`}><span className="etiqueta">{etiqueta}</span>{children}</label>
}

export function Ventana({ titulo, alCerrar, children, ancho = 'max-w-lg' }) {
  const caja = useRef(null)
  const cerrar = useRef(alCerrar)
  cerrar.current = alCerrar
  const id = useId()
  useEffect(() => {
    const antes = document.activeElement
    caja.current?.focus()
    const tecla = (e) => {
      if (e.key === 'Escape') cerrar.current()
      if (e.key !== 'Tab') return
      const f = [...caja.current.querySelectorAll('button:not(:disabled), input, select, textarea, a[href]')]
      if (!f.length) return
      const [a, z] = [f[0], f[f.length - 1]]
      if (e.shiftKey && (document.activeElement === a || document.activeElement === caja.current)) { e.preventDefault(); z.focus() }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus() }
    }
    document.addEventListener('keydown', tecla)
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', tecla); document.body.style.overflow = ''; antes?.focus?.() }
  }, [])
  return createPortal(
    <div className="fixed inset-0 z-50 bg-tinta/60 flex items-center justify-center p-4" onPointerDown={(e) => { if (e.target === e.currentTarget) alCerrar() }}>
      <div ref={caja} role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1} className={`bg-white rounded-2xl w-full ${ancho} max-h-[92vh] overflow-y-auto p-6 outline-none`}>
        <div className="flex items-start justify-between gap-4 mb-4">
          <h2 id={id} className="titulo text-[1.7rem]">{titulo}</h2>
          <button type="button" onClick={alCerrar} aria-label="Cerrar ventana" className="p-3 -m-2 rounded-lg hover:bg-nude-light"><X size={22} /></button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  )
}

export function Confirmar({ titulo, texto, si, no = 'Cancelar', alConfirmar, alCerrar }) {
  const [ocupado, setOcupado] = useState(false)
  return (
    <Ventana titulo={titulo} alCerrar={alCerrar}>
      <p className="mb-6">{texto}</p>
      <div className="grid sm:grid-cols-2 gap-3">
        <button type="button" className="boton-claro" onClick={alCerrar}>{no}</button>
        <button type="button" className="boton-oro" disabled={ocupado} onClick={async () => { setOcupado(true); await alConfirmar(); setOcupado(false) }}>{si}</button>
      </div>
    </Ventana>
  )
}

export const Vacio = ({ children }) => <p className="text-tinta-suave py-8 text-center">{children}</p>

import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useApp } from '../estado.js'
import { gs, hora } from '../formato.js'
import { Confirmar, Foto } from './basicas.jsx'

export const comoPago = (v) => (v.efectivo && v.transferencia ? `Efectivo ${gs(v.efectivo)} y transferencia ${gs(v.transferencia)}` : v.transferencia ? 'Transferencia' : 'Efectivo')

export default function Vendidos({ ventas, alCambiar, soloVer = false, estado = false }) {
  const hacer = useApp((s) => s.hacer)
  const [borrar, setBorrar] = useState(null)
  if (!ventas.length) return <p className="text-tinta-suave py-4">Todavía no hay ventas.</p>
  return (
    <>
      <ul>
        {ventas.map((v) => (
          <li key={v.id} className={`linea ${v.anulada_en ? 'text-tinta-suave' : ''}`}>
            <span className="tabular-nums w-12 shrink-0">{hora(v.creado_en)}</span>
            <span className="flex shrink-0 -space-x-3">{v.items.slice(0, 3).map((i) => <Foto key={i.id} producto={i} className="w-11 h-11 rounded-lg border-2 border-white" />)}</span>
            <span className="flex-1 min-w-0">
              <span className={v.anulada_en ? 'line-through' : ''}>{v.items.map((i) => `${i.cantidad} x ${i.nombre}`).join(', ')}</span>
              <span className="block text-sm text-tinta-media">{v.anulada_en ? 'Borrada, el stock volvió' : comoPago(v)}{estado && !v.sincronizado && <strong className="text-gold-tinta">. Falta sincronizar</strong>}</span>
            </span>
            <strong className={`tabular-nums whitespace-nowrap ${v.anulada_en ? 'line-through font-normal' : ''}`}>{gs(v.total)}</strong>
            {!soloVer && (v.anulada_en ? <span className="w-24" /> : (
              <button type="button" className="w-24 min-h-11 flex items-center justify-center gap-1.5 text-alerta font-medium rounded-lg hover:bg-nude-light" onClick={() => setBorrar(v)}><Trash2 size={18} /> Borrar</button>
            ))}
          </li>
        ))}
      </ul>
      {borrar && <Confirmar titulo="¿Borrar esta venta?" texto={`${borrar.items.map((i) => `${i.cantidad} x ${i.nombre}`).join(', ')}, ${gs(borrar.total)}. El stock vuelve y la venta queda tachada en la lista.`}
        si="Sí, borrar" no="No, dejarla" alCerrar={() => setBorrar(null)}
        alConfirmar={async () => { if (await hacer((n) => n.anularVenta(borrar.id), 'Venta borrada')) alCambiar?.(); setBorrar(null) }} />}
    </>
  )
}

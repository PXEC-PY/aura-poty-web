import { Plus } from 'lucide-react'
import { useApp, usePuedeCargar } from '../estado.js'
import { fecha, gs } from '../formato.js'
import { ES_WEB } from '../modo.js'
import { Vacio } from '../piezas/basicas.jsx'

const ESTADO = { preparada: 'Preparada', abierta: 'Abierta', cerrada: 'Terminada' }

export default function Ferias() {
  const { ferias, ir } = useApp()
  const puede = usePuedeCargar()
  const abrir = (f) => ir(ES_WEB ? (f.estado === 'preparada' && puede ? 'prepararFeria' : 'resumenFeria') : { preparada: 'prepararFeria', abierta: 'modoFeria', cerrada: 'resumenFeria' }[f.estado], { id: f.id })
  return (
    <>
      <header className="flex items-center justify-between gap-3 mb-4"><h1 className="titulo">Ferias</h1>{puede && <button type="button" className="boton-oro" onClick={() => ir('prepararFeria')}><Plus size={20} /> Nueva feria</button>}</header>
      {!ferias.length && <div className="tarjeta"><Vacio>Todavía no hay ferias.{puede && ' Prepará la primera.'}</Vacio></div>}
      {ES_WEB && puede && <p className="text-tinta-media mb-3">Acá preparás las ferias y corregís sus gastos. Empezarlas, vender y terminarlas se hace en la tablet, después de tocar Sincronizar.</p>}
      <div className="grid gap-3">
        {ferias.map((f) => (
          <button type="button" key={f.id} onClick={() => abrir(f)} className="tarjeta p-5 text-left flex flex-wrap items-center gap-x-6 gap-y-2 hover:border-gold-dark">
            <span className="flex-1 min-w-48"><strong className="text-lg block">{f.nombre}</strong><span className="text-tinta-media">{fecha(f.fecha)}{f.hora && `, ${f.hora}`}{f.lugar && ` · ${f.lugar}`}</span></span>
            {f.estado === 'preparada'
              ? <span>Gastos estimados: <strong>{gs(f.totalGastos)}</strong></span>
              : <><span>Ventas<strong className="block tabular-nums">{gs(f.ventas)}</strong></span><span>Ganancia<strong className={`block tabular-nums ${f.ganancia < 0 ? 'text-alerta' : 'text-sage-tinta'}`}>{gs(f.ganancia)}</strong></span></>}
            <span className={`rounded-full px-3 py-1 text-sm font-medium ${f.estado === 'cerrada' ? 'bg-nude-light' : 'bg-gold'}`}>{ESTADO[f.estado]}</span>
          </button>
        ))}
      </div>
    </>
  )
}

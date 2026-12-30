import { useEffect, useState } from 'react'
import { useApp } from '../estado.js'
import { fecha, gs, periodoMes, PERIODO_TODO } from '../formato.js'
import { Campo, Foto, Vacio } from '../piezas/basicas.jsx'

const COLOR = ['#c9a874', '#456142']

function frase(a, b) {
  if (a.ganancia === b.ganancia) return `${a.nombre} y ${b.nombre} dejaron lo mismo.`
  const [m, p] = a.ganancia > b.ganancia ? [a, b] : [b, a]
  const mas = `${m.nombre} dejó ${gs(m.ganancia - p.ganancia)} más que ${p.nombre}`
  if (m.ventas >= p.ventas) return `${mas}.`
  const difs = [['stand o mesa', p.gasto.stand - m.gasto.stand], ['combustible', p.gasto.combustible - m.gasto.combustible]].sort((x, y) => y[1] - x[1])
  return `${mas}, aunque vendió menos.${difs[0][1] > 0 ? ` En ${p.nombre} se gastó ${gs(difs[0][1])} más en ${difs[0][0]}.` : ''}`
}

export default function Comparar() {
  const ferias = useApp((s) => s.ferias).filter((f) => f.estado === 'cerrada')
  const [ids, setIds] = useState([ferias[1]?.id, ferias[0]?.id])
  const par = ids.map((id) => ferias.find((f) => f.id === id)).filter(Boolean)
  const chicos = [['Costo de productos', (f) => gs(f.costo)], ['Comida', (f) => gs(f.gasto.comida)], ['Otros gastos', (f) => gs(f.gasto.otros)], ['Total de gastos', (f) => gs(f.totalGastos)], ['Productos vendidos', (f) => f.unidades], ['Ventas hechas', (f) => f.compras], ['Personas que se acercaron', (f) => f.personas ?? 'Sin anotar']]
  return (
    <>
      <h1 className="titulo mb-4">Comparar ferias</h1>
      {ferias.length < 2 ? <div className="tarjeta mb-6"><Vacio>Hacen falta dos ferias terminadas para comparar.</Vacio></div> : (
        <>
          <div className="grid sm:grid-cols-2 gap-3 mb-4">
            {[0, 1].map((k) => <Campo key={k} etiqueta={<><span className="inline-block w-3.5 h-3.5 rounded mr-2 align-[-2px]" style={{ background: COLOR[k] }} />{k ? 'Segunda feria' : 'Primera feria'}</>}>
              <select className="campo" value={ids[k]} onChange={(e) => setIds((x) => x.map((v, j) => (j === k ? e.target.value : v)))}>{ferias.map((f) => <option key={f.id} value={f.id} disabled={f.id === ids[1 - k]}>{f.nombre}, {fecha(f.fecha)}</option>)}</select></Campo>)}
          </div>
          <p className="bg-nude-light border border-gold rounded-2xl p-4 mb-4 text-lg font-medium" data-prueba="frase">{frase(...par)}</p>
          <div className="grid md:grid-cols-2 gap-4 mb-4">
            {[['Cuánto se vendió', (f) => f.ventas], ['Cuánto se ganó', (f) => f.ganancia], ['Combustible', (f) => f.gasto.combustible], ['Stand o mesa', (f) => f.gasto.stand]].map(([t, v]) => (
              <section key={t} className="tarjeta p-5"><h2 className="font-semibold text-lg mb-3">{t}</h2><Barras filas={par.map((f, k) => ({ id: f.id, t: f.nombre, n: v(f), v: gs(v(f)), color: COLOR[k] }))} /></section>
            ))}
          </div>
          <div className="tarjeta overflow-x-auto mb-8 text-sm"><table className="w-full text-right tabular-nums">
            <thead><tr><th scope="col" className="text-left font-medium p-3">Otros datos</th>{par.map((f) => <th scope="col" key={f.id} className="font-medium p-3">{f.nombre}</th>)}</tr></thead>
            <tbody>{chicos.map(([t, v]) => <tr key={t} className="border-t border-nude-light"><th scope="row" className="text-left font-normal p-3">{t}</th>{par.map((f) => <td key={f.id} className="p-3">{v(f)}</td>)}</tr>)}</tbody>
          </table></div>
        </>
      )}
      <Ranking />
    </>
  )
}

function Barras({ filas }) {
  const max = Math.max(1, ...filas.map((f) => Math.abs(f.n)))
  return filas.map((f) => (
    <div key={f.id} className="mb-3 last:mb-0" title={`${f.t}: ${f.v}`}>
      <div className="flex justify-between gap-3 mb-1"><span className="flex items-center gap-2 min-w-0">{f.p && <Foto producto={f.p} className="w-9 h-9 rounded-md" />}{f.t}</span><strong className={`whitespace-nowrap tabular-nums ${f.n < 0 ? 'text-alerta' : ''}`}>{f.v}</strong></div>
      <div className="h-3 bg-nude-light"><div className="h-3 rounded-r" style={{ width: `${(Math.abs(f.n) / max) * 100}%`, background: f.n < 0 ? '#b02a1c' : f.color }} /></div>
    </div>
  ))
}

function Ranking() {
  const { nucleo, productos } = useApp()
  const [por, setPor] = useState('unidades')
  const [periodo, setPeriodo] = useState('todo')
  const [filas, setFilas] = useState([])
  useEffect(() => {
    const h = new Date()
    let vivo = true
    nucleo.ranking(periodo === 'mes' ? periodoMes(h.getFullYear(), h.getMonth()) : PERIODO_TODO).then((x) => { if (vivo) setFilas(x) })
    return () => { vivo = false }
  }, [nucleo, periodo, productos])
  const orden = [...filas].sort((a, b) => b[por] - a[por]).slice(0, 10)
  return (
    <section className="tarjeta p-5">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
        <h2 className="titulo">Ranking de productos</h2>
        <div className="flex gap-3">
          <Campo etiqueta="Ordenar por"><select className="campo" value={por} onChange={(e) => setPor(e.target.value)}><option value="unidades">Más vendidos</option><option value="ganancia">Más ganancia</option></select></Campo>
          <Campo etiqueta="Período"><select className="campo" value={periodo} onChange={(e) => setPeriodo(e.target.value)}><option value="todo">Desde el principio</option><option value="mes">Este mes</option></select></Campo>
        </div>
      </div>
      {orden.length ? <Barras filas={orden.map((p) => ({ id: p.id, t: p.nombre, p, n: p[por], v: por === 'unidades' ? `${p.unidades} unid.` : gs(p.ganancia), color: COLOR[0] }))} /> : <Vacio>No hubo ventas.</Vacio>}
    </section>
  )
}

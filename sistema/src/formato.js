export const miles = (n) => String(Math.abs(n)).replace(/\B(?=(\d{3})+$)/g, '.')
export const gs = (n) => `${n < 0 ? '− ' : ''}Gs. ${miles(n)}`

const dos = (n) => String(n).padStart(2, '0')
export const diaLocal = (d = new Date()) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`
export const fecha = (dia) => { const [a, m, d] = dia.split('-'); return `${d}/${m}/${a}` }
export const hora = (iso) => { const d = new Date(iso); return `${dos(d.getHours())}:${dos(d.getMinutes())}` }
export const fechaHora = (iso) => { const d = new Date(iso); return `${dos(d.getDate())}/${dos(d.getMonth() + 1)}/${d.getFullYear()} ${hora(iso)}` }

export const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']
export function periodoMes(anio, mes) {
  const a = new Date(anio, mes, 1), b = new Date(anio, mes + 1, 1)
  return { desde: a.toISOString(), hasta: b.toISOString(), fechaDesde: diaLocal(a), fechaHasta: diaLocal(b) }
}
export const PERIODO_TODO = { desde: '1970', hasta: '9999', fechaDesde: '1970-01-01', fechaHasta: '9999-12-31' }

export const sinAcentos = (t) => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
export const NOMBRE_GASTO = { combustible: 'Combustible', comida: 'Comida', stand: 'Stand o mesa', otros: 'Otros' }

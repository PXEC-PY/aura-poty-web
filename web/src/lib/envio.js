// Delivery gratis: las condiciones las pone la dueña en el sistema. Alcanza con cumplir una.
const COSMETICOS = ['Maquillaje', 'Skincare', 'Cuidado personal']
const gs = (n) => `Gs. ${n.toLocaleString('es-PY')}`

export function condiciones(e) {
  return [e.desde > 0 && `desde ${gs(e.desde)}`, e.cosmeticos > 0 && `llevando ${e.cosmeticos} cosméticos`].filter(Boolean).join(' o ')
}

export function estadoEnvio(e, items) {
  if (!e || !items.length) return null
  const total = items.reduce((n, i) => n + i.price * i.quantity, 0)
  const cosmeticos = items.reduce((n, i) => n + (COSMETICOS.includes(i.category) ? i.quantity : 0), 0)
  if ((e.desde > 0 && total >= e.desde) || (e.cosmeticos > 0 && cosmeticos >= e.cosmeticos)) return { gratis: true, parte: 1 }
  const faltan = e.cosmeticos - cosmeticos
  return {
    gratis: false,
    parte: Math.max(e.desde > 0 ? total / e.desde : 0, e.cosmeticos > 0 ? cosmeticos / e.cosmeticos : 0),
    falta: [e.desde > 0 && gs(e.desde - total), e.cosmeticos > 0 && `${faltan} ${faltan === 1 ? 'cosmético' : 'cosméticos'}`].filter(Boolean).join(' o '),
  }
}

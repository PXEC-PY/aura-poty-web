// El mismo código arma dos cosas:
// - la app que vende (tablet, y tu PC con npm run dev)
// - la web para mirar desde el teléfono o la notebook (npm run paquete), que solo consulta
export const ES_WEB = import.meta.env.MODE === 'web'
export const publico = (ruta) => `${import.meta.env.BASE_URL}${ruta}`

export const VERSION = __VERSION__
export const esMasNueva = (otra, esta = VERSION) => {
  const [a, b] = [otra, esta].map((v) => String(v).split('.').map(Number))
  return a[0] > b[0] || (a[0] === b[0] && (a[1] || 0) > (b[1] || 0))
}

// El mismo código arma dos cosas:
// - la app que vende (tablet, y tu PC con npm run dev)
// - la web para mirar desde el teléfono o la notebook (npm run paquete), que solo consulta
export const ES_WEB = import.meta.env.MODE === 'web'
export const publico = (ruta) => `${import.meta.env.BASE_URL}${ruta}`

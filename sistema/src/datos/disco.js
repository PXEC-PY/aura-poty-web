// Guardado en el navegador para la etapa 1 (IndexedDB): la base SQLite entera y las fotos.
// En la etapa 2 las fotos pasan a archivos en la tablet; la base guarda la misma ruta.
let conexion
function abrir() {
  conexion ??= new Promise((ok, mal) => {
    const r = indexedDB.open('aura-poty-sistema', 1)
    r.onupgradeneeded = () => { r.result.createObjectStore('base'); r.result.createObjectStore('fotos') }
    r.onsuccess = () => ok(r.result)
    r.onerror = () => mal(r.error)
  })
  return conexion
}

async function operar(almacen, modo, fn) {
  const idb = await abrir()
  return new Promise((ok, mal) => {
    const t = idb.transaction(almacen, modo, { durability: 'strict' })
    const pedido = fn(t.objectStore(almacen))
    t.oncomplete = () => ok(pedido?.result)
    t.onerror = t.onabort = () => mal(t.error)
  })
}

export const leerBase = () => operar('base', 'readonly', (a) => a.get('sqlite'))
export const guardarBase = (bytes) => operar('base', 'readwrite', (a) => a.put(bytes, 'sqlite'))
export const leerFoto = (ruta) => operar('fotos', 'readonly', (a) => a.get(ruta))
export const guardarFoto = (ruta, blob) => operar('fotos', 'readwrite', (a) => a.put(blob, ruta))
export async function borrarTodo() {
  await operar('fotos', 'readwrite', (a) => a.clear())
  await operar('base', 'readwrite', (a) => a.clear())
}

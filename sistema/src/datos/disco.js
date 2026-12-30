// Dónde se guardan las cosas. En el navegador, IndexedDB: la base SQLite entera y las fotos.
// En la tablet, archivos (tableta.js). La base guarda la misma ruta de foto en los dos casos.
import * as tableta from './tableta.js'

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
export const leerFoto = tableta.EN_TABLETA ? tableta.leerFoto : (ruta) => operar('fotos', 'readonly', (a) => a.get(ruta))
export const guardarFoto = tableta.EN_TABLETA ? tableta.guardarFoto : (ruta, blob) => operar('fotos', 'readwrite', (a) => a.put(blob, ruta))
export const borrarTodo = tableta.EN_TABLETA ? tableta.borrarTodo : async () => {
  await operar('fotos', 'readwrite', (a) => a.clear())
  await operar('base', 'readwrite', (a) => a.clear())
}

import initSqlJs from 'sql.js'
import wasm from 'sql.js/dist/sql-wasm-browser.wasm?url'
import { guardarBase, leerBase } from './disco.js'
import { crearNucleo, prepararBase } from './nucleo.js'
import { crearConexion } from './sqlite.js'

export const NEGOCIO_ID = 'aura-poty'

// Dos pestañas a la vez se pisarían los datos: la segunda no abre.
function tomarTurno() {
  if (!navigator.locks) return Promise.resolve(true)
  return new Promise((ok) => {
    navigator.locks.request('aura-poty-sistema', { ifAvailable: true }, (candado) => {
      ok(!!candado)
      if (candado) return new Promise(() => {})
    })
  })
}

export async function abrirSistema() {
  if (!(await tomarTurno())) throw new Error('El sistema ya está abierto en otra pestaña. Cerrá esta y seguí en la otra.')
  navigator.storage?.persist?.().catch(() => {})
  const SQL = await initSqlJs({ locateFile: () => wasm })
  const db = crearConexion(SQL, await leerBase(), guardarBase)
  await prepararBase(db, NEGOCIO_ID, 'Aura Poty')
  return { db, nucleo: crearNucleo(db, NEGOCIO_ID) }
}

import wasm from 'sql.js/dist/sql-wasm-browser.wasm?url'
import { guardarBase, leerBase } from './disco.js'
import { guardarFotoNueva, leerFoto } from './fotos.js'
import { crearNucleo, prepararBase } from './nucleo.js'
import { crearSincronizador } from './sincronizar.js'
import { crearConexion } from './sqlite.js'
import { abrirBase, EN_TABLETA } from './tableta.js'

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

async function abrirEnNavegador() {
  if (!(await tomarTurno())) throw new Error('El sistema ya está abierto en otra pestaña. Cerrá esta y seguí en la otra.')
  navigator.storage?.persist?.().catch(() => {})
  const { default: initSqlJs } = await import('sql.js')
  const SQL = await initSqlJs({ locateFile: () => wasm })
  return crearConexion(SQL, await leerBase(), guardarBase)
}

export async function abrirSistema() {
  const db = await (EN_TABLETA ? abrirBase() : abrirEnNavegador())
  await prepararBase(db, NEGOCIO_ID, 'Aura Poty')
  return { db, nucleo: crearNucleo(db, NEGOCIO_ID), sinc: crearSincronizador(db, NEGOCIO_ID, { leer: leerFoto, guardar: guardarFotoNueva }) }
}

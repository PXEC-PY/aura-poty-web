import { expect, it } from 'vitest'
import { planilla } from '../src/datos/historial.js'

it('la copia para Excel: una fila por producto, el pago una sola vez y sin fórmulas', () => {
  const v = { id: 'v1', creado_en: 'x', feria: null, total: 30, efectivo: 10, transferencia: 20, anulada_en: null, sincronizado: 0, items: [{ nombre: '=HYPERLINK("x")', cantidad: 1, precio: 10 }, { nombre: 'Crema; "rica"', cantidad: 2, precio: 10 }] }
  const filas = planilla([v], () => '31/12/2026 10:00').trim().split('\r\n')
  expect(filas).toHaveLength(3)
  expect(filas[1]).toBe(`"31/12/2026 10:00";"Fuera de ferias";"'=HYPERLINK(""x"")";"1";"10";"10";"10";"20";"30";"Vendida";"Falta sincronizar";"v1"`)
  expect(filas[2]).toContain('"Crema; ""rica""";"2";"10";"20";"";"";""')
})

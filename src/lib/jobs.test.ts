// Tests de `filterJobs` y `sortJobs` (cambio `copy-schedules-and-filters`, fase 1).
//
// Cubren "Catálogo de trabajos" de `specs/weekly-schedule-board/spec.md`: los trabajos
// terminados ("Done") se ocultan salvo que se pida mostrarlos.
import { describe, expect, it } from 'vitest'
import { trabajo } from '../test/fabricas'
import { filterJobs, sortJobs } from './jobs'

const ABIERTO = trabajo(1, 'J-1018', 'Revisar tejado')
const TERMINADO = trabajo(2, 'J-1019', 'Cambiar ventanas', 'Done')
const TERMINADO_RARO = trabajo(3, 'J-1020', 'Reparar fuga', '  dOnE ')
const OTRO_ESTADO = trabajo(4, 'J-1021', 'Pintar oficina', 'Closed')
const TODOS = [ABIERTO, TERMINADO, TERMINADO_RARO, OTRO_ESTADO]

const numeros = (jobs: ReturnType<typeof filterJobs>) => jobs.map((job) => job.number)

describe('filterJobs', () => {
  it('con showDone false oculta los trabajos Done, también con espacios y mayúsculas distintas', () => {
    expect(numeros(filterJobs(TODOS, '', false))).toEqual(['J-1018', 'J-1021'])
  })

  it('con showDone true los muestra todos, en el orden recibido', () => {
    expect(numeros(filterJobs(TODOS, '', true))).toEqual(['J-1018', 'J-1019', 'J-1020', 'J-1021'])
  })

  it('con showDone true conserva el orden de sortJobs (número descendente)', () => {
    expect(numeros(filterJobs(sortJobs(TODOS), '', true))).toEqual(['J-1021', 'J-1020', 'J-1019', 'J-1018'])
  })

  it('combina la búsqueda con el filtro: un Done que coincide solo aparece con showDone', () => {
    expect(numeros(filterJobs(TODOS, 'ventanas', false))).toEqual([])
    expect(numeros(filterJobs(TODOS, 'ventanas', true))).toEqual(['J-1019'])
  })

  it('la búsqueda por número y por nombre sigue ignorando mayúsculas y espacios alrededor', () => {
    expect(numeros(filterJobs(TODOS, '  PINTAR ', false))).toEqual(['J-1021'])
    expect(numeros(filterJobs(TODOS, '1018', false))).toEqual(['J-1018'])
  })

  it('no modifica la lista recibida', () => {
    const copia = [...TODOS]

    filterJobs(TODOS, '', false)

    expect(TODOS).toEqual(copia)
  })

  it('con una lista vacía devuelve una lista vacía', () => {
    expect(filterJobs([], '', false)).toEqual([])
  })
})

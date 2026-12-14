// Tests de los manejadores MSW (tareas 3.2 y 3.3 de `schedule-assign`) con `msw/node`.
//
// Cada test parte de un estado limpio: `beforeEach` sustituye los manejadores por
// unos nuevos creados con `createHandlers(createSeed(HOY))`, que tienen su propia
// base en memoria.
//
// Los manejadores usan un comodín de origen (`*/v1/...` y `*/v2/...`). Casi todas las peticiones se
// hacen con `fetch` al mismo origen de jsdom (`http://localhost:3000`), así que no hay
// CORS de por medio; un bloque aparte comprueba que también interceptan otro origen con
// prefijo `/api`.
//
// Caso límite 1 de `docs/api.md`: el orden de `employeesIds` no está garantizado, por
// eso los tests los comparan ordenados.
import { setupServer } from 'msw/node'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { Employee, Job, ScheduleResponse } from '../api/types'
import { createApiClient } from '../api/client'
import { empleado, trabajo } from '../test/fabricas'
import { createHandlers } from './handlers'
import { createSeed } from './seed'

/** Martes 2026-11-03: la semilla arma la semana del 2026-11-01 al 2026-11-07. */
const HOY = new Date(2026, 10, 3)

const TRABAJO_7: Job = trabajo(7, 'J-1024', 'Pintar oficina')

/** Programación 101 de los escenarios del spec, con `jobsId` en lugar del objeto `job` (commit e2737a0). */
const PROGRAMACION_101: ScheduleResponse = {
  jobSchedulesId: 101,
  jobsId: 7,
  date: '2026-11-02',
  startTime: '08:00',
  employeesIds: [3, 5],
  scheduleComment: null,
}

const server = setupServer()

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' })
})

beforeEach(() => {
  server.resetHandlers(...createHandlers(createSeed(HOY)))
})

afterAll(() => {
  server.close()
})

type Semilla = ReturnType<typeof createSeed>

/** Sustituye los manejadores por unos creados con la semilla de `HOY` modificada. */
function usarSemilla(modificar: (semilla: Semilla) => void) {
  const semilla = createSeed(HOY)
  modificar(semilla)
  server.resetHandlers(...createHandlers(semilla))
}

/** Añade a la semilla la programación 101 del spec, con los empleados indicados. */
function conProgramacion101(employeeIds: number[] = [3, 5]) {
  usarSemilla((semilla) => {
    semilla.schedules.push({ ...PROGRAMACION_101, employeesIds: employeeIds })
  })
}

interface Respuesta {
  status: number
  /** Texto del cuerpo, tal cual. */
  texto: string
  /** Cuerpo JSON interpretado, o `undefined` si vino vacío. */
  // oxlint-disable-next-line typescript/no-explicit-any
  cuerpo: any
}

/**
 * Hace una petición al mismo origen de jsdom. `cuerpo` se envía como JSON, salvo que
 * sea `{ crudo }`, que se envía tal cual (para probar cuerpos mal formados).
 */
async function pedir(
  metodo: string,
  ruta: string,
  cuerpo?: unknown,
): Promise<Respuesta> {
  const init: RequestInit = { method: metodo }
  if (cuerpo !== undefined) {
    init.headers = { 'Content-Type': 'application/json' }
    init.body =
      typeof cuerpo === 'object' && cuerpo !== null && 'crudo' in cuerpo
        ? String((cuerpo as { crudo: unknown }).crudo)
        : JSON.stringify(cuerpo)
  }
  const respuesta = await fetch(new URL(ruta, location.href), init)
  const texto = await respuesta.text()
  return { status: respuesta.status, texto, cuerpo: texto === '' ? undefined : JSON.parse(texto) }
}

/** Programaciones de la semana de `HOY`. */
async function semana(): Promise<ScheduleResponse[]> {
  const respuesta = await pedir('GET', '/v2/job-management/schedules?from=2026-11-01&to=2026-11-07')
  expect(respuesta.status).toBe(200)
  return respuesta.cuerpo
}

async function buscarProgramacion(id: number): Promise<ScheduleResponse | undefined> {
  return (await semana()).find((programacion) => programacion.jobSchedulesId === id)
}

const ordenados = (ids: number[]) => [...ids].sort((a, b) => a - b)

/** Comprueba un error 4xx con el cuerpo `{"error": mensaje}` exacto. */
function esperarError(respuesta: Respuesta, status: number, mensaje: string) {
  expect(respuesta.status).toBe(status)
  expect(respuesta.cuerpo).toEqual({ error: mensaje })
}

describe('GET /v1/employee', () => {
  it('Todos: 200 con empleados activos e inactivos', async () => {
    const respuesta = await pedir('GET', '/v1/employee')

    expect(respuesta.status).toBe(200)
    const empleados: Employee[] = respuesta.cuerpo
    expect(empleados).toHaveLength(10)
    expect(empleados.some((empleado) => empleado.status === 'Active')).toBe(true)
    expect(empleados.some((empleado) => empleado.status === 'Terminated')).toBe(true)
  })

  it('cada empleado tiene la forma {employeesId, legalName, employeeNumber, firstName, lastName, status, title, user}', async () => {
    const { cuerpo } = await pedir('GET', '/v1/employee')

    expect(cuerpo).toContainEqual(empleado(3, 'Ana', 'López', 'Labor'))
    for (const empleado of cuerpo as Employee[]) {
      expect(Object.keys(empleado).sort()).toEqual(
        ['employeesId', 'legalName', 'employeeNumber', 'firstName', 'lastName', 'status', 'title', 'user'].sort(),
      )
    }
  })

  it('Solo activos: ?status=Active devuelve solo los activos', async () => {
    const respuesta = await pedir('GET', '/v1/employee?status=Active')

    expect(respuesta.status).toBe(200)
    const empleados: Employee[] = respuesta.cuerpo
    expect(empleados).toHaveLength(8)
    expect(empleados.every((empleado) => empleado.status === 'Active')).toBe(true)
  })

  it('?status=Terminated devuelve solo los inactivos', async () => {
    const respuesta = await pedir('GET', '/v1/employee?status=Terminated')

    expect(respuesta.status).toBe(200)
    expect((respuesta.cuerpo as Employee[]).map((empleado) => empleado.employeesId)).toEqual([10, 9])
  })

  it('ordena por firstName', async () => {
    const { cuerpo } = await pedir('GET', '/v1/employee')

    expect(
      (cuerpo as Employee[]).map((empleado) => `${empleado.firstName} ${empleado.lastName}`),
    ).toEqual([
      'Ana López',
      'Carlos Ruiz',
      'Elena Díaz',
      'Jorge Pérez',
      'Lucía Navarro',
      'Luis Martínez',
      'Marta Gómez',
      'Pedro Sánchez',
      'Raúl Torres',
      'Sofía Romero',
    ])
  })

  it('con el mismo firstName desempata por lastName', async () => {
    usarSemilla((semilla) => {
      semilla.employees.push(
        empleado(12, 'Ana', 'Zapata'),
        empleado(11, 'Ana', 'Abad'),
      )
    })

    const { cuerpo } = await pedir('GET', '/v1/employee?status=Active')

    expect((cuerpo as Employee[]).slice(0, 3).map((empleado) => empleado.employeesId)).toEqual([11, 3, 12])
  })

  it('ordena por firstName y lastName también al filtrar por Terminated', async () => {
    usarSemilla((semilla) => {
      semilla.employees.push(
        empleado(12, 'Lucía', 'Abad', 'Ayudante', 'Terminated'),
        empleado(11, 'Ana', 'Zapata', 'Ayudante', 'Terminated'),
      )
    })

    const { cuerpo } = await pedir('GET', '/v1/employee?status=Terminated')

    expect(
      (cuerpo as Employee[]).map((empleado) => `${empleado.firstName} ${empleado.lastName}`),
    ).toEqual(['Ana Zapata', 'Lucía Abad', 'Lucía Navarro', 'Raúl Torres'])
  })

  it('caso límite 6: ?status=otro da 422 con el mensaje exacto', async () => {
    esperarError(await pedir('GET', '/v1/employee?status=otro'), 422, 'El estado "otro" no es válido')
  })

  it.each([['activo'], ['inactivo'], ['active'], ['TERMINATED']])(
    'los valores viejos o con otras mayúsculas (?status=%s) dan 422',
    async (estado) => {
      esperarError(await pedir('GET', `/v1/employee?status=${estado}`), 422, `El estado "${estado}" no es válido`)
    },
  )
})

describe('GET /v1/job', () => {
  it('devuelve todo el catálogo con la forma {jobsId, number, type, name, address, contractor, contact, status, user}', async () => {
    const respuesta = await pedir('GET', '/v1/job')

    expect(respuesta.status).toBe(200)
    expect(respuesta.cuerpo).toHaveLength(30)
    expect(respuesta.cuerpo).toContainEqual(TRABAJO_7)
    for (const trabajo of respuesta.cuerpo as Job[]) {
      expect(Object.keys(trabajo).sort()).toEqual(
        ['jobsId', 'number', 'type', 'name', 'address', 'contractor', 'contact', 'status', 'user'].sort(),
      )
    }
  })

  it('Trabajos terminados incluidos: devuelve el trabajo con status "Done"', async () => {
    const { cuerpo } = await pedir('GET', '/v1/job')

    const terminados = (cuerpo as Job[]).filter((trabajo) => trabajo.status === 'Done')
    expect(terminados).toEqual([trabajo(30, 'J-1047', 'Revisar ascensor', 'Done')])
  })

  it('ordena por number aunque el catálogo venga desordenado', async () => {
    usarSemilla((semilla) => {
      semilla.jobs.reverse()
    })

    const { cuerpo } = await pedir('GET', '/v1/job')
    const numeros = (cuerpo as Job[]).map((trabajo) => trabajo.number)

    expect(numeros[0]).toBe('J-1018')
    expect(numeros.at(-1)).toBe('J-1047')
    expect(numeros).toEqual([...numeros].sort())
  })
})

describe('GET /v2/job-management/schedules', () => {
  it('Programación con dos empleados: la representación lleva jobsId en lugar del objeto job', async () => {
    usarSemilla((semilla) => {
      semilla.schedules = [PROGRAMACION_101]
    })

    const respuesta = await pedir('GET', '/v2/job-management/schedules?from=2026-11-01&to=2026-11-07')

    expect(respuesta.status).toBe(200)
    expect(respuesta.cuerpo).toHaveLength(1)
    expect(respuesta.cuerpo[0]).not.toHaveProperty('job')
    expect(respuesta.cuerpo[0]).toEqual({
      jobSchedulesId: 101,
      jobsId: 7,
      date: '2026-11-02',
      startTime: '08:00',
      employeesIds: [3, 5],
      scheduleComment: null,
    })
  })

  it('devuelve las programaciones de la semilla con la forma del contrato y un jobsId del catálogo de GET v1/job', async () => {
    const programaciones = await semana()
    const { cuerpo: trabajos } = await pedir('GET', '/v1/job')

    expect(programaciones).toHaveLength(4)
    for (const programacion of programaciones) {
      expect(Object.keys(programacion)).toEqual(
        expect.arrayContaining(['date', 'employeesIds', 'jobSchedulesId', 'jobsId', 'startTime', 'scheduleComment']),
      )
      expect(Object.keys(programacion)).not.toEqual(expect.arrayContaining(['id']))
      expect(Object.keys(programacion)).not.toContain('job')
      expect((trabajos as Job[]).map((trabajo) => trabajo.jobsId)).toContain(programacion.jobsId)
      expect(programacion.startTime).toMatch(/^\d{2}:\d{2}$/)
    }
  })

  it('Semana completa: incluye las del día 7 y excluye las de fuera del rango', async () => {
    const sabado = await pedir('POST', '/v2/job-management/schedules', { jobsId: 1, date: '2026-11-07', startTime: '09:00' })
    const antes = await pedir('POST', '/v2/job-management/schedules', { jobsId: 2, date: '2026-10-31', startTime: '09:00' })
    const despues = await pedir('POST', '/v2/job-management/schedules', { jobsId: 3, date: '2026-11-08', startTime: '09:00' })

    const respuesta = await pedir('GET', '/v2/job-management/schedules?from=2026-11-01&to=2026-11-07')

    expect(respuesta.status).toBe(200)
    const ids = (respuesta.cuerpo as ScheduleResponse[]).map((programacion) => programacion.jobSchedulesId)
    expect(ids).toContain(sabado.cuerpo.jobSchedulesId)
    expect(ids).not.toContain(antes.cuerpo.jobSchedulesId)
    expect(ids).not.toContain(despues.cuerpo.jobSchedulesId)
    expect(ids).toHaveLength(5)
  })

  it('from igual a to devuelve solo ese día', async () => {
    const respuesta = await pedir('GET', '/v2/job-management/schedules?from=2026-11-02&to=2026-11-02')

    expect(respuesta.status).toBe(200)
    expect((respuesta.cuerpo as ScheduleResponse[]).every((programacion) => programacion.date === '2026-11-02')).toBe(true)
    expect(respuesta.cuerpo).toHaveLength(2)
  })

  it('ordena por fecha, hora de inicio e id', async () => {
    // La semilla tiene 1 (02, 07:00), 2 (02, 08:00), 3 (03, 07:00) y 4 (05, 09:30).
    const temprana = await pedir('POST', '/v2/job-management/schedules', { jobsId: 1, date: '2026-11-02', startTime: '06:00' })
    const empate = await pedir('POST', '/v2/job-management/schedules', { jobsId: 2, date: '2026-11-02', startTime: '07:00' })
    const domingo = await pedir('POST', '/v2/job-management/schedules', { jobsId: 3, date: '2026-11-01', startTime: '23:00' })

    const ids = (await semana()).map((programacion) => programacion.jobSchedulesId)

    expect(ids).toEqual([domingo.cuerpo.jobSchedulesId, temprana.cuerpo.jobSchedulesId, 1, empate.cuerpo.jobSchedulesId, 2, 3, 4])
  })

  it('Rango invertido: 422 con el mensaje exacto', async () => {
    esperarError(
      await pedir('GET', '/v2/job-management/schedules?from=2026-11-07&to=2026-11-01'),
      422,
      'La fecha from no puede ser posterior a to',
    )
  })

  it.each([
    ['falta from', '?to=2026-11-07'],
    ['falta to', '?from=2026-11-01'],
    ['faltan los dos', ''],
    ['from no es una fecha', '?from=hoy&to=2026-11-07'],
    ['to con mes 13', '?from=2026-11-01&to=2026-13-01'],
    ['to con un día que no existe', '?from=2026-02-01&to=2026-02-30'],
    ['from con hora', '?from=2026-11-01T00:00&to=2026-11-07'],
  ])('422 cuando %s', async (_descripcion, query) => {
    esperarError(
      await pedir('GET', `/v2/job-management/schedules${query}`),
      422,
      'Los parámetros from y to deben ser fechas AAAA-MM-DD',
    )
  })
})

describe('GET /v1/drEmployee/hours-summary', () => {
  it('200 con las horas de la semilla: Marta 32.5, Jorge 40 y Ana 12', async () => {
    const respuesta = await pedir('GET', '/v1/drEmployee/hours-summary?startDate=2026-11-01&endDate=2026-11-07')

    expect(respuesta.status).toBe(200)
    expect(respuesta.cuerpo).toEqual([
      { employeesId: 1, name: 'Marta Gómez', totalHrs: 32.5 },
      { employeesId: 2, name: 'Jorge Pérez', totalHrs: 40 },
      { employeesId: 3, name: 'Ana López', totalHrs: 12 },
    ])
  })

  it('startDate igual a endDate es válido', async () => {
    const respuesta = await pedir('GET', '/v1/drEmployee/hours-summary?startDate=2026-11-02&endDate=2026-11-02')

    expect(respuesta.status).toBe(200)
  })

  it.each([
    ['falta startDate', '?endDate=2026-11-07'],
    ['falta endDate', '?startDate=2026-11-01'],
    ['faltan los dos', ''],
    ['startDate no es una fecha', '?startDate=hoy&endDate=2026-11-07'],
  ])('422 con { error } cuando %s', async (_descripcion, query) => {
    const respuesta = await pedir('GET', `/v1/drEmployee/hours-summary${query}`)

    expect(respuesta.status).toBe(422)
    expect(typeof respuesta.cuerpo.error).toBe('string')
    expect(Object.keys(respuesta.cuerpo)).toEqual(['error'])
  })
})

describe('POST /v2/job-management/schedules', () => {
  it('Creación válida: 201 con la nueva programación y employeesIds vacío', async () => {
    const respuesta = await pedir('POST', '/v2/job-management/schedules', {
      jobsId: 7,
      date: '2026-11-02',
      startTime: '07:00',
    })

    expect(respuesta.status).toBe(201)
    expect(respuesta.cuerpo).toEqual({
      jobSchedulesId: expect.any(Number),
      jobsId: 7,
      date: '2026-11-02',
      startTime: '07:00',
      employeesIds: [],
      scheduleComment: null,
    })
    expect(await buscarProgramacion(respuesta.cuerpo.jobSchedulesId)).toEqual(respuesta.cuerpo)
  })

  it('asigna un id nuevo, distinto de los de la semilla', async () => {
    const respuesta = await pedir('POST', '/v2/job-management/schedules', { jobsId: 1, date: '2026-11-03', startTime: '10:00' })

    expect([1, 2, 3, 4]).not.toContain(respuesta.cuerpo.jobSchedulesId)
  })

  it('crea con los employeesIds enviados', async () => {
    const respuesta = await pedir('POST', '/v2/job-management/schedules', {
      jobsId: 7,
      date: '2026-11-02',
      startTime: '10:00',
      employeesIds: [5, 3],
    })

    expect(respuesta.status).toBe(201)
    expect(ordenados(respuesta.cuerpo.employeesIds)).toEqual([3, 5])
  })

  it('Mismo trabajo y día repetidos: 201 y quedan dos programaciones del trabajo 7', async () => {
    usarSemilla((semilla) => {
      semilla.schedules = [PROGRAMACION_101]
    })

    const respuesta = await pedir('POST', '/v2/job-management/schedules', {
      jobsId: 7,
      date: '2026-11-02',
      startTime: '08:00',
    })

    expect(respuesta.status).toBe(201)
    const delDia = (await semana()).filter(
      (programacion) => programacion.jobsId === 7 && programacion.date === '2026-11-02',
    )
    expect(delDia).toHaveLength(2)
    expect(new Set(delDia.map((programacion) => programacion.jobSchedulesId)).size).toBe(2)
  })

  it('Empleado inactivo: 422 y no se crea la programación', async () => {
    const respuesta = await pedir('POST', '/v2/job-management/schedules', {
      jobsId: 7,
      date: '2026-11-02',
      startTime: '10:00',
      employeesIds: [3, 9],
    })

    esperarError(respuesta, 422, 'El empleado 9 está inactivo')
    expect(await semana()).toHaveLength(4)
  })

  it('Empleado inactivo: el 10 (Terminated) solo también da 422', async () => {
    const respuesta = await pedir('POST', '/v2/job-management/schedules', {
      jobsId: 7,
      date: '2026-11-02',
      startTime: '10:00',
      employeesIds: [10],
    })

    esperarError(respuesta, 422, 'El empleado 10 está inactivo')
    expect(await semana()).toHaveLength(4)
  })

  it('un empleado que pasa a Terminated en la semilla ya no se puede asignar al crear', async () => {
    usarSemilla((semilla) => {
      semilla.employees[2] = { ...semilla.employees[2], status: 'Terminated' }
    })

    const respuesta = await pedir('POST', '/v2/job-management/schedules', {
      jobsId: 7,
      date: '2026-11-02',
      startTime: '10:00',
      employeesIds: [3],
    })

    esperarError(respuesta, 422, 'El empleado 3 está inactivo')
  })

  it('caso límite 4: ignora los ids repetidos y la respuesta no los trae', async () => {
    const respuesta = await pedir('POST', '/v2/job-management/schedules', {
      jobsId: 7,
      date: '2026-11-02',
      startTime: '10:00',
      employeesIds: [3, 3, 5, 3],
    })

    expect(respuesta.status).toBe(201)
    expect(ordenados(respuesta.cuerpo.employeesIds)).toEqual([3, 5])
  })

  it.each<[string, Record<string, unknown>, string]>([
    ['el trabajo no existe', { jobsId: 999, date: '2026-11-02', startTime: '07:00' }, 'No existe el trabajo 999'],
    ['falta la fecha', { jobsId: 7, startTime: '07:00' }, 'La fecha no es válida'],
    ['la fecha no existe', { jobsId: 7, date: '2026-02-30', startTime: '07:00' }, 'La fecha no es válida'],
    ['la fecha no es AAAA-MM-DD', { jobsId: 7, date: '02/11/2026', startTime: '07:00' }, 'La fecha no es válida'],
    ['falta la hora', { jobsId: 7, date: '2026-11-02' }, 'La hora debe tener el formato HH:mm'],
    ['la hora no tiene dos dígitos', { jobsId: 7, date: '2026-11-02', startTime: '7:00' }, 'La hora debe tener el formato HH:mm'],
    ['la hora es 24:00', { jobsId: 7, date: '2026-11-02', startTime: '24:00' }, 'La hora debe tener el formato HH:mm'],
    [
      'caso límite 5: la hora trae segundos',
      { jobsId: 7, date: '2026-11-02', startTime: '08:00:00' },
      'La hora debe tener el formato HH:mm',
    ],
    [
      'un empleado no existe',
      { jobsId: 7, date: '2026-11-02', startTime: '07:00', employeesIds: [3, 999] },
      'No existe el empleado 999',
    ],
    ['falta jobsId', { date: '2026-11-02', startTime: '07:00' }, 'El cuerpo de la petición no es válido'],
    [
      'employeesIds no es una lista',
      { jobsId: 7, date: '2026-11-02', startTime: '07:00', employeesIds: 3 },
      'El cuerpo de la petición no es válido',
    ],
  ])('422 sin crear nada cuando %s', async (_descripcion, cuerpo, mensaje) => {
    esperarError(await pedir('POST', '/v2/job-management/schedules', cuerpo), 422, mensaje)
    expect(await semana()).toHaveLength(4)
  })

  it('422 cuando el cuerpo no es JSON', async () => {
    esperarError(
      await pedir('POST', '/v2/job-management/schedules', { crudo: '{"jobsId": 7,' }),
      422,
      'El cuerpo de la petición no es válido',
    )
  })
})

describe('POST /v2/job-management/schedules/copy (tarea 3.2 de `copy-schedules-and-filters`)', () => {
  const RUTA_COPIA = '/v2/job-management/schedules/copy'
  // El trabajo 7 es J-1024 y el 14 es J-1031. La semilla se queda solo con las programaciones
  // del lunes 2026-11-02 de cada escenario; el destino es el martes 2026-11-03.
  const ORIGINAL_101: ScheduleResponse = {
    jobSchedulesId: 101,
    jobsId: 7,
    date: '2026-11-02',
    startTime: '07:00',
    employeesIds: [3, 5],
    scheduleComment: 'Llevar escalera',
  }
  const ORIGINAL_102: ScheduleResponse = {
    jobSchedulesId: 102,
    jobsId: 14,
    date: '2026-11-02',
    startTime: '06:30',
    employeesIds: [3],
    scheduleComment: null,
  }

  /** Semilla con solo las programaciones indicadas y, opcionalmente, ajustes sobre empleados o ausencias. */
  function conOriginales(programaciones: ScheduleResponse[], ajustar?: (semilla: Semilla) => void) {
    usarSemilla((semilla) => {
      semilla.schedules = programaciones.map((programacion) => ({ ...programacion }))
      ajustar?.(semilla)
    })
  }

  const copiar = (ids: number[], date = '2026-11-03') => pedir('POST', RUTA_COPIA, { jobSchedulesIds: ids, date })

  it('Copiar dos programaciones: 201 con las copias ordenadas por hora, ids nuevos y fecha destino', async () => {
    conOriginales([ORIGINAL_101, ORIGINAL_102])

    const respuesta = await copiar([101, 102])

    expect(respuesta.status).toBe(201)
    const copias = respuesta.cuerpo as ScheduleResponse[]
    expect(copias).toHaveLength(2)
    expect(copias.map((copia) => [copia.jobsId, copia.startTime])).toEqual([
      [14, '06:30'],
      [7, '07:00'],
    ])
    expect(copias.map((copia) => ordenados(copia.employeesIds))).toEqual([[3], [3, 5]])
    expect(copias.map((copia) => copia.scheduleComment)).toEqual([null, 'Llevar escalera'])
    for (const copia of copias) {
      expect(copia.date).toBe('2026-11-03')
      expect([101, 102]).not.toContain(copia.jobSchedulesId)
    }
    expect(new Set(copias.map((copia) => copia.jobSchedulesId)).size).toBe(2)
  })

  it('las copias aparecen después en GET schedules y las originales no cambian', async () => {
    conOriginales([ORIGINAL_101, ORIGINAL_102])

    const respuesta = await copiar([101, 102])

    const programaciones = await semana()
    expect(programaciones).toHaveLength(4)
    for (const copia of respuesta.cuerpo as ScheduleResponse[]) {
      expect(programaciones).toContainEqual(copia)
    }
    expect(await buscarProgramacion(101)).toEqual(ORIGINAL_101)
    expect(await buscarProgramacion(102)).toEqual(ORIGINAL_102)
  })

  it('Ausente en el destino: el empleado 5 ausente el 2026-11-06 no se copia', async () => {
    conOriginales([ORIGINAL_101], (semilla) => {
      semilla.absences.push({
        employeeAbsencesId: 50,
        employeesId: 5,
        date: '2026-11-06',
        absenceType: 'Off',
        absenceComment: null,
      })
    })

    const respuesta = await copiar([101], '2026-11-06')

    expect(respuesta.status).toBe(201)
    expect(respuesta.cuerpo[0].employeesIds).toEqual([3])
    expect(respuesta.cuerpo[0].date).toBe('2026-11-06')
  })

  it('la ausencia de otro día no quita empleados de la copia', async () => {
    conOriginales([ORIGINAL_101], (semilla) => {
      semilla.absences.push({
        employeeAbsencesId: 50,
        employeesId: 5,
        date: '2026-11-06',
        absenceType: 'Off',
        absenceComment: null,
      })
    })

    const respuesta = await copiar([101], '2026-11-04')

    expect(ordenados(respuesta.cuerpo[0].employeesIds)).toEqual([3, 5])
  })

  it('un empleado Terminated de la original no se copia', async () => {
    conOriginales([{ ...ORIGINAL_101, employeesIds: [3, 9] }])

    const respuesta = await copiar([101])

    expect(respuesta.status).toBe(201)
    expect(respuesta.cuerpo[0].employeesIds).toEqual([3])
  })

  it('Trabajo ya programado en el destino: la copia toma la hora por defecto "08:00"', async () => {
    conOriginales([
      ORIGINAL_101,
      { ...ORIGINAL_101, jobSchedulesId: 103, date: '2026-11-03', employeesIds: [] },
    ])

    const respuesta = await copiar([101])

    expect(respuesta.status).toBe(201)
    expect(respuesta.cuerpo).toHaveLength(1)
    expect(respuesta.cuerpo[0].startTime).toBe('08:00')
  })

  it('dos originales del mismo trabajo hacia una fecha sin ese trabajo: la segunda toma la hora siguiente a la primera copia', async () => {
    conOriginales([ORIGINAL_101, { ...ORIGINAL_101, jobSchedulesId: 104, startTime: '09:00', employeesIds: [] }])

    const respuesta = await copiar([101, 104])

    expect(respuesta.status).toBe(201)
    expect((respuesta.cuerpo as ScheduleResponse[]).map((copia) => copia.startTime)).toEqual(['07:00', '08:00'])
  })

  it('ids repetidos en la lista: se crea una sola copia', async () => {
    conOriginales([ORIGINAL_101])

    const respuesta = await copiar([101, 101, 101])

    expect(respuesta.status).toBe(201)
    expect(respuesta.cuerpo).toHaveLength(1)
    expect(await semana()).toHaveLength(2)
  })

  it('Una programación inexistente: 422 con {error} y no se crea ninguna copia', async () => {
    conOriginales([ORIGINAL_101])

    const respuesta = await copiar([101, 99999])

    esperarError(respuesta, 422, 'No existe la programación 99999')
    expect(await semana()).toEqual([ORIGINAL_101])
  })

  it.each<[string, unknown]>([
    ['Lista vacía', { jobSchedulesIds: [], date: '2026-11-03' }],
    ['falta jobSchedulesIds', { date: '2026-11-03' }],
    ['jobSchedulesIds no es una lista', { jobSchedulesIds: 101, date: '2026-11-03' }],
    ['falta la fecha', { jobSchedulesIds: [101] }],
    ['la fecha no existe', { jobSchedulesIds: [101], date: '2026-02-30' }],
    ['la fecha no es AAAA-MM-DD', { jobSchedulesIds: [101], date: '03/11/2026' }],
    ['el cuerpo no es JSON', { crudo: '{"jobSchedulesIds": [' }],
  ])('422 sin crear nada cuando %s', async (_descripcion, cuerpo) => {
    conOriginales([ORIGINAL_101])

    const respuesta = await pedir('POST', RUTA_COPIA, cuerpo)

    expect(respuesta.status).toBe(422)
    expect(typeof respuesta.cuerpo.error).toBe('string')
    expect(await semana()).toEqual([ORIGINAL_101])
  })
})

describe('PATCH /v2/job-management/schedules/{id}', () => {
  beforeEach(() => {
    conProgramacion101()
  })

  it('Mover a otro día: 200 con la nueva fecha, la misma hora y los mismos empleados', async () => {
    const respuesta = await pedir('PATCH', '/v2/job-management/schedules/101', { date: '2026-11-04' })

    expect(respuesta.status).toBe(200)
    expect({ ...respuesta.cuerpo, employeesIds: ordenados(respuesta.cuerpo.employeesIds) }).toEqual({
      ...PROGRAMACION_101,
      date: '2026-11-04',
    })
    const guardada = await buscarProgramacion(101)
    expect(guardada?.date).toBe('2026-11-04')
    expect(guardada?.startTime).toBe('08:00')
    expect(ordenados(guardada?.employeesIds ?? [])).toEqual([3, 5])
  })

  it('solo startTime: cambia la hora y conserva la fecha', async () => {
    const respuesta = await pedir('PATCH', '/v2/job-management/schedules/101', { startTime: '10:30' })

    expect(respuesta.status).toBe(200)
    expect(respuesta.cuerpo).toMatchObject({ jobSchedulesId: 101, date: '2026-11-02', startTime: '10:30' })
    expect(ordenados(respuesta.cuerpo.employeesIds)).toEqual([3, 5])
  })

  it('date y startTime a la vez cambian los dos', async () => {
    const respuesta = await pedir('PATCH', '/v2/job-management/schedules/101', {
      date: '2026-11-06',
      startTime: '13:15',
    })

    expect(respuesta.status).toBe(200)
    expect(respuesta.cuerpo).toMatchObject({ date: '2026-11-06', startTime: '13:15', jobsId: 7 })
  })

  it('Programación inexistente: 404 con el mensaje exacto', async () => {
    esperarError(
      await pedir('PATCH', '/v2/job-management/schedules/99999', { date: '2026-11-04' }),
      404,
      'No existe la programación 99999',
    )
  })

  it('caso límite 7: id no numérico da 404', async () => {
    esperarError(
      await pedir('PATCH', '/v2/job-management/schedules/abc', { date: '2026-11-04' }),
      404,
      'No existe la programación abc',
    )
  })

  it('caso límite 3: sin date, startTime ni scheduleComment da 422 y no cambia nada', async () => {
    esperarError(await pedir('PATCH', '/v2/job-management/schedules/101', {}), 422, 'Debes enviar date, startTime o scheduleComment')
    expect(await buscarProgramacion(101)).toEqual(PROGRAMACION_101)
  })

  it.each<[string, Record<string, unknown>, string]>([
    ['la fecha no existe', { date: '2026-02-30' }, 'La fecha no es válida'],
    ['la fecha no es AAAA-MM-DD', { date: '4/11/2026' }, 'La fecha no es válida'],
    ['caso límite 5: la hora trae segundos', { startTime: '08:00:00' }, 'La hora debe tener el formato HH:mm'],
    ['la hora no es válida', { startTime: '25:00' }, 'La hora debe tener el formato HH:mm'],
    [
      'la fecha es válida pero la hora no',
      { date: '2026-11-04', startTime: '8:00' },
      'La hora debe tener el formato HH:mm',
    ],
  ])('422 sin cambios cuando %s', async (_descripcion, cuerpo, mensaje) => {
    esperarError(await pedir('PATCH', '/v2/job-management/schedules/101', cuerpo), 422, mensaje)
    expect(await buscarProgramacion(101)).toEqual(PROGRAMACION_101)
  })

  it('422 sin cambios cuando el cuerpo no es JSON', async () => {
    esperarError(
      await pedir('PATCH', '/v2/job-management/schedules/101', { crudo: '{"date":' }),
      422,
      'El cuerpo de la petición no es válido',
    )
    expect(await buscarProgramacion(101)).toEqual(PROGRAMACION_101)
  })
})

describe('comentario de una programación (tarea 12.1)', () => {
  /** Añade a la semilla la programación 101 con el comentario "Llevar escalera". */
  const conComentario = () =>
    usarSemilla((semilla) => {
      semilla.schedules.push({ ...PROGRAMACION_101, scheduleComment: 'Llevar escalera' })
    })

  it('el GET devuelve scheduleComment: la 1 de la semilla tiene "Llevar escalera" y las demás null', async () => {
    const comentarios = (await semana()).map((programacion) => [programacion.jobSchedulesId, programacion.scheduleComment])

    expect(comentarios).toEqual([
      [1, 'Llevar escalera'],
      [2, null],
      [3, null],
      [4, null],
    ])
  })

  describe('POST', () => {
    it('Creación válida: sin scheduleComment la nueva programación tiene scheduleComment null', async () => {
      const respuesta = await pedir('POST', '/v2/job-management/schedules', { jobsId: 7, date: '2026-11-02', startTime: '07:00' })

      expect(respuesta.status).toBe(201)
      expect(respuesta.cuerpo.scheduleComment).toBeNull()
    })

    it('Creación con comentario: 201 con scheduleComment "Llevar escalera" y se guarda', async () => {
      const respuesta = await pedir('POST', '/v2/job-management/schedules', {
        jobsId: 7,
        date: '2026-11-02',
        startTime: '07:00',
        scheduleComment: 'Llevar escalera',
      })

      expect(respuesta.status).toBe(201)
      expect(respuesta.cuerpo.scheduleComment).toBe('Llevar escalera')
      expect((await buscarProgramacion(respuesta.cuerpo.jobSchedulesId))?.scheduleComment).toBe('Llevar escalera')
    })

    it.each<[string, string | null]>([
      ['null', null],
      ['vacío', ''],
      ['solo espacios', '   '],
      ['solo saltos de línea y tabuladores', '\n\t \n'],
    ])('con scheduleComment %s crea la programación con scheduleComment null', async (_descripcion, comentario) => {
      const respuesta = await pedir('POST', '/v2/job-management/schedules', {
        jobsId: 7,
        date: '2026-11-02',
        startTime: '07:00',
        scheduleComment: comentario,
      })

      expect(respuesta.status).toBe(201)
      expect(respuesta.cuerpo.scheduleComment).toBeNull()
    })

    it('conserva los saltos de línea del comentario', async () => {
      const respuesta = await pedir('POST', '/v2/job-management/schedules', {
        jobsId: 7,
        date: '2026-11-02',
        startTime: '07:00',
        scheduleComment: 'Llevar escalera\nY rodillos',
      })

      expect(respuesta.cuerpo.scheduleComment).toBe('Llevar escalera\nY rodillos')
    })

    it.each<[string, unknown]>([
      ['un número', 5],
      ['un objeto', { texto: 'Llevar escalera' }],
      ['una lista', ['Llevar escalera']],
      ['un booleano', true],
    ])('422 sin crear nada cuando scheduleComment es %s', async (_descripcion, comentario) => {
      esperarError(
        await pedir('POST', '/v2/job-management/schedules', { jobsId: 7, date: '2026-11-02', startTime: '07:00', scheduleComment: comentario }),
        422,
        'El cuerpo de la petición no es válido',
      )
      expect(await semana()).toHaveLength(4)
    })
  })

  describe('PATCH', () => {
    beforeEach(() => {
      conComentario()
    })

    it('Cambiar el comentario: 200 con el nuevo scheduleComment y la misma fecha, hora y empleados', async () => {
      const respuesta = await pedir('PATCH', '/v2/job-management/schedules/101', { scheduleComment: 'Entrar por la puerta trasera' })

      expect(respuesta.status).toBe(200)
      expect({ ...respuesta.cuerpo, employeesIds: ordenados(respuesta.cuerpo.employeesIds) }).toEqual({
        ...PROGRAMACION_101,
        scheduleComment: 'Entrar por la puerta trasera',
      })
      expect(await buscarProgramacion(101)).toMatchObject({
        date: '2026-11-02',
        startTime: '08:00',
        scheduleComment: 'Entrar por la puerta trasera',
      })
    })

    it.each<[string, string | null]>([
      ['solo espacios ("  ")', '  '],
      ['vacío', ''],
      ['null', null],
    ])('Borrar el comentario: con scheduleComment %s responde 200 con scheduleComment null', async (_descripcion, comentario) => {
      const respuesta = await pedir('PATCH', '/v2/job-management/schedules/101', { scheduleComment: comentario })

      expect(respuesta.status).toBe(200)
      expect(respuesta.cuerpo.scheduleComment).toBeNull()
      expect((await buscarProgramacion(101))?.scheduleComment).toBeNull()
    })

    it('Mover a otro día: PATCH con solo date conserva el comentario, la hora y los empleados', async () => {
      const respuesta = await pedir('PATCH', '/v2/job-management/schedules/101', { date: '2026-11-04' })

      expect(respuesta.status).toBe(200)
      expect({ ...respuesta.cuerpo, employeesIds: ordenados(respuesta.cuerpo.employeesIds) }).toEqual({
        ...PROGRAMACION_101,
        date: '2026-11-04',
        scheduleComment: 'Llevar escalera',
      })
    })

    it('PATCH con solo startTime conserva el comentario', async () => {
      const respuesta = await pedir('PATCH', '/v2/job-management/schedules/101', { startTime: '10:30' })

      expect(respuesta.cuerpo).toMatchObject({ startTime: '10:30', scheduleComment: 'Llevar escalera' })
    })

    it('date, startTime y scheduleComment a la vez cambian los tres', async () => {
      const respuesta = await pedir('PATCH', '/v2/job-management/schedules/101', {
        date: '2026-11-06',
        startTime: '13:15',
        scheduleComment: 'Llevar andamio',
      })

      expect(respuesta.status).toBe(200)
      expect(respuesta.cuerpo).toMatchObject({ date: '2026-11-06', startTime: '13:15', scheduleComment: 'Llevar andamio' })
    })

    it('el PUT de empleados conserva el comentario', async () => {
      const respuesta = await pedir('PUT', '/v2/job-management/schedules/101/employees', { employeesIds: [8] })

      expect(respuesta.cuerpo.scheduleComment).toBe('Llevar escalera')
    })

    it('PATCH vacío: 422 "Debes enviar date, startTime o scheduleComment" y el comentario no cambia', async () => {
      esperarError(await pedir('PATCH', '/v2/job-management/schedules/101', {}), 422, 'Debes enviar date, startTime o scheduleComment')
      expect((await buscarProgramacion(101))?.scheduleComment).toBe('Llevar escalera')
    })

    it.each<[string, unknown]>([
      ['un número', 5],
      ['un objeto', { texto: 'Llevar andamio' }],
      ['una lista', ['Llevar andamio']],
      ['un booleano', false],
    ])('422 "El comentario no es válido" sin cambios cuando scheduleComment es %s', async (_descripcion, comentario) => {
      esperarError(await pedir('PATCH', '/v2/job-management/schedules/101', { scheduleComment: comentario }), 422, 'El comentario no es válido')
      expect((await buscarProgramacion(101))?.scheduleComment).toBe('Llevar escalera')
    })

    it('un comentario no válido junto a una fecha válida tampoco cambia la fecha', async () => {
      esperarError(
        await pedir('PATCH', '/v2/job-management/schedules/101', { date: '2026-11-04', scheduleComment: 5 }),
        422,
        'El comentario no es válido',
      )
      expect((await buscarProgramacion(101))?.date).toBe('2026-11-02')
    })

    it('404 si la programación no existe', async () => {
      esperarError(
        await pedir('PATCH', '/v2/job-management/schedules/99999', { scheduleComment: 'Llevar andamio' }),
        404,
        'No existe la programación 99999',
      )
    })
  })
})

describe('DELETE /v2/job-management/schedules/{id}', () => {
  beforeEach(() => {
    conProgramacion101()
  })

  it('Eliminación: 204 sin cuerpo y la 101 ya no aparece en GET /v2/job-management/schedules', async () => {
    const respuesta = await pedir('DELETE', '/v2/job-management/schedules/101')

    expect(respuesta.status).toBe(204)
    expect(respuesta.texto).toBe('')
    const programaciones = await semana()
    expect(programaciones.map((programacion) => programacion.jobSchedulesId)).not.toContain(101)
    expect(programaciones).toHaveLength(4)
  })

  it('no afecta al catálogo ni a otras programaciones del mismo trabajo', async () => {
    await pedir('DELETE', '/v2/job-management/schedules/101')

    const { cuerpo: trabajos } = await pedir('GET', '/v1/job')
    expect(trabajos).toContainEqual(TRABAJO_7)
    expect(trabajos).toHaveLength(30)
    // La semilla tiene las programaciones 1 y 2 del trabajo 7.
    const delTrabajo7 = (await semana()).filter((programacion) => programacion.jobsId === 7)
    expect(delTrabajo7.map((programacion) => programacion.jobSchedulesId)).toEqual([1, 2])
  })

  it('borrar dos veces da 404 la segunda', async () => {
    await pedir('DELETE', '/v2/job-management/schedules/101')

    esperarError(await pedir('DELETE', '/v2/job-management/schedules/101'), 404, 'No existe la programación 101')
  })

  it('404 con el mensaje exacto si no existe', async () => {
    esperarError(await pedir('DELETE', '/v2/job-management/schedules/99999'), 404, 'No existe la programación 99999')
    expect(await semana()).toHaveLength(5)
  })

  it('caso límite 7: id no numérico da 404', async () => {
    esperarError(await pedir('DELETE', '/v2/job-management/schedules/abc'), 404, 'No existe la programación abc')
  })
})

describe('PUT /v2/job-management/schedules/{id}/employees', () => {
  beforeEach(() => {
    conProgramacion101()
  })

  it('Reemplazo: [3, 5] pasa a [5, 8]', async () => {
    const respuesta = await pedir('PUT', '/v2/job-management/schedules/101/employees', { employeesIds: [5, 8] })

    expect(respuesta.status).toBe(200)
    expect({ ...respuesta.cuerpo, employeesIds: ordenados(respuesta.cuerpo.employeesIds) }).toEqual({
      ...PROGRAMACION_101,
      employeesIds: [5, 8],
    })
    expect(ordenados((await buscarProgramacion(101))?.employeesIds ?? [])).toEqual([5, 8])
  })

  it('Conservar un inactivo ya asignado: [9, 5] con [9, 3] da 200 con [9, 3]', async () => {
    conProgramacion101([9, 5])

    const respuesta = await pedir('PUT', '/v2/job-management/schedules/101/employees', { employeesIds: [9, 3] })

    expect(respuesta.status).toBe(200)
    expect(ordenados(respuesta.cuerpo.employeesIds)).toEqual([3, 9])
    expect(ordenados((await buscarProgramacion(101))?.employeesIds ?? [])).toEqual([3, 9])
  })

  it('Agregar un inactivo: 422 y la asignación no cambia', async () => {
    const respuesta = await pedir('PUT', '/v2/job-management/schedules/101/employees', { employeesIds: [9] })

    esperarError(respuesta, 422, 'El empleado 9 está inactivo')
    expect(ordenados((await buscarProgramacion(101))?.employeesIds ?? [])).toEqual([3, 5])
  })

  it('un inactivo ya asignado no permite agregar otro inactivo', async () => {
    conProgramacion101([9])

    const respuesta = await pedir('PUT', '/v2/job-management/schedules/101/employees', { employeesIds: [9, 10] })

    esperarError(respuesta, 422, 'El empleado 10 está inactivo')
    expect((await buscarProgramacion(101))?.employeesIds).toEqual([9])
  })

  it('caso límite 2: con [] deja la programación sin empleados y responde 200', async () => {
    const respuesta = await pedir('PUT', '/v2/job-management/schedules/101/employees', { employeesIds: [] })

    expect(respuesta.status).toBe(200)
    expect(respuesta.cuerpo.employeesIds).toEqual([])
    expect((await buscarProgramacion(101))?.employeesIds).toEqual([])
  })

  it('ignora los ids repetidos', async () => {
    const respuesta = await pedir('PUT', '/v2/job-management/schedules/101/employees', { employeesIds: [5, 8, 5, 8] })

    expect(respuesta.status).toBe(200)
    expect(ordenados(respuesta.cuerpo.employeesIds)).toEqual([5, 8])
  })

  it('no cambia la fecha, la hora ni el trabajo', async () => {
    const respuesta = await pedir('PUT', '/v2/job-management/schedules/101/employees', { employeesIds: [1] })

    expect(respuesta.cuerpo).toMatchObject({ jobSchedulesId: 101, jobsId: 7, date: '2026-11-02', startTime: '08:00' })
  })

  it('422 sin cambios cuando un empleado no existe', async () => {
    esperarError(
      await pedir('PUT', '/v2/job-management/schedules/101/employees', { employeesIds: [5, 999] }),
      422,
      'No existe el empleado 999',
    )
    expect(ordenados((await buscarProgramacion(101))?.employeesIds ?? [])).toEqual([3, 5])
  })

  it.each<[string, unknown]>([
    ['falta employeesIds', {}],
    ['employeesIds no es una lista', { employeesIds: 5 }],
    ['el cuerpo no es JSON', { crudo: '{"employeesIds": [' }],
  ])('422 sin cambios cuando %s', async (_descripcion, cuerpo) => {
    esperarError(
      await pedir('PUT', '/v2/job-management/schedules/101/employees', cuerpo),
      422,
      'El cuerpo de la petición no es válido',
    )
    expect(ordenados((await buscarProgramacion(101))?.employeesIds ?? [])).toEqual([3, 5])
  })

  it('404 con el mensaje exacto si no existe', async () => {
    esperarError(
      await pedir('PUT', '/v2/job-management/schedules/99999/employees', { employeesIds: [5] }),
      404,
      'No existe la programación 99999',
    )
  })

  it('caso límite 7: id no numérico da 404', async () => {
    esperarError(
      await pedir('PUT', '/v2/job-management/schedules/abc/employees', { employeesIds: [5] }),
      404,
      'No existe la programación abc',
    )
  })
})

describe('ausencias (grupo 2 de `employee-absences`)', () => {
  const RUTA = '/v2/job-management/absences'
  const SEMANA = `${RUTA}?from=2026-11-01&to=2026-11-07`
  // La semilla trae la ausencia 1: empleado 7, miércoles 2026-11-04, Vacation, "Viaje familiar".
  const AUSENCIA_SEMILLA = {
    employeeAbsencesId: 1,
    employeesId: 7,
    date: '2026-11-04',
    absenceType: 'Vacation',
    absenceComment: 'Viaje familiar',
  }

  const ausencias = async () => {
    const respuesta = await pedir('GET', SEMANA)
    expect(respuesta.status).toBe(200)
    return respuesta.cuerpo as Array<typeof AUSENCIA_SEMILLA>
  }

  describe('GET', () => {
    it('Ausencia con comentario: la de la semilla tiene la forma del contrato', async () => {
      expect(await ausencias()).toEqual([AUSENCIA_SEMILLA])
    })

    it('Semana completa: incluye la del último día y excluye las de fuera del rango', async () => {
      const sabado = await pedir('POST', RUTA, { employeesId: 3, date: '2026-11-07', absenceType: 'Off' })
      const antes = await pedir('POST', RUTA, { employeesId: 3, date: '2026-10-31', absenceType: 'Off' })
      const despues = await pedir('POST', RUTA, { employeesId: 3, date: '2026-11-08', absenceType: 'Off' })

      const ids = (await ausencias()).map((ausencia) => ausencia.employeeAbsencesId)

      expect(ids).toContain(sabado.cuerpo.absence.employeeAbsencesId)
      expect(ids).not.toContain(antes.cuerpo.absence.employeeAbsencesId)
      expect(ids).not.toContain(despues.cuerpo.absence.employeeAbsencesId)
      expect(ids).toHaveLength(2)
    })

    it('ordena por fecha y, a igual fecha, por id', async () => {
      const b = await pedir('POST', RUTA, { employeesId: 5, date: '2026-11-04', absenceType: 'Sick' })
      const a = await pedir('POST', RUTA, { employeesId: 3, date: '2026-11-04', absenceType: 'Off' })
      const domingo = await pedir('POST', RUTA, { employeesId: 3, date: '2026-11-01', absenceType: 'Off' })

      const ids = (await ausencias()).map((ausencia) => ausencia.employeeAbsencesId)

      expect(ids).toEqual([
        domingo.cuerpo.absence.employeeAbsencesId,
        1,
        b.cuerpo.absence.employeeAbsencesId,
        a.cuerpo.absence.employeeAbsencesId,
      ])
    })

    it('from igual a to devuelve solo ese día', async () => {
      const respuesta = await pedir('GET', `${RUTA}?from=2026-11-04&to=2026-11-04`)

      expect(respuesta.status).toBe(200)
      expect(respuesta.cuerpo).toEqual([AUSENCIA_SEMILLA])
    })

    it('un rango sin ausencias devuelve una lista vacía', async () => {
      const respuesta = await pedir('GET', `${RUTA}?from=2026-11-05&to=2026-11-07`)

      expect(respuesta.status).toBe(200)
      expect(respuesta.cuerpo).toEqual([])
    })

    it('Rango invertido: 422 con el mismo mensaje que el de programaciones', async () => {
      esperarError(
        await pedir('GET', `${RUTA}?from=2026-11-07&to=2026-11-01`),
        422,
        'La fecha from no puede ser posterior a to',
      )
    })

    it.each([
      ['falta from', '?to=2026-11-07'],
      ['falta to', '?from=2026-11-01'],
      ['faltan los dos', ''],
      ['from no es una fecha', '?from=hoy&to=2026-11-07'],
      ['to con un día que no existe', '?from=2026-02-01&to=2026-02-30'],
    ])('422 cuando %s', async (_descripcion, query) => {
      esperarError(
        await pedir('GET', `${RUTA}${query}`),
        422,
        'Los parámetros from y to deben ser fechas AAAA-MM-DD',
      )
    })
  })

  describe('POST', () => {
    it('Ausencia de un empleado con dos trabajos ese día: 201 y las dos programaciones sin el empleado', async () => {
      // En la semilla el empleado 3 está en las programaciones 1 ([3, 5]) y 2 ([3]) del 2026-11-02.
      const respuesta = await pedir('POST', RUTA, { employeesId: 3, date: '2026-11-02', absenceType: 'Off' })

      expect(respuesta.status).toBe(201)
      expect(respuesta.cuerpo.absence).toEqual({
        employeeAbsencesId: expect.any(Number),
        employeesId: 3,
        date: '2026-11-02',
        absenceType: 'Off',
        absenceComment: null,
      })
      const actualizadas = respuesta.cuerpo.updatedSchedules as ScheduleResponse[]
      expect(actualizadas.map((programacion) => programacion.jobSchedulesId).sort()).toEqual([1, 2])
      expect(actualizadas.find((programacion) => programacion.jobSchedulesId === 1)?.employeesIds).toEqual([5])
      expect(actualizadas.find((programacion) => programacion.jobSchedulesId === 2)?.employeesIds).toEqual([])
      expect((await buscarProgramacion(1))?.employeesIds).toEqual([5])
      expect((await buscarProgramacion(2))?.employeesIds).toEqual([])
      expect(await ausencias()).toContainEqual(respuesta.cuerpo.absence)
    })

    it('no toca las programaciones del empleado de otro día', async () => {
      usarSemilla((semilla) => {
        semilla.schedules.push({ ...PROGRAMACION_101, employeesIds: [3], date: '2026-11-06' })
      })

      const respuesta = await pedir('POST', RUTA, { employeesId: 3, date: '2026-11-02', absenceType: 'Off' })

      expect(respuesta.status).toBe(201)
      expect((respuesta.cuerpo.updatedSchedules as ScheduleResponse[]).map((p) => p.jobSchedulesId)).not.toContain(101)
      expect((await buscarProgramacion(101))?.employeesIds).toEqual([3])
      expect((await buscarProgramacion(3))?.employeesIds).toEqual([8])
    })

    it('Ausencia sin trabajos ese día: 201 con updatedSchedules vacío y el comentario guardado', async () => {
      const respuesta = await pedir('POST', RUTA, {
        employeesId: 5,
        date: '2026-11-04',
        absenceType: 'Sick',
        absenceComment: 'Gripe',
      })

      expect(respuesta.status).toBe(201)
      expect(respuesta.cuerpo.absence).toMatchObject({
        employeesId: 5,
        date: '2026-11-04',
        absenceType: 'Sick',
        absenceComment: 'Gripe',
      })
      expect(respuesta.cuerpo.updatedSchedules).toEqual([])
      expect(await ausencias()).toContainEqual(respuesta.cuerpo.absence)
    })

    it('asigna un id nuevo, distinto del de la semilla', async () => {
      const respuesta = await pedir('POST', RUTA, { employeesId: 5, date: '2026-11-04', absenceType: 'Other' })

      expect(respuesta.cuerpo.absence.employeeAbsencesId).not.toBe(1)
    })

    it.each(['Off', 'Vacation', 'Sick', 'Other'])('acepta el tipo %s', async (tipo) => {
      const respuesta = await pedir('POST', RUTA, { employeesId: 5, date: '2026-11-04', absenceType: tipo })

      expect(respuesta.status).toBe(201)
      expect(respuesta.cuerpo.absence.absenceType).toBe(tipo)
    })

    it.each<[string, string | null]>([
      ['null', null],
      ['vacío', ''],
      ['solo espacios', '   '],
    ])('con absenceComment %s guarda null', async (_descripcion, comentario) => {
      const respuesta = await pedir('POST', RUTA, {
        employeesId: 5,
        date: '2026-11-04',
        absenceType: 'Off',
        absenceComment: comentario,
      })

      expect(respuesta.status).toBe(201)
      expect(respuesta.cuerpo.absence.absenceComment).toBeNull()
      expect(await ausencias()).toContainEqual(respuesta.cuerpo.absence)
    })

    it('sin absenceComment guarda null', async () => {
      const respuesta = await pedir('POST', RUTA, { employeesId: 5, date: '2026-11-04', absenceType: 'Off' })

      expect(respuesta.cuerpo.absence.absenceComment).toBeNull()
    })

    it.each<[string, Record<string, unknown>, string]>([
      [
        'Ya ausente ese día',
        { employeesId: 7, date: '2026-11-04', absenceType: 'Sick' },
        'El empleado 7 ya está ausente el 2026-11-04',
      ],
      [
        'Tipo inválido',
        { employeesId: 3, date: '2026-11-02', absenceType: 'Holiday' },
        'El tipo de ausencia no es válido',
      ],
      [
        'falta el tipo',
        { employeesId: 3, date: '2026-11-02' },
        'El tipo de ausencia no es válido',
      ],
      [
        'el empleado no existe',
        { employeesId: 999, date: '2026-11-02', absenceType: 'Off' },
        'No existe el empleado 999',
      ],
      [
        'el empleado está Terminated',
        { employeesId: 9, date: '2026-11-02', absenceType: 'Off' },
        'El empleado 9 está inactivo',
      ],
      ['falta la fecha', { employeesId: 3, absenceType: 'Off' }, 'La fecha no es válida'],
      [
        'la fecha no existe',
        { employeesId: 3, date: '2026-02-30', absenceType: 'Off' },
        'La fecha no es válida',
      ],
      [
        'la fecha no es AAAA-MM-DD',
        { employeesId: 3, date: '02/11/2026', absenceType: 'Off' },
        'La fecha no es válida',
      ],
      [
        'falta employeesId',
        { date: '2026-11-02', absenceType: 'Off' },
        'El cuerpo de la petición no es válido',
      ],
      [
        'employeesId no es un número',
        { employeesId: '3', date: '2026-11-02', absenceType: 'Off' },
        'El cuerpo de la petición no es válido',
      ],
      [
        'absenceComment no es texto',
        { employeesId: 3, date: '2026-11-02', absenceType: 'Off', absenceComment: 5 },
        'El cuerpo de la petición no es válido',
      ],
    ])('422 sin cambios en ausencias ni programaciones: %s', async (_descripcion, cuerpo, mensaje) => {
      const programacionesAntes = await semana()

      esperarError(await pedir('POST', RUTA, cuerpo), 422, mensaje)

      expect(await ausencias()).toEqual([AUSENCIA_SEMILLA])
      expect(await semana()).toEqual(programacionesAntes)
    })

    it('422 cuando el cuerpo no es JSON', async () => {
      esperarError(
        await pedir('POST', RUTA, { crudo: '{"employeesId": 3,' }),
        422,
        'El cuerpo de la petición no es válido',
      )
      expect(await ausencias()).toEqual([AUSENCIA_SEMILLA])
    })

    it('Ya ausente ese día: tras el 422 sigue habiendo una sola ausencia del empleado ese día', async () => {
      await pedir('POST', RUTA, { employeesId: 3, date: '2026-11-02', absenceType: 'Off' })

      const repetida = await pedir('POST', RUTA, { employeesId: 3, date: '2026-11-02', absenceType: 'Sick' })

      expect(repetida.status).toBe(422)
      const delEmpleado = (await ausencias()).filter((a) => a.employeesId === 3 && a.date === '2026-11-02')
      expect(delEmpleado).toHaveLength(1)
      expect(delEmpleado[0].absenceType).toBe('Off')
    })

    it('el mismo empleado puede ausentarse en otro día', async () => {
      const respuesta = await pedir('POST', RUTA, { employeesId: 7, date: '2026-11-05', absenceType: 'Vacation' })

      expect(respuesta.status).toBe(201)
    })
  })

  describe('DELETE', () => {
    it('Eliminación: 204 sin cuerpo y la ausencia ya no aparece en el listado', async () => {
      const respuesta = await pedir('DELETE', `${RUTA}/1`)

      expect(respuesta.status).toBe(204)
      expect(respuesta.texto).toBe('')
      expect(await ausencias()).toEqual([])
    })

    it('no reasigna al empleado a ninguna programación', async () => {
      const creada = await pedir('POST', RUTA, { employeesId: 3, date: '2026-11-02', absenceType: 'Off' })
      const antes = await semana()

      const respuesta = await pedir('DELETE', `${RUTA}/${creada.cuerpo.absence.employeeAbsencesId}`)

      expect(respuesta.status).toBe(204)
      expect(await semana()).toEqual(antes)
      expect((await buscarProgramacion(1))?.employeesIds).toEqual([5])
      expect((await buscarProgramacion(2))?.employeesIds).toEqual([])
    })

    it('Ausencia inexistente: 404 con el mensaje exacto', async () => {
      esperarError(await pedir('DELETE', `${RUTA}/99999`), 404, 'No existe la ausencia 99999')
      expect(await ausencias()).toEqual([AUSENCIA_SEMILLA])
    })

    it('borrar dos veces da 404 la segunda', async () => {
      await pedir('DELETE', `${RUTA}/1`)

      esperarError(await pedir('DELETE', `${RUTA}/1`), 404, 'No existe la ausencia 1')
    })

    it('tras eliminarla se puede volver a crear la ausencia del mismo empleado y día', async () => {
      await pedir('DELETE', `${RUTA}/1`)

      const respuesta = await pedir('POST', RUTA, { employeesId: 7, date: '2026-11-04', absenceType: 'Sick' })

      expect(respuesta.status).toBe(201)
    })
  })

  describe('ausentes en programaciones', () => {
    /** Crea una ausencia de `employeesId` ese día y comprueba que se creó. */
    const ausentar = async (employeesId: number, date: string) => {
      const respuesta = await pedir('POST', RUTA, { employeesId, date, absenceType: 'Off' })
      expect(respuesta.status).toBe(201)
      return respuesta.cuerpo.absence.employeeAbsencesId as number
    }

    it('Asignar a un ausente: PUT 422 y los empleados no cambian', async () => {
      conProgramacion101([5])
      await ausentar(3, '2026-11-02')

      const respuesta = await pedir('PUT', '/v2/job-management/schedules/101/employees', { employeesIds: [3] })

      esperarError(respuesta, 422, 'El empleado 3 está ausente el 2026-11-02')
      expect((await buscarProgramacion(101))?.employeesIds).toEqual([5])
    })

    it('Asignar a un ausente: también 422 si va junto a otros empleados', async () => {
      conProgramacion101([5])
      await ausentar(3, '2026-11-02')

      const respuesta = await pedir('PUT', '/v2/job-management/schedules/101/employees', { employeesIds: [5, 8, 3] })

      expect(respuesta.status).toBe(422)
      expect((await buscarProgramacion(101))?.employeesIds).toEqual([5])
    })

    it('la ausencia de otro día no impide asignar', async () => {
      conProgramacion101([5])
      await ausentar(3, '2026-11-03')

      const respuesta = await pedir('PUT', '/v2/job-management/schedules/101/employees', { employeesIds: [3] })

      expect(respuesta.status).toBe(200)
    })

    it('Caso de control: tras eliminar la ausencia el mismo PUT responde 200', async () => {
      conProgramacion101([5])
      const id = await ausentar(3, '2026-11-02')
      const bloqueado = await pedir('PUT', '/v2/job-management/schedules/101/employees', { employeesIds: [3] })
      expect(bloqueado.status).toBe(422)

      await pedir('DELETE', `${RUTA}/${id}`)
      const respuesta = await pedir('PUT', '/v2/job-management/schedules/101/employees', { employeesIds: [3] })

      expect(respuesta.status).toBe(200)
      expect(respuesta.cuerpo.employeesIds).toEqual([3])
    })

    it('Crear con un ausente: POST 422 y no se crea la programación', async () => {
      await ausentar(3, '2026-11-02')

      const respuesta = await pedir('POST', '/v2/job-management/schedules', {
        jobsId: 7,
        date: '2026-11-02',
        startTime: '07:00',
        employeesIds: [3],
      })

      esperarError(respuesta, 422, 'El empleado 3 está ausente el 2026-11-02')
      expect(await semana()).toHaveLength(4)
    })

    it('Crear con el ausente de la semilla (empleado 7, 2026-11-04): 422', async () => {
      const respuesta = await pedir('POST', '/v2/job-management/schedules', {
        jobsId: 7,
        date: '2026-11-04',
        startTime: '07:00',
        employeesIds: [7],
      })

      expect(respuesta.status).toBe(422)
      expect(await semana()).toHaveLength(4)
    })

    it('Mover con un ausente: PATCH con date 422 y la programación sigue en su fecha con el empleado', async () => {
      conProgramacion101([3])
      await ausentar(3, '2026-11-03')

      const respuesta = await pedir('PATCH', '/v2/job-management/schedules/101', { date: '2026-11-03' })

      esperarError(respuesta, 422, 'El empleado 3 está ausente el 2026-11-03')
      expect(await buscarProgramacion(101)).toEqual({ ...PROGRAMACION_101, employeesIds: [3] })
    })

    it('Mover con un ausente: no aplica tampoco la hora enviada a la vez', async () => {
      conProgramacion101([3])
      await ausentar(3, '2026-11-03')

      const respuesta = await pedir('PATCH', '/v2/job-management/schedules/101', {
        date: '2026-11-03',
        startTime: '10:00',
      })

      expect(respuesta.status).toBe(422)
      expect((await buscarProgramacion(101))?.startTime).toBe('08:00')
    })

    it('PATCH sin date no se ve afectado por ausencias', async () => {
      conProgramacion101([3])
      await pedir('DELETE', `${RUTA}/1`)

      const respuesta = await pedir('PATCH', '/v2/job-management/schedules/101', { startTime: '10:00' })

      expect(respuesta.status).toBe(200)
    })

    it('mover a un día sin ausentes sigue funcionando', async () => {
      conProgramacion101([3])
      await ausentar(3, '2026-11-03')

      const respuesta = await pedir('PATCH', '/v2/job-management/schedules/101', { date: '2026-11-05' })

      expect(respuesta.status).toBe(200)
    })
  })
})

describe('días publicados (tarea 5.3 de `copy-schedules-and-filters`)', () => {
  const RUTA = '/v2/job-management/published-days'
  const SEMANA = `${RUTA}?from=2026-11-01&to=2026-11-07`
  const FORMATO_MOMENTO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/
  // La semilla publica el lunes 2026-11-02 a las 16:05 UTC por "Demo User".
  const LUNES_SEMILLA = { date: '2026-11-02', publishedAt: '2026-11-02T16:05:00Z', publishedBy: 'Demo User' }

  type DiaPublicado = typeof LUNES_SEMILLA

  const publicados = async (ruta = SEMANA) => {
    const respuesta = await pedir('GET', ruta)
    expect(respuesta.status).toBe(200)
    return respuesta.cuerpo as DiaPublicado[]
  }

  describe('GET', () => {
    it('la semilla publica un día de la semana actual: el lunes 2, con la forma del contrato', async () => {
      expect(await publicados()).toEqual([LUNES_SEMILLA])
    })

    it('escenario "Semana con dos días publicados": devuelve los dos ordenados por fecha', async () => {
      await pedir('PUT', `${RUTA}/2026-11-03`)

      const dias = await publicados()

      expect(dias.map((dia) => dia.date)).toEqual(['2026-11-02', '2026-11-03'])
    })

    it('ordena por fecha aunque se publiquen en otro orden', async () => {
      await pedir('PUT', `${RUTA}/2026-11-06`)
      await pedir('PUT', `${RUTA}/2026-11-01`)

      expect((await publicados()).map((dia) => dia.date)).toEqual(['2026-11-01', '2026-11-02', '2026-11-06'])
    })

    it('incluye el primer y el último día del rango y excluye los de fuera', async () => {
      await pedir('PUT', `${RUTA}/2026-11-01`)
      await pedir('PUT', `${RUTA}/2026-11-07`)
      await pedir('PUT', `${RUTA}/2026-10-31`)
      await pedir('PUT', `${RUTA}/2026-11-08`)

      expect((await publicados()).map((dia) => dia.date)).toEqual(['2026-11-01', '2026-11-02', '2026-11-07'])
    })

    it('un rango sin días publicados devuelve una lista vacía', async () => {
      const respuesta = await pedir('GET', `${RUTA}?from=2026-11-03&to=2026-11-07`)

      expect(respuesta.status).toBe(200)
      expect(respuesta.cuerpo).toEqual([])
    })

    it('la semilla se desplaza con la semana de today', async () => {
      server.resetHandlers(...createHandlers(createSeed(new Date(2026, 10, 14))))

      expect(await publicados(`${RUTA}?from=2026-11-08&to=2026-11-14`)).toEqual([
        { date: '2026-11-09', publishedAt: '2026-11-09T16:05:00Z', publishedBy: 'Demo User' },
      ])
    })

    it('escenario "Fecha inválida": 422 con {error} cuando from no es una fecha', async () => {
      const respuesta = await pedir('GET', `${RUTA}?from=2026-13-01&to=2026-11-07`)

      expect(respuesta.status).toBe(422)
      expect(typeof respuesta.cuerpo.error).toBe('string')
      expect(respuesta.cuerpo.error).not.toBe('')
      expect(Object.keys(respuesta.cuerpo)).toEqual(['error'])
    })

    it.each([
      ['falta from', '?to=2026-11-07'],
      ['falta to', '?from=2026-11-01'],
      ['faltan los dos', ''],
      ['to con un día que no existe', '?from=2026-02-01&to=2026-02-30'],
    ])('422 cuando %s', async (_descripcion, query) => {
      esperarError(await pedir('GET', `${RUTA}${query}`), 422, 'Los parámetros from y to deben ser fechas AAAA-MM-DD')
    })

    it('rango invertido: 422', async () => {
      esperarError(
        await pedir('GET', `${RUTA}?from=2026-11-07&to=2026-11-01`),
        422,
        'La fecha from no puede ser posterior a to',
      )
    })
  })

  describe('PUT', () => {
    it('escenario "Publicar un día": 200 con publishedBy "Demo User" y el día aparece en el GET', async () => {
      const respuesta = await pedir('PUT', `${RUTA}/2026-11-04`)

      expect(respuesta.status).toBe(200)
      expect(respuesta.cuerpo).toEqual({
        date: '2026-11-04',
        publishedAt: expect.stringMatching(FORMATO_MOMENTO),
        publishedBy: 'Demo User',
      })
      expect(await publicados()).toContainEqual(respuesta.cuerpo)
    })

    it('publishedAt es el momento actual en UTC con el formato YYYY-MM-DDTHH:mm:ssZ, sin milisegundos', async () => {
      const antes = Date.now()

      const { cuerpo } = await pedir('PUT', `${RUTA}/2026-11-04`)

      expect(cuerpo.publishedAt).toMatch(FORMATO_MOMENTO)
      const momento = Date.parse(cuerpo.publishedAt)
      expect(momento).toBeGreaterThanOrEqual(Math.floor(antes / 1000) * 1000)
      expect(momento).toBeLessThanOrEqual(Date.now())
    })

    it('el publishedAt de la semilla también tiene el formato YYYY-MM-DDTHH:mm:ssZ', async () => {
      const [lunes] = await publicados()

      expect(lunes.publishedAt).toMatch(FORMATO_MOMENTO)
    })

    it('publishedBy sale del usuario de la sesión, no del cuerpo de la petición', async () => {
      const respuesta = await pedir('PUT', `${RUTA}/2026-11-04`, { publishedBy: 'Otra Persona' })

      expect(respuesta.status).toBe(200)
      expect(respuesta.cuerpo.publishedBy).toBe('Demo User')
    })

    it('escenario "Publicar dos veces": responde 200 con el publishedAt original y no lo cambia', async () => {
      const respuesta = await pedir('PUT', `${RUTA}/2026-11-02`)

      expect(respuesta.status).toBe(200)
      expect(respuesta.cuerpo).toEqual(LUNES_SEMILLA)
      expect(await publicados()).toEqual([LUNES_SEMILLA])
    })

    it('publicar dos veces un día publicado por la petición conserva el primer publishedAt y no lo duplica', async () => {
      const primera = await pedir('PUT', `${RUTA}/2026-11-04`)
      const segunda = await pedir('PUT', `${RUTA}/2026-11-04`)

      expect(segunda.status).toBe(200)
      expect(segunda.cuerpo).toEqual(primera.cuerpo)
      expect((await publicados()).filter((dia) => dia.date === '2026-11-04')).toEqual([primera.cuerpo])
    })

    it('un día sin programaciones también se puede publicar', async () => {
      // El miércoles 4 no tiene programaciones en la semilla.
      const respuesta = await pedir('PUT', `${RUTA}/2026-11-04`)

      expect(respuesta.status).toBe(200)
    })

    it.each([
      ['un mes 13', '2026-13-01'],
      ['un día que no existe', '2026-02-30'],
      ['un texto', 'hoy'],
      ['una fecha sin ceros', '2026-1-2'],
    ])('422 con {error} cuando la fecha es %s y no publica nada', async (_descripcion, fecha) => {
      const respuesta = await pedir('PUT', `${RUTA}/${fecha}`)

      expect(respuesta.status).toBe(422)
      expect(typeof respuesta.cuerpo.error).toBe('string')
      expect(Object.keys(respuesta.cuerpo)).toEqual(['error'])
      expect(await publicados(`${RUTA}?from=2000-01-01&to=2099-12-31`)).toEqual([LUNES_SEMILLA])
    })
  })

  describe('DELETE', () => {
    it('escenario "Despublicar un día": 204 sin cuerpo y el día deja de salir en el GET', async () => {
      const respuesta = await pedir('DELETE', `${RUTA}/2026-11-02`)

      expect(respuesta.status).toBe(204)
      expect(respuesta.texto).toBe('')
      expect(await publicados()).toEqual([])
    })

    it('las programaciones del día no cambian', async () => {
      const antes = await semana()

      await pedir('DELETE', `${RUTA}/2026-11-02`)

      expect(await semana()).toEqual(antes)
      expect(antes.filter((programacion) => programacion.date === '2026-11-02')).toHaveLength(2)
    })

    it('solo despublica el día indicado', async () => {
      await pedir('PUT', `${RUTA}/2026-11-03`)

      await pedir('DELETE', `${RUTA}/2026-11-02`)

      expect((await publicados()).map((dia) => dia.date)).toEqual(['2026-11-03'])
    })

    it('un día que no estaba publicado también responde 204', async () => {
      const respuesta = await pedir('DELETE', `${RUTA}/2026-11-05`)

      expect(respuesta.status).toBe(204)
      expect(await publicados()).toEqual([LUNES_SEMILLA])
    })

    it('despublicar dos veces seguidas responde 204 las dos', async () => {
      expect((await pedir('DELETE', `${RUTA}/2026-11-02`)).status).toBe(204)
      expect((await pedir('DELETE', `${RUTA}/2026-11-02`)).status).toBe(204)
    })

    it('al volver a publicar un día despublicado, tiene un publishedAt nuevo', async () => {
      await pedir('DELETE', `${RUTA}/2026-11-02`)

      const respuesta = await pedir('PUT', `${RUTA}/2026-11-02`)

      expect(respuesta.status).toBe(200)
      expect(respuesta.cuerpo.publishedAt).not.toBe(LUNES_SEMILLA.publishedAt)
      expect(respuesta.cuerpo.publishedAt).toMatch(FORMATO_MOMENTO)
    })

    it.each([
      ['un mes 13', '2026-13-01'],
      ['un día que no existe', '2026-02-30'],
      ['un texto', 'hoy'],
    ])('422 con {error} cuando la fecha es %s y no despublica nada', async (_descripcion, fecha) => {
      const respuesta = await pedir('DELETE', `${RUTA}/${fecha}`)

      expect(respuesta.status).toBe(422)
      expect(typeof respuesta.cuerpo.error).toBe('string')
      expect(Object.keys(respuesta.cuerpo)).toEqual(['error'])
      expect(await publicados()).toEqual([LUNES_SEMILLA])
    })
  })

  it('cada createHandlers parte de la semilla sin los días publicados por otro', async () => {
    const semilla = createSeed(HOY)
    server.resetHandlers(...createHandlers(semilla))
    await pedir('PUT', `${RUTA}/2026-11-04`)
    await pedir('DELETE', `${RUTA}/2026-11-02`)

    expect(semilla.publishedDays).toEqual([LUNES_SEMILLA])

    server.resetHandlers(...createHandlers(semilla))
    expect(await publicados()).toEqual([LUNES_SEMILLA])
  })

  it('el cliente publica y despublica por los manejadores', async () => {
    const api = createApiClient('')

    const publicado = await api.publishDay('2026-11-05')
    expect(publicado).toMatchObject({ date: '2026-11-05', publishedBy: 'Demo User' })
    expect((await api.getPublishedDays({ from: '2026-11-01', to: '2026-11-07' })).map((dia) => dia.date)).toEqual([
      '2026-11-02',
      '2026-11-05',
    ])

    await api.unpublishDay('2026-11-05')
    expect((await api.getPublishedDays({ from: '2026-11-01', to: '2026-11-07' })).map((dia) => dia.date)).toEqual([
      '2026-11-02',
    ])
  })

  it.each([
    ['el mismo origen de la página', ''],
    ['otro origen con prefijo /api', 'https://api-gateway.example.com/api'],
  ])('desde %s los tres endpoints responden', async (_descripcion, base) => {
    const lista = await pedir('GET', `${base}${SEMANA}`)
    const publicado = await pedir('PUT', `${base}${RUTA}/2026-11-04`)
    const despublicado = await pedir('DELETE', `${base}${RUTA}/2026-11-04`)

    expect(lista.status).toBe(200)
    expect(publicado.status).toBe(200)
    expect(despublicado.status).toBe(204)
  })
})

describe('comodín de origen: interceptan la misma ruta v1/... desde cualquier URL base (tarea 11.7)', () => {
  // `fetch` de Node no aplica CORS, así que se puede pedir a otro origen sin cabeceras extra.
  it.each([
    ['el mismo origen de la página', ''],
    ['otro origen con prefijo /api', 'https://api-gateway.example.com/api'],
    ['otro origen sin prefijo', 'https://otro.example.com'],
  ])('desde %s los siete endpoints responden con los datos de prueba', async (_descripcion, base) => {
    conProgramacion101()

    const empleados = await pedir('GET', `${base}/v1/employee?status=Active`)
    expect(empleados.status).toBe(200)
    expect(empleados.cuerpo).toHaveLength(8)

    const trabajos = await pedir('GET', `${base}/v1/job`)
    expect(trabajos.status).toBe(200)
    expect(trabajos.cuerpo).toContainEqual(TRABAJO_7)

    const semanaCompleta = await pedir('GET', `${base}/v2/job-management/schedules?from=2026-11-01&to=2026-11-07`)
    expect(semanaCompleta.status).toBe(200)
    expect(semanaCompleta.cuerpo).toHaveLength(5)

    const creada = await pedir('POST', `${base}/v2/job-management/schedules`, { jobsId: 7, date: '2026-11-03', startTime: '07:00' })
    expect(creada.status).toBe(201)

    const movida = await pedir('PATCH', `${base}/v2/job-management/schedules/101`, { date: '2026-11-04' })
    expect(movida.status).toBe(200)
    expect(movida.cuerpo.date).toBe('2026-11-04')

    const reemplazada = await pedir('PUT', `${base}/v2/job-management/schedules/101/employees`, { employeesIds: [5, 8] })
    expect(reemplazada.status).toBe(200)
    expect(ordenados(reemplazada.cuerpo.employeesIds)).toEqual([5, 8])

    const borrada = await pedir('DELETE', `${base}/v2/job-management/schedules/${creada.cuerpo.jobSchedulesId}`)
    expect(borrada.status).toBe(204)
  })

  it('el cliente con URL base vacía usa los manejadores sin pasar por CORS', async () => {
    const api = createApiClient('')

    const empleados = await api.getEmployees({ status: 'Terminated' })

    expect(empleados.map((empleado) => empleado.employeesId)).toEqual([10, 9])
  })
})

describe('autenticación', () => {
  it('GET /auth/me responde 200 con el usuario de prueba "Demo User"', async () => {
    const respuesta = await pedir('GET', '/auth/me')

    expect(respuesta.status).toBe(200)
    expect(respuesta.cuerpo).toEqual({
      email: 'demo@hmbrandt.com',
      fullName: 'Demo User',
      id: '1',
      roles: [{ id: 1, name: 'Admin' }],
    })
  })

  it('POST /auth/refresh responde 200 con token, refreshToken y userId', async () => {
    const respuesta = await pedir('POST', '/auth/refresh', { refreshToken: 'r-viejo' })

    expect(respuesta.status).toBe(200)
    expect(respuesta.cuerpo).toEqual({ token: 'mock-token', refreshToken: 'mock-refresh-token', userId: '1' })
  })

  it.each([
    ['el mismo origen de la página', ''],
    ['otro origen con prefijo /api', 'https://api-gateway.example.com/api'],
  ])('desde %s también responden auth/me y auth/refresh', async (_descripcion, base) => {
    const yo = await pedir('GET', `${base}/auth/me`)
    const refresco = await pedir('POST', `${base}/auth/refresh`, { refreshToken: 'r-viejo' })

    expect(yo.status).toBe(200)
    expect(yo.cuerpo.fullName).toBe('Demo User')
    expect(refresco.status).toBe(200)
    expect(refresco.cuerpo.token).toBe('mock-token')
  })

  it('el cliente obtiene el usuario de prueba con getMe', async () => {
    const api = createApiClient('')

    const usuario = await api.getMe()

    expect(usuario.fullName).toBe('Demo User')
    expect(usuario.roles).toEqual([{ id: 1, name: 'Admin' }])
  })
})

describe('estado en memoria', () => {
  it('cada createHandlers parte de la semilla sin los cambios de otro', async () => {
    const semilla = createSeed(HOY)
    server.resetHandlers(...createHandlers(semilla))
    await pedir('PUT', '/v2/job-management/schedules/1/employees', { employeesIds: [8] })
    await pedir('PATCH', '/v2/job-management/schedules/1', { date: '2026-11-06' })
    await pedir('DELETE', '/v2/job-management/schedules/2')

    // La semilla original no se modificó.
    expect(semilla.schedules[0]).toMatchObject({ jobSchedulesId: 1, date: '2026-11-02', employeesIds: [3, 5] })
    expect(semilla.schedules).toHaveLength(4)

    server.resetHandlers(...createHandlers(semilla))
    const programaciones = await semana()
    expect(programaciones.map((programacion) => programacion.jobSchedulesId)).toEqual([1, 2, 3, 4])
    expect(programaciones[0]).toMatchObject({ date: '2026-11-02' })
    expect(ordenados(programaciones[0].employeesIds)).toEqual([3, 5])
  })

  it('los cambios persisten entre peticiones del mismo servidor', async () => {
    const creada = await pedir('POST', '/v2/job-management/schedules', { jobsId: 7, date: '2026-11-05', startTime: '11:00' })
    await pedir('PUT', `/v2/job-management/schedules/${creada.cuerpo.jobSchedulesId}/employees`, { employeesIds: [2] })
    await pedir('PATCH', `/v2/job-management/schedules/${creada.cuerpo.jobSchedulesId}`, { startTime: '12:00' })

    expect(await buscarProgramacion(creada.cuerpo.jobSchedulesId)).toEqual({
      jobSchedulesId: creada.cuerpo.jobSchedulesId,
      jobsId: 7,
      date: '2026-11-05',
      startTime: '12:00',
      employeesIds: [2],
      scheduleComment: null,
    })
  })
})

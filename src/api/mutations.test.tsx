// Tests de las mutaciones optimistas (tarea 4.2 de `schedule-assign`) con `msw/node`.
//
// Cubren "Respuesta inmediata y error al guardar" de `specs/weekly-schedule-board/spec.md`
// y la decisión 4 de `design.md`: el cambio se ve en la caché `['schedules', from, to]`
// antes de que responda el servidor y, si este responde con error, la caché vuelve al
// estado anterior y se emite el mensaje de error.
//
// Para comprobar el estado antes de la respuesta, `pausar` registra delante un manejador
// que espera a que el test llame a `liberar()`. Después, o bien responde con un 500, o
// bien no devuelve nada y MSW pasa la petición al manejador de la semilla.
import { QueryClientProvider } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import type { ReactNode } from 'react'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createHandlers } from '../mocks/handlers'
import { createSeed } from '../mocks/seed'
import { useAuthStore } from '../stores/authStore'
import { UndoProvider, useUndo } from '../undo/UndoProvider'
import {
  useCopySchedules,
  useCreateAbsence,
  useCreateSchedule,
  useDeleteAbsence,
  useDeleteSchedule,
  usePublishDay,
  useReplaceEmployees,
  useUnpublishDay,
  useUpdateSchedule,
} from './mutations'
import { queryKeys, useWeekSchedules } from './queries'
import { createQueryClient } from './queryClient'
import type { Absence, PublishedDay, Schedule } from './types'
import { programacionesConTrabajo } from '../test/semilla'

/** Martes 2026-11-03: la semilla arma la semana del 2026-11-01 al 2026-11-07. */
const HOY = new Date(2026, 10, 3)

const SEMANA_1 = queryKeys.schedules('2026-11-01', '2026-11-07')
const SEMANA_2 = queryKeys.schedules('2026-11-08', '2026-11-14')

const MENSAJE_500 = 'Fallo simulado del servidor'

const server = setupServer()

let semilla: ReturnType<typeof createSeed>
let client: QueryClient
let onMutationError: ReturnType<typeof vi.fn<(mensaje: string) => void>>

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' })
})

beforeEach(() => {
  semilla = createSeed(HOY)
  server.resetHandlers(...createHandlers(semilla))
  onMutationError = vi.fn<(mensaje: string) => void>()
  client = createQueryClient({ onMutationError })
  // Semana visible con las programaciones 1 a 4 de la semilla, y la siguiente vacía.
  client.setQueryData(SEMANA_1, structuredClone(programacionesConTrabajo(semilla)))
  client.setQueryData(SEMANA_2, [])
})

afterEach(() => {
  client.clear()
})

afterAll(() => {
  server.close()
})

function envoltorio({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

const semana = (clave: readonly unknown[]) => client.getQueryData<Schedule[]>(clave)

const ids = (clave: readonly unknown[]) => semana(clave)?.map((item) => item.jobSchedulesId)

/** Copia de las dos semanas cacheadas, para comparar tras revertir. */
function estadoCache() {
  return { semana1: structuredClone(semana(SEMANA_1)), semana2: structuredClone(semana(SEMANA_2)) }
}

type Metodo = 'post' | 'patch' | 'delete' | 'put'

/**
 * Detiene las peticiones `metodo ruta` hasta llamar a la función devuelta. Con
 * `responder`, contesta con su respuesta; sin él, deja que conteste la semilla.
 */
function pausar(metodo: Metodo, ruta: string, responder?: () => Response): () => void {
  let liberar!: () => void
  const pausa = new Promise<void>((resolve) => {
    liberar = resolve
  })
  server.use(
    http[metodo](ruta, async () => {
      await pausa
      return responder?.()
    }),
  )
  return liberar
}

const error500 = () => HttpResponse.json({ error: MENSAJE_500 }, { status: 500 })

/** El texto de la interfaz va en inglés y el `error` del servidor se añade tal cual. */
const MENSAJE_ESPERADO = `Couldn't save the change. ${MENSAJE_500}`

describe('useCreateSchedule', () => {
  it('muestra la programación con id temporal antes de la respuesta y luego la sustituye por la real', async () => {
    const liberar = pausar('post', '/v2/job-management/schedules')
    const trabajo = semilla.jobs[13]
    const { result } = renderHook(() => useCreateSchedule(), { wrapper: envoltorio })

    act(() => {
      result.current.mutate({ job: trabajo, date: '2026-11-05', startTime: '07:00', employeesIds: [1] })
    })

    await waitFor(() => expect(semana(SEMANA_1)).toHaveLength(5))
    const temporal = semana(SEMANA_1)?.find((item) => item.job.jobsId === trabajo.jobsId)
    expect(temporal?.jobSchedulesId).toBeLessThan(0)
    expect(temporal).toMatchObject({ job: trabajo, date: '2026-11-05', startTime: '07:00', employeesIds: [1] })
    expect(semana(SEMANA_2)).toEqual([])
    expect(result.current.isPending).toBe(true)

    liberar()

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(ids(SEMANA_1)?.every((id) => id > 0)).toBe(true)
    expect(semana(SEMANA_1)).toHaveLength(5)
    expect(semana(SEMANA_1)).toContainEqual({
      jobSchedulesId: 5,
      job: trabajo,
      date: '2026-11-05',
      startTime: '07:00',
      employeesIds: [1],
      scheduleComment: null,
    })
    expect(onMutationError).not.toHaveBeenCalled()
  })

  it('sin employeesIds la programación optimista tiene la lista vacía', async () => {
    const liberar = pausar('post', '/v2/job-management/schedules')
    const { result } = renderHook(() => useCreateSchedule(), { wrapper: envoltorio })

    act(() => {
      result.current.mutate({ job: semilla.jobs[0], date: '2026-11-06', startTime: '07:00' })
    })

    await waitFor(() => expect(semana(SEMANA_1)).toHaveLength(5))
    expect(semana(SEMANA_1)?.find((item) => item.jobSchedulesId < 0)?.employeesIds).toEqual([])
    liberar()
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
  })

  it('sin scheduleComment la programación optimista y la real tienen scheduleComment null', async () => {
    const liberar = pausar('post', '/v2/job-management/schedules')
    const { result } = renderHook(() => useCreateSchedule(), { wrapper: envoltorio })

    act(() => {
      result.current.mutate({ job: semilla.jobs[0], date: '2026-11-06', startTime: '07:00' })
    })

    await waitFor(() => expect(semana(SEMANA_1)).toHaveLength(5))
    expect(semana(SEMANA_1)?.find((item) => item.jobSchedulesId < 0)?.scheduleComment).toBeNull()
    liberar()
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(semana(SEMANA_1)?.find((item) => item.jobSchedulesId === 5)?.scheduleComment).toBeNull()
  })

  it('con scheduleComment la programación optimista lo muestra y el servidor lo guarda', async () => {
    const liberar = pausar('post', '/v2/job-management/schedules')
    const { result } = renderHook(() => useCreateSchedule(), { wrapper: envoltorio })

    act(() => {
      result.current.mutate({ job: semilla.jobs[0], date: '2026-11-06', startTime: '07:00', scheduleComment: 'Llevar escalera' })
    })

    await waitFor(() => expect(semana(SEMANA_1)).toHaveLength(5))
    expect(semana(SEMANA_1)?.find((item) => item.jobSchedulesId < 0)?.scheduleComment).toBe('Llevar escalera')
    liberar()
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.scheduleComment).toBe('Llevar escalera')
    expect(semana(SEMANA_1)?.find((item) => item.jobSchedulesId === 5)?.scheduleComment).toBe('Llevar escalera')
  })

  it('pone la programación en la semana cacheada que contiene su fecha', async () => {
    const { result } = renderHook(() => useCreateSchedule(), { wrapper: envoltorio })

    act(() => {
      result.current.mutate({ job: semilla.jobs[0], date: '2026-11-12', startTime: '07:00' })
    })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(ids(SEMANA_1)).toEqual([1, 2, 3, 4])
    expect(ids(SEMANA_2)).toEqual([5])
  })

  it('ante un 500 la caché vuelve al estado anterior y se emite el mensaje de error', async () => {
    const antes = estadoCache()
    const liberar = pausar('post', '/v2/job-management/schedules', error500)
    const { result } = renderHook(() => useCreateSchedule(), { wrapper: envoltorio })

    act(() => {
      result.current.mutate({ job: semilla.jobs[13], date: '2026-11-05', startTime: '07:00' })
    })

    await waitFor(() => expect(semana(SEMANA_1)).toHaveLength(5))
    liberar()

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(estadoCache()).toEqual(antes)
    expect(onMutationError).toHaveBeenCalledTimes(1)
    expect(onMutationError).toHaveBeenCalledWith(MENSAJE_ESPERADO)
  })

  it('al terminar invalida las semanas cacheadas', async () => {
    const { result } = renderHook(() => useCreateSchedule(), { wrapper: envoltorio })

    act(() => {
      result.current.mutate({ job: semilla.jobs[0], date: '2026-11-05', startTime: '07:00' })
    })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(client.getQueryState(SEMANA_1)?.isInvalidated).toBe(true)
    expect(client.getQueryState(SEMANA_2)?.isInvalidated).toBe(true)
  })
})

describe('useCopySchedules', () => {
  const original = (id: number) => semana(SEMANA_1)?.find((item) => item.jobSchedulesId === id) as Schedule

  it('no es optimista: no hay copias en la caché mientras la petición está pendiente y entran al responder', async () => {
    const liberar = pausar('post', '/v2/job-management/schedules/copy')
    const { result } = renderHook(() => useCopySchedules(), { wrapper: envoltorio })

    act(() => {
      result.current.mutate({ schedules: [original(1)], date: '2026-11-05' })
    })

    await waitFor(() => expect(result.current.isPending).toBe(true))
    expect(semana(SEMANA_1)).toHaveLength(4)
    expect(ids(SEMANA_1)).toEqual([1, 2, 3, 4])

    liberar()

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(semana(SEMANA_1)).toHaveLength(5)
    expect(semana(SEMANA_1)).toContainEqual({
      jobSchedulesId: 5,
      job: original(1).job,
      date: '2026-11-05',
      startTime: '07:00',
      employeesIds: [3, 5],
      scheduleComment: null,
    })
    expect(original(1).scheduleComment).toBe('Llevar escalera')
    expect(semana(SEMANA_2)).toEqual([])
    expect(onMutationError).not.toHaveBeenCalled()
  })

  it('varias copias entran en la caché de la semana de su fecha, con el trabajo de cada original', async () => {
    const { result } = renderHook(() => useCopySchedules(), { wrapper: envoltorio })

    act(() => {
      result.current.mutate({ schedules: [original(1), original(3)], date: '2026-11-10' })
    })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(ids(SEMANA_1)).toEqual([1, 2, 3, 4])
    expect(semana(SEMANA_2)).toHaveLength(2)
    expect(semana(SEMANA_2)?.map((item) => item.job.jobsId).sort()).toEqual(
      [original(1).job.jobsId, original(3).job.jobsId].sort(),
    )
    expect(semana(SEMANA_2)?.every((item) => item.date === '2026-11-10')).toBe(true)
  })

  it('una copia a una semana que no está cargada no se mete en la caché visible', async () => {
    client.removeQueries({ queryKey: SEMANA_2 })
    const { result } = renderHook(() => useCopySchedules(), { wrapper: envoltorio })

    act(() => {
      result.current.mutate({ schedules: [original(1)], date: '2026-11-10' })
    })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(ids(SEMANA_1)).toEqual([1, 2, 3, 4])
    expect(semana(SEMANA_2)).toBeUndefined()
  })

  it('ante un 422 no aparece ninguna copia y se emite el mensaje de error', async () => {
    const antes = estadoCache()
    server.use(
      http.post('/v2/job-management/schedules/copy', () =>
        HttpResponse.json({ error: 'No existe la programación 99' }, { status: 422 }),
      ),
    )
    const { result } = renderHook(() => useCopySchedules(), { wrapper: envoltorio })

    act(() => {
      result.current.mutate({ schedules: [original(1), original(2)], date: '2026-11-05' })
    })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(estadoCache()).toEqual(antes)
    expect(onMutationError).toHaveBeenCalledTimes(1)
    expect(onMutationError).toHaveBeenCalledWith(expect.stringMatching(/^Couldn't save the change\./))
  })

  it('ante un 500 la caché no cambia', async () => {
    const antes = estadoCache()
    server.use(http.post('/v2/job-management/schedules/copy', error500))
    const { result } = renderHook(() => useCopySchedules(), { wrapper: envoltorio })

    act(() => {
      result.current.mutate({ schedules: [original(1)], date: '2026-11-05' })
    })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(estadoCache()).toEqual(antes)
    expect(onMutationError).toHaveBeenCalledWith(MENSAJE_ESPERADO)
  })
})

// Cambio `full-names-and-copy-absences`, tareas 1.1 y 1.2: requisito "Copiar es una sola
// operación" y decisión 1 de su `design.md`.
//
// El manejador de copia de la semilla ya omite a los ausentes. Para simular un servidor que los
// incluye, la semilla no tiene la ausencia (así copia a todos y guarda las copias, con lo que
// `PUT` y `DELETE` actúan sobre ellas) y solo se sobrescribe `GET absences` para informarla.
describe('useCopySchedules: empleados ausentes en la fecha de destino', () => {
  const RUTA_AUSENCIAS = '/v2/job-management/absences'
  const RUTA_EMPLEADOS = '/v2/job-management/schedules/:id/employees'
  const RUTA_PROGRAMACION = '/v2/job-management/schedules/:id'
  const VIERNES = '2026-11-06'
  const MARTES_SIGUIENTE = '2026-11-10'
  const ANA = 3
  const LUIS = 5

  type Peticion = { metodo: string; ruta: string; consulta: string; cuerpo: unknown }

  let enviadas: Promise<Peticion>[]

  beforeEach(() => {
    enviadas = []
    server.events.on('request:start', ({ request }) => {
      const url = new URL(request.url)
      const copia = request.clone()
      enviadas.push(
        copia
          .text()
          .then((texto) => ({
            metodo: request.method,
            ruta: url.pathname,
            consulta: url.search,
            cuerpo: texto ? JSON.parse(texto) : undefined,
          })),
      )
    })
  })

  afterEach(() => {
    server.events.removeAllListeners()
  })

  const peticiones = () => Promise.all(enviadas)

  const deMetodo = async (metodo: string) => (await peticiones()).filter((peticion) => peticion.metodo === metodo)

  const original = (id: number) => semana(SEMANA_1)?.find((item) => item.jobSchedulesId === id) as Schedule

  function ausentes(date: string, ...employeesIds: number[]) {
    server.use(
      http.get(RUTA_AUSENCIAS, ({ request }) => {
        const params = new URL(request.url).searchParams
        const enRango = params.get('from')! <= date && date <= params.get('to')!
        return HttpResponse.json(
          (enRango ? employeesIds : []).map((employeesId, indice) => ({
            id: 100 + indice,
            employeesId,
            date,
            absenceType: 'Sick',
            absenceComment: null,
          })),
        )
      }),
    )
  }

  async function enServidor(date: string) {
    const respuesta = await fetch(`/v2/job-management/schedules?from=${date}&to=${date}`)
    return (await respuesta.json()) as { jobSchedulesId: number; employeesIds: number[] }[]
  }

  const enCache = (clave: readonly unknown[], date: string) =>
    semana(clave)
      ?.filter((item) => item.date === date)
      .map((item) => ({ id: item.jobSchedulesId, empleados: item.employeesIds }))

  function copiar(originales: number[], date: string) {
    const { result } = renderHook(() => useCopySchedules(), { wrapper: envoltorio })
    act(() => {
      result.current.mutate({ schedules: originales.map(original), date })
    })
    return result
  }

  it('escenario "El servidor incluye a un ausente": la copia queda solo con Ana en la caché y en el servidor', async () => {
    ausentes(VIERNES, LUIS)

    const result = copiar([1], VIERNES)

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(enCache(SEMANA_1, VIERNES)).toEqual([{ id: 5, empleados: [ANA] }])
    expect(semana(SEMANA_1)?.find((item) => item.jobSchedulesId === 5)).toMatchObject({
      job: original(1).job,
      startTime: '07:00',
      scheduleComment: null,
    })
    expect(await deMetodo('PUT')).toEqual([
      expect.objectContaining({ ruta: '/v2/job-management/schedules/5/employees', cuerpo: { employeesIds: [ANA] } }),
    ])
    expect((await enServidor(VIERNES)).map((item) => item.employeesIds)).toEqual([[ANA]])
    expect(original(1).employeesIds).toEqual([ANA, LUIS])
    expect(onMutationError).not.toHaveBeenCalled()
  })

  it('al copiar varias, solo la copia con el ausente genera un PUT y las demás entran sin cambios', async () => {
    ausentes(VIERNES, LUIS)

    const result = copiar([1, 2, 3], VIERNES)

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(await deMetodo('PUT')).toHaveLength(1)
    expect(enCache(SEMANA_1, VIERNES)?.map((item) => item.empleados)).toEqual([[ANA], [8], [ANA]])
    expect(result.current.data?.map((item) => item.employeesIds)).toEqual([[ANA], [8], [ANA]])
  })

  it('si todos los empleados de la copia están ausentes, se envía la lista vacía', async () => {
    ausentes(VIERNES, ANA, LUIS)

    const result = copiar([1], VIERNES)

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect((await deMetodo('PUT')).map((peticion) => peticion.cuerpo)).toEqual([{ employeesIds: [] }])
    expect(enCache(SEMANA_1, VIERNES)).toEqual([{ id: 5, empleados: [] }])
  })

  it('las copias no se muestran hasta que termina la retirada del ausente', async () => {
    ausentes(VIERNES, LUIS)
    const liberar = pausar('put', RUTA_EMPLEADOS)

    const result = copiar([1, 3], VIERNES)

    await waitFor(async () => expect(await deMetodo('PUT')).toHaveLength(1))
    expect(result.current.isPending).toBe(true)
    expect(ids(SEMANA_1)).toEqual([1, 2, 3, 4])

    liberar()

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(ids(SEMANA_1)).toHaveLength(6)
  })

  it('escenario "Ausente en otra semana": pide las ausencias de la fecha de destino y la copia queda sin Luis', async () => {
    ausentes(MARTES_SIGUIENTE, LUIS)

    const result = copiar([1, 2], MARTES_SIGUIENTE)

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    const [primera] = await peticiones()
    expect(primera).toMatchObject({
      metodo: 'GET',
      ruta: RUTA_AUSENCIAS,
      consulta: `?from=${MARTES_SIGUIENTE}&to=${MARTES_SIGUIENTE}`,
    })
    expect(enCache(SEMANA_2, MARTES_SIGUIENTE)?.map((item) => item.empleados)).toEqual([[ANA], [ANA]])
    expect((await enServidor(MARTES_SIGUIENTE)).map((item) => item.employeesIds)).toEqual([[ANA], [ANA]])
  })

  it('una ausencia de Luis en otra fecha no lo quita de la copia', async () => {
    ausentes(MARTES_SIGUIENTE, LUIS)

    const result = copiar([1], VIERNES)

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(enCache(SEMANA_1, VIERNES)).toEqual([{ id: 5, empleados: [ANA, LUIS] }])
    expect(await deMetodo('PUT')).toEqual([])
  })

  it('si el servidor ya omite a los ausentes, no hay ningún PUT', async () => {
    semilla.absences.push({
      employeeAbsencesId: 2,
      employeesId: LUIS,
      date: VIERNES,
      absenceType: 'Sick',
      absenceComment: null,
    })
    server.resetHandlers(...createHandlers(semilla))

    const result = copiar([1, 2], VIERNES)

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect((await peticiones()).map((peticion) => peticion.metodo)).toEqual(['GET', 'POST', 'PATCH'])
    expect(enCache(SEMANA_1, VIERNES)?.map((item) => item.empleados)).toEqual([[ANA], [ANA]])
  })

  it('escenario "Fallo al consultar las ausencias": no se llama a la copia, no aparece ninguna y se avisa', async () => {
    const antes = estadoCache()
    server.use(http.get(RUTA_AUSENCIAS, error500))

    const result = copiar([1], VIERNES)

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect((await peticiones()).map((peticion) => peticion.metodo)).toEqual(['GET'])
    expect(estadoCache()).toEqual(antes)
    expect(await enServidor(VIERNES)).toEqual([])
    expect(onMutationError).toHaveBeenCalledTimes(1)
    expect(onMutationError).toHaveBeenCalledWith(MENSAJE_ESPERADO)
  })

  // La copia no lleva comentario: el servidor lo copia y el frontend lo borra con un `PATCH`.
  describe('la copia no lleva el comentario de la original', () => {
    const borrarComentario = (id: number) =>
      expect.objectContaining({
        metodo: 'PATCH',
        ruta: `/v2/job-management/schedules/${id}`,
        cuerpo: { scheduleComment: null },
      })

    const comentarios = async (date: string) =>
      ((await enServidor(date)) as unknown as { scheduleComment: string | null }[]).map((item) => item.scheduleComment)

    it('con comentario: la copia queda en null en la caché y en el servidor, y el original lo conserva', async () => {
      const result = copiar([1], VIERNES)

      await waitFor(() => expect(result.current.isSuccess).toBe(true))
      expect((await peticiones()).map((peticion) => peticion.metodo)).toEqual(['GET', 'POST', 'PATCH'])
      expect(await deMetodo('PATCH')).toEqual([borrarComentario(5)])
      expect(result.current.data?.map((item) => item.scheduleComment)).toEqual([null])
      expect(semana(SEMANA_1)?.find((item) => item.jobSchedulesId === 5)?.scheduleComment).toBeNull()
      expect(await comentarios(VIERNES)).toEqual([null])
      expect(original(1).scheduleComment).toBe('Llevar escalera')
      expect(await comentarios('2026-11-02')).toContain('Llevar escalera')
    })

    it('sin comentario no hay ningún PATCH', async () => {
      const result = copiar([2, 3], VIERNES)

      await waitFor(() => expect(result.current.isSuccess).toBe(true))
      expect((await peticiones()).map((peticion) => peticion.metodo)).toEqual(['GET', 'POST'])
    })

    it('al copiar varias, solo la copia con comentario genera un PATCH', async () => {
      const result = copiar([1, 2, 3], VIERNES)

      await waitFor(() => expect(result.current.isSuccess).toBe(true))
      expect(await deMetodo('PATCH')).toHaveLength(1)
      expect(result.current.data?.map((item) => item.scheduleComment)).toEqual([null, null, null])
    })

    it('con un ausente y comentario: primero el PUT y después el PATCH, y la copia queda con ambos cambios', async () => {
      ausentes(VIERNES, LUIS)

      const result = copiar([1], VIERNES)

      await waitFor(() => expect(result.current.isSuccess).toBe(true))
      expect((await peticiones()).map((peticion) => peticion.metodo)).toEqual(['GET', 'POST', 'PUT', 'PATCH'])
      expect(await deMetodo('PATCH')).toEqual([borrarComentario(5)])
      expect(result.current.data).toEqual([expect.objectContaining({ employeesIds: [ANA], scheduleComment: null })])
      expect(enCache(SEMANA_1, VIERNES)).toEqual([{ id: 5, empleados: [ANA] }])
    })

    it('si el PATCH falla, se eliminan todas las copias y se emite el mensaje de error', async () => {
      const antes = estadoCache()
      server.use(http.patch(RUTA_PROGRAMACION, error500))

      const result = copiar([1, 2, 3], VIERNES)

      await waitFor(() => expect(result.current.isError).toBe(true))
      expect((await deMetodo('DELETE')).map((peticion) => peticion.ruta).sort()).toEqual(
        [5, 6, 7].map((id) => `/v2/job-management/schedules/${id}`),
      )
      expect(await enServidor(VIERNES)).toEqual([])
      expect(estadoCache()).toEqual(antes)
      expect(onMutationError).toHaveBeenCalledTimes(1)
      expect(onMutationError).toHaveBeenCalledWith(MENSAJE_ESPERADO)
    })
  })

  describe('escenario "Fallo al retirar a un ausente"', () => {
    const MENSAJE_PUT = 'No se puede retirar al empleado'
    const rechazo = () => HttpResponse.json({ error: MENSAJE_PUT }, { status: 422 })
    const borradas = async () => (await deMetodo('DELETE')).map((peticion) => peticion.ruta).sort()
    const TODAS = [5, 6, 7].map((id) => `/v2/job-management/schedules/${id}`)

    it('se borran todas las copias, también las que no tenían ausentes, y el error es el del PUT', async () => {
      const antes = estadoCache()
      ausentes(VIERNES, LUIS)
      server.use(http.put(RUTA_EMPLEADOS, rechazo))

      const result = copiar([1, 2, 3], VIERNES)

      await waitFor(() => expect(result.current.isError).toBe(true))
      expect(await borradas()).toEqual(TODAS)
      expect(await enServidor(VIERNES)).toEqual([])
      expect(estadoCache()).toEqual(antes)
      expect(result.current.error?.message).toContain(MENSAJE_PUT)
      expect(onMutationError).toHaveBeenCalledTimes(1)
      expect(onMutationError).toHaveBeenCalledWith(`Couldn't save the change. ${MENSAJE_PUT}`)
    })

    it('espera a los demás PUT antes de borrar las copias', async () => {
      ausentes(VIERNES, ANA)
      let liberar!: () => void
      const pausa = new Promise<void>((resolve) => {
        liberar = resolve
      })
      let primero = true
      server.use(
        http.put(RUTA_EMPLEADOS, async () => {
          if (primero) {
            primero = false
            return rechazo()
          }
          await pausa
          return undefined
        }),
      )

      const result = copiar([1, 2, 3], VIERNES)

      await waitFor(async () => expect(await deMetodo('PUT')).toHaveLength(2))
      await act(() => new Promise((resolve) => setTimeout(resolve, 100)))
      expect(await deMetodo('DELETE')).toEqual([])
      expect(result.current.isPending).toBe(true)

      liberar()

      await waitFor(() => expect(result.current.isError).toBe(true))
      expect(await borradas()).toEqual(TODAS)
      expect(await enServidor(VIERNES)).toEqual([])
      expect(enCache(SEMANA_1, VIERNES)).toEqual([])
    })

    it('si además falla un DELETE, intenta borrar el resto, no deja copias en la caché y el error sigue siendo el del PUT', async () => {
      const antes = estadoCache()
      ausentes(VIERNES, LUIS)
      server.use(
        http.put(RUTA_EMPLEADOS, rechazo),
        http.delete(RUTA_PROGRAMACION, ({ params }) => (params.id === '5' ? error500() : undefined)),
      )

      const result = copiar([1, 2, 3], VIERNES)

      await waitFor(() => expect(result.current.isError).toBe(true))
      expect(await borradas()).toEqual(TODAS)
      expect((await enServidor(VIERNES)).map((item) => item.jobSchedulesId)).toEqual([5])
      expect(estadoCache()).toEqual(antes)
      expect(client.getQueryState(SEMANA_1)?.isInvalidated).toBe(true)
      expect(onMutationError).toHaveBeenCalledTimes(1)
      expect(onMutationError).toHaveBeenCalledWith(`Couldn't save the change. ${MENSAJE_PUT}`)
    })
  })
})

describe('useUpdateSchedule', () => {
  it('mueve la programación de día antes de la respuesta y conserva sus empleados', async () => {
    const liberar = pausar('patch', '/v2/job-management/schedules/:id')
    const { result } = renderHook(() => useUpdateSchedule(), { wrapper: envoltorio })

    act(() => {
      result.current.mutate({ id: 1, changes: { date: '2026-11-05' } })
    })

    await waitFor(() => expect(semana(SEMANA_1)?.find((item) => item.jobSchedulesId === 1)?.date).toBe('2026-11-05'))
    expect(semana(SEMANA_1)?.find((item) => item.jobSchedulesId === 1)).toMatchObject({
      startTime: '07:00',
      employeesIds: [3, 5],
    })
    expect(semana(SEMANA_1)).toHaveLength(4)
    expect(result.current.isPending).toBe(true)

    liberar()

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(semana(SEMANA_1)?.find((item) => item.jobSchedulesId === 1)?.date).toBe('2026-11-05')
    expect(onMutationError).not.toHaveBeenCalled()
  })

  it('cambia la hora de inicio antes de la respuesta', async () => {
    const liberar = pausar('patch', '/v2/job-management/schedules/:id')
    const { result } = renderHook(() => useUpdateSchedule(), { wrapper: envoltorio })

    act(() => {
      result.current.mutate({ id: 2, changes: { startTime: '10:30' } })
    })

    await waitFor(() => expect(semana(SEMANA_1)?.find((item) => item.jobSchedulesId === 2)?.startTime).toBe('10:30'))
    liberar()
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
  })

  it('cambia el comentario antes de la respuesta y conserva la fecha, la hora y los empleados', async () => {
    const liberar = pausar('patch', '/v2/job-management/schedules/:id')
    const { result } = renderHook(() => useUpdateSchedule(), { wrapper: envoltorio })

    act(() => {
      result.current.mutate({ id: 1, changes: { scheduleComment: 'Llevar andamio' } })
    })

    await waitFor(() =>
      expect(semana(SEMANA_1)?.find((item) => item.jobSchedulesId === 1)?.scheduleComment).toBe('Llevar andamio'),
    )
    expect(semana(SEMANA_1)?.find((item) => item.jobSchedulesId === 1)).toMatchObject({
      date: '2026-11-02',
      startTime: '07:00',
      employeesIds: [3, 5],
    })
    liberar()
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.scheduleComment).toBe('Llevar andamio')
  })

  it('ante un 500 al cambiar el comentario vuelve el comentario anterior y se emite el mensaje de error', async () => {
    const antes = estadoCache()
    const liberar = pausar('patch', '/v2/job-management/schedules/:id', error500)
    const { result } = renderHook(() => useUpdateSchedule(), { wrapper: envoltorio })

    act(() => {
      result.current.mutate({ id: 1, changes: { scheduleComment: null } })
    })

    await waitFor(() => expect(semana(SEMANA_1)?.find((item) => item.jobSchedulesId === 1)?.scheduleComment).toBeNull())
    liberar()

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(semana(SEMANA_1)?.find((item) => item.jobSchedulesId === 1)?.scheduleComment).toBe('Llevar escalera')
    expect(estadoCache()).toEqual(antes)
    expect(onMutationError).toHaveBeenCalledWith(MENSAJE_ESPERADO)
  })

  it('mover a una fecha de otra semana cacheada la quita de una y la pone en la otra', async () => {
    const liberar = pausar('patch', '/v2/job-management/schedules/:id')
    const { result } = renderHook(() => useUpdateSchedule(), { wrapper: envoltorio })

    act(() => {
      result.current.mutate({ id: 1, changes: { date: '2026-11-10', startTime: '08:00' } })
    })

    await waitFor(() => expect(ids(SEMANA_2)).toEqual([1]))
    expect(ids(SEMANA_1)).toEqual([2, 3, 4])
    expect(semana(SEMANA_2)?.[0]).toMatchObject({ date: '2026-11-10', startTime: '08:00', employeesIds: [3, 5] })

    liberar()

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(ids(SEMANA_1)).toEqual([2, 3, 4])
    expect(ids(SEMANA_2)).toEqual([1])
  })

  it('fallo al mover: ante un 500 vuelve a su día original y se emite el mensaje de error', async () => {
    const antes = estadoCache()
    const liberar = pausar('patch', '/v2/job-management/schedules/:id', error500)
    const { result } = renderHook(() => useUpdateSchedule(), { wrapper: envoltorio })

    act(() => {
      result.current.mutate({ id: 1, changes: { date: '2026-11-05' } })
    })

    await waitFor(() => expect(semana(SEMANA_1)?.find((item) => item.jobSchedulesId === 1)?.date).toBe('2026-11-05'))
    liberar()

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(semana(SEMANA_1)?.find((item) => item.jobSchedulesId === 1)?.date).toBe('2026-11-02')
    expect(estadoCache()).toEqual(antes)
    expect(onMutationError).toHaveBeenCalledTimes(1)
    expect(onMutationError).toHaveBeenCalledWith(MENSAJE_ESPERADO)
  })

  it('ante un 500 al mover a otra semana, las dos semanas vuelven al estado anterior', async () => {
    const antes = estadoCache()
    const liberar = pausar('patch', '/v2/job-management/schedules/:id', error500)
    const { result } = renderHook(() => useUpdateSchedule(), { wrapper: envoltorio })

    act(() => {
      result.current.mutate({ id: 1, changes: { date: '2026-11-10' } })
    })

    await waitFor(() => expect(ids(SEMANA_2)).toEqual([1]))
    liberar()

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(estadoCache()).toEqual(antes)
    expect(onMutationError).toHaveBeenCalledWith(MENSAJE_ESPERADO)
  })

  it('con una semana visible montada, tras guardar vuelve a pedirla al servidor', async () => {
    const pedidas: string[] = []
    server.use(
      http.get('/v2/job-management/schedules', ({ request }) => {
        pedidas.push(new URL(request.url).search)
      }),
    )
    const { result } = renderHook(
      () => ({ semanaVisible: useWeekSchedules('2026-11-01', '2026-11-07'), mover: useUpdateSchedule() }),
      { wrapper: envoltorio },
    )
    await waitFor(() => expect(result.current.semanaVisible.isFetching).toBe(false))
    const peticionesPrevias = pedidas.length

    act(() => {
      result.current.mover.mutate({ id: 1, changes: { date: '2026-11-05' } })
    })

    await waitFor(() => expect(result.current.mover.isSuccess).toBe(true))
    await waitFor(() => expect(pedidas.length).toBeGreaterThan(peticionesPrevias))
    await waitFor(() => expect(result.current.semanaVisible.isFetching).toBe(false))
    expect(result.current.semanaVisible.data?.find((item) => item.jobSchedulesId === 1)?.date).toBe('2026-11-05')
  })
})

describe('useDeleteSchedule', () => {
  it('quita la programación antes de la respuesta', async () => {
    const liberar = pausar('delete', '/v2/job-management/schedules/:id')
    const { result } = renderHook(() => useDeleteSchedule(), { wrapper: envoltorio })

    act(() => {
      result.current.mutate(4)
    })

    await waitFor(() => expect(ids(SEMANA_1)).toEqual([1, 2, 3]))
    expect(result.current.isPending).toBe(true)

    liberar()

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(ids(SEMANA_1)).toEqual([1, 2, 3])
    expect(onMutationError).not.toHaveBeenCalled()
  })

  it('ante un 500 la programación vuelve y se emite el mensaje de error', async () => {
    const antes = estadoCache()
    const liberar = pausar('delete', '/v2/job-management/schedules/:id', error500)
    const { result } = renderHook(() => useDeleteSchedule(), { wrapper: envoltorio })

    act(() => {
      result.current.mutate(1)
    })

    await waitFor(() => expect(ids(SEMANA_1)).toEqual([2, 3, 4]))
    liberar()

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(estadoCache()).toEqual(antes)
    expect(onMutationError).toHaveBeenCalledTimes(1)
    expect(onMutationError).toHaveBeenCalledWith(MENSAJE_ESPERADO)
  })
})

describe('useReplaceEmployees', () => {
  it('reemplaza los empleados antes de la respuesta', async () => {
    const liberar = pausar('put', '/v2/job-management/schedules/:id/employees')
    const { result } = renderHook(() => useReplaceEmployees(), { wrapper: envoltorio })

    act(() => {
      result.current.mutate({ id: 3, employeesIds: [1, 2] })
    })

    await waitFor(() => expect(semana(SEMANA_1)?.find((item) => item.jobSchedulesId === 3)?.employeesIds).toEqual([1, 2]))
    expect(semana(SEMANA_1)?.find((item) => item.jobSchedulesId === 3)).toMatchObject({ date: '2026-11-03', startTime: '07:00' })
    expect(result.current.isPending).toBe(true)

    liberar()

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(semana(SEMANA_1)?.find((item) => item.jobSchedulesId === 3)?.employeesIds).toEqual([1, 2])
    expect(onMutationError).not.toHaveBeenCalled()
  })

  it('ante un 500 los empleados vuelven a los anteriores y se emite el mensaje de error', async () => {
    const antes = estadoCache()
    const liberar = pausar('put', '/v2/job-management/schedules/:id/employees', error500)
    const { result } = renderHook(() => useReplaceEmployees(), { wrapper: envoltorio })

    act(() => {
      result.current.mutate({ id: 1, employeesIds: [] })
    })

    await waitFor(() => expect(semana(SEMANA_1)?.find((item) => item.jobSchedulesId === 1)?.employeesIds).toEqual([]))
    liberar()

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(semana(SEMANA_1)?.find((item) => item.jobSchedulesId === 1)?.employeesIds).toEqual([3, 5])
    expect(estadoCache()).toEqual(antes)
    expect(onMutationError).toHaveBeenCalledTimes(1)
    expect(onMutationError).toHaveBeenCalledWith(MENSAJE_ESPERADO)
  })
})

describe('useCreateAbsence', () => {
  const AUSENCIAS_1 = queryKeys.absences('2026-11-01', '2026-11-07')
  const AUSENCIAS_2 = queryKeys.absences('2026-11-08', '2026-11-14')
  const AUSENCIA_SEMILLA: Absence = {
    employeeAbsencesId: 1,
    employeesId: 7,
    date: '2026-11-04',
    absenceType: 'Vacation',
    absenceComment: 'Viaje familiar',
  }
  const ausencias = (clave: readonly unknown[]) => client.getQueryData<Absence[]>(clave)
  const empleadosDe = (id: number) => semana(SEMANA_1)?.find((item) => item.jobSchedulesId === id)?.employeesIds

  beforeEach(() => {
    client.setQueryData(AUSENCIAS_1, [{ ...AUSENCIA_SEMILLA }])
    client.setQueryData(AUSENCIAS_2, [])
  })

  it('muestra la ausencia temporal y quita al empleado de las programaciones de esa fecha antes de la respuesta', async () => {
    const liberar = pausar('post', '*/v2/job-management/absences')
    // Ana (3) también está en una programación de otro día: esa no debe cambiar.
    client.setQueryData(
      SEMANA_1,
      semana(SEMANA_1)?.map((item) => (item.jobSchedulesId === 3 ? { ...item, employeesIds: [3, 8] } : item)),
    )
    const { result } = renderHook(() => useCreateAbsence(), { wrapper: envoltorio })

    act(() => {
      result.current.mutate({ employeesId: 3, date: '2026-11-02', absenceType: 'Off' })
    })

    await waitFor(() => expect(ausencias(AUSENCIAS_1)).toHaveLength(2))
    const temporal = ausencias(AUSENCIAS_1)?.find((item) => item.employeeAbsencesId < 0)
    expect(temporal).toMatchObject({ employeesId: 3, date: '2026-11-02', absenceType: 'Off', absenceComment: null })
    expect(ausencias(AUSENCIAS_2)).toEqual([])
    expect(empleadosDe(1)).toEqual([5])
    expect(empleadosDe(2)).toEqual([])
    expect(empleadosDe(3)).toEqual([3, 8])
    expect(result.current.isPending).toBe(true)

    liberar()
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
  })

  it('tras el éxito la ausencia tiene el id del servidor y las programaciones reflejan updatedSchedules', async () => {
    const { result } = renderHook(() => useCreateAbsence(), { wrapper: envoltorio })

    act(() => {
      result.current.mutate({ employeesId: 3, date: '2026-11-02', absenceType: 'Sick', absenceComment: 'Gripe' })
    })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(ausencias(AUSENCIAS_1)).toEqual([
      AUSENCIA_SEMILLA,
      { employeeAbsencesId: 2, employeesId: 3, date: '2026-11-02', absenceType: 'Sick', absenceComment: 'Gripe' },
    ])
    expect(empleadosDe(1)).toEqual([5])
    expect(empleadosDe(2)).toEqual([])
    expect(semana(SEMANA_1)?.find((item) => item.jobSchedulesId === 1)?.job.jobsId).toBe(7)
    expect(onMutationError).not.toHaveBeenCalled()
  })

  it('ante un 500 las dos cachés vuelven al estado anterior y se emite el mensaje de error', async () => {
    const antes = { ...estadoCache(), ausencias1: structuredClone(ausencias(AUSENCIAS_1)), ausencias2: structuredClone(ausencias(AUSENCIAS_2)) }
    const liberar = pausar('post', '*/v2/job-management/absences', error500)
    const { result } = renderHook(() => useCreateAbsence(), { wrapper: envoltorio })

    act(() => {
      result.current.mutate({ employeesId: 3, date: '2026-11-02', absenceType: 'Off' })
    })

    await waitFor(() => expect(ausencias(AUSENCIAS_1)).toHaveLength(2))
    expect(empleadosDe(1)).toEqual([5])
    liberar()

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(estadoCache()).toEqual({ semana1: antes.semana1, semana2: antes.semana2 })
    expect(ausencias(AUSENCIAS_1)).toEqual(antes.ausencias1)
    expect(ausencias(AUSENCIAS_2)).toEqual(antes.ausencias2)
    expect(onMutationError).toHaveBeenCalledTimes(1)
    expect(onMutationError).toHaveBeenCalledWith(MENSAJE_ESPERADO)
    expect(onMutationError.mock.calls[0][0].startsWith("Couldn't save the change.")).toBe(true)
  })

  it('al terminar invalida las ausencias y las programaciones', async () => {
    const { result } = renderHook(() => useCreateAbsence(), { wrapper: envoltorio })

    act(() => {
      result.current.mutate({ employeesId: 3, date: '2026-11-02', absenceType: 'Off' })
    })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(client.getQueryState(AUSENCIAS_1)?.isInvalidated).toBe(true)
    expect(client.getQueryState(SEMANA_1)?.isInvalidated).toBe(true)
  })
})

describe('useDeleteAbsence', () => {
  const AUSENCIAS_1 = queryKeys.absences('2026-11-01', '2026-11-07')
  const AUSENCIA_SEMILLA: Absence = {
    employeeAbsencesId: 1,
    employeesId: 7,
    date: '2026-11-04',
    absenceType: 'Vacation',
    absenceComment: 'Viaje familiar',
  }
  const ausencias = () => client.getQueryData<Absence[]>(AUSENCIAS_1)

  beforeEach(() => {
    client.setQueryData(AUSENCIAS_1, [{ ...AUSENCIA_SEMILLA }])
  })

  it('quita la ausencia antes de la respuesta', async () => {
    const liberar = pausar('delete', '*/v2/job-management/absences/:id')
    const { result } = renderHook(() => useDeleteAbsence(), { wrapper: envoltorio })

    act(() => {
      result.current.mutate(1)
    })

    await waitFor(() => expect(ausencias()).toEqual([]))
    expect(result.current.isPending).toBe(true)

    liberar()

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(ausencias()).toEqual([])
    expect(onMutationError).not.toHaveBeenCalled()
  })

  it('ante un 500 la ausencia vuelve y se emite el mensaje de error', async () => {
    const liberar = pausar('delete', '*/v2/job-management/absences/:id', error500)
    const { result } = renderHook(() => useDeleteAbsence(), { wrapper: envoltorio })

    act(() => {
      result.current.mutate(1)
    })

    await waitFor(() => expect(ausencias()).toEqual([]))
    liberar()

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(ausencias()).toEqual([AUSENCIA_SEMILLA])
    expect(onMutationError).toHaveBeenCalledTimes(1)
    expect(onMutationError).toHaveBeenCalledWith(MENSAJE_ESPERADO)
  })
})

// Tarea 5.4 de `copy-schedules-and-filters`: requisito "Respuesta inmediata al publicar" de
// `specs/schedule-publishing/spec.md`. Publicar y despublicar son optimistas, y si el servidor
// falla la caché vuelve al estado anterior y se emite el mensaje. Ninguna entra en la pila de deshacer.
describe('usePublishDay y useUnpublishDay', () => {
  const PUBLICADOS_1 = queryKeys.publishedDays('2026-11-01', '2026-11-07')
  const PUBLICADOS_2 = queryKeys.publishedDays('2026-11-08', '2026-11-14')
  const LUNES: PublishedDay = { date: '2026-11-02', publishedAt: '2026-11-02T16:05:00Z', publishedBy: 'Demo User' }
  const publicados = (clave: readonly unknown[]) => client.getQueryData<PublishedDay[]>(clave)
  const RUTA_DIA = '*/v2/job-management/published-days/:date'

  beforeEach(() => {
    client.setQueryData(PUBLICADOS_1, [{ ...LUNES }])
    client.setQueryData(PUBLICADOS_2, [])
    useAuthStore.setState({
      user: { email: 'ana@example.com', fullName: 'Ana Pérez', id: '7', roles: [{ id: 1, name: 'Admin' }] },
    })
  })

  afterEach(() => {
    useAuthStore.setState({ user: null })
  })

  describe('usePublishDay', () => {
    it('muestra el día de inmediato con el fullName de la sesión y luego la respuesta del servidor lo sustituye', async () => {
      const liberar = pausar('put', RUTA_DIA)
      const { result } = renderHook(() => usePublishDay(), { wrapper: envoltorio })

      act(() => {
        result.current.mutate('2026-11-04')
      })

      await waitFor(() => expect(publicados(PUBLICADOS_1)).toHaveLength(2))
      const temporal = publicados(PUBLICADOS_1)?.find((dia) => dia.date === '2026-11-04')
      expect(temporal).toMatchObject({ date: '2026-11-04', publishedBy: 'Ana Pérez' })
      expect(temporal?.publishedAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/)
      expect(publicados(PUBLICADOS_1)?.map((dia) => dia.date)).toEqual(['2026-11-02', '2026-11-04'])
      expect(publicados(PUBLICADOS_2)).toEqual([])
      expect(result.current.isPending).toBe(true)

      liberar()

      await waitFor(() => expect(result.current.isSuccess).toBe(true))
      const real = publicados(PUBLICADOS_1)?.find((dia) => dia.date === '2026-11-04')
      expect(real).toEqual({ date: '2026-11-04', publishedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/), publishedBy: 'Demo User' })
      expect(publicados(PUBLICADOS_1)).toHaveLength(2)
      expect(onMutationError).not.toHaveBeenCalled()
    })

    it('sin sesión cargada la fila temporal lleva publishedBy vacío', async () => {
      useAuthStore.setState({ user: null })
      const liberar = pausar('put', RUTA_DIA)
      const { result } = renderHook(() => usePublishDay(), { wrapper: envoltorio })

      act(() => {
        result.current.mutate('2026-11-04')
      })

      await waitFor(() => expect(publicados(PUBLICADOS_1)).toHaveLength(2))
      expect(publicados(PUBLICADOS_1)?.find((dia) => dia.date === '2026-11-04')?.publishedBy).toBe('')
      liberar()
      await waitFor(() => expect(result.current.isSuccess).toBe(true))
    })

    it('publica solo en la semana que contiene la fecha', async () => {
      const liberar = pausar('put', RUTA_DIA)
      const { result } = renderHook(() => usePublishDay(), { wrapper: envoltorio })

      act(() => {
        result.current.mutate('2026-11-10')
      })

      await waitFor(() => expect(publicados(PUBLICADOS_2)).toHaveLength(1))
      expect(publicados(PUBLICADOS_1)).toEqual([LUNES])
      liberar()
      await waitFor(() => expect(result.current.isSuccess).toBe(true))
    })

    it('ante un 500 la caché vuelve al estado anterior y se emite "Couldn\'t save the change. ..."', async () => {
      const antes = { semana1: structuredClone(publicados(PUBLICADOS_1)), semana2: structuredClone(publicados(PUBLICADOS_2)) }
      const liberar = pausar('put', RUTA_DIA, error500)
      const { result } = renderHook(() => usePublishDay(), { wrapper: envoltorio })

      act(() => {
        result.current.mutate('2026-11-04')
      })

      await waitFor(() => expect(publicados(PUBLICADOS_1)).toHaveLength(2))
      liberar()

      await waitFor(() => expect(result.current.isError).toBe(true))
      expect({ semana1: publicados(PUBLICADOS_1), semana2: publicados(PUBLICADOS_2) }).toEqual(antes)
      expect(onMutationError).toHaveBeenCalledTimes(1)
      expect(onMutationError).toHaveBeenCalledWith(MENSAJE_ESPERADO)
      expect(onMutationError.mock.calls[0][0].startsWith("Couldn't save the change.")).toBe(true)
    })

    it('ante un 422 la caché vuelve al estado anterior y el mensaje incluye el error del servidor', async () => {
      server.use(http.put(RUTA_DIA, () => HttpResponse.json({ error: 'La fecha no es válida' }, { status: 422 })))
      const { result } = renderHook(() => usePublishDay(), { wrapper: envoltorio })

      act(() => {
        result.current.mutate('2026-11-04')
      })

      await waitFor(() => expect(result.current.isError).toBe(true))
      expect(publicados(PUBLICADOS_1)).toEqual([LUNES])
      expect(onMutationError).toHaveBeenCalledWith("Couldn't save the change. La fecha no es válida")
    })

    it('ante un error de red la caché vuelve al estado anterior y el mensaje es "Couldn\'t save the change. Couldn\'t connect to the server"', async () => {
      server.use(http.put(RUTA_DIA, () => HttpResponse.error()))
      const { result } = renderHook(() => usePublishDay(), { wrapper: envoltorio })

      act(() => {
        result.current.mutate('2026-11-04')
      })

      await waitFor(() => expect(result.current.isError).toBe(true))
      expect(publicados(PUBLICADOS_1)).toEqual([LUNES])
      expect(onMutationError).toHaveBeenCalledWith("Couldn't save the change. Couldn't connect to the server")
    })

    it('al terminar invalida los días publicados', async () => {
      const { result } = renderHook(() => usePublishDay(), { wrapper: envoltorio })

      act(() => {
        result.current.mutate('2026-11-04')
      })

      await waitFor(() => expect(result.current.isSuccess).toBe(true))
      expect(client.getQueryState(PUBLICADOS_1)?.isInvalidated).toBe(true)
      expect(client.getQueryState(SEMANA_1)?.isInvalidated).toBeFalsy()
    })

    it('publicar un día ya publicado conserva el publishedAt original del servidor', async () => {
      const { result } = renderHook(() => usePublishDay(), { wrapper: envoltorio })

      act(() => {
        result.current.mutate('2026-11-02')
      })

      await waitFor(() => expect(result.current.isSuccess).toBe(true))
      expect(publicados(PUBLICADOS_1)).toEqual([LUNES])
    })
  })

  describe('useUnpublishDay', () => {
    it('quita el día de la caché antes de la respuesta', async () => {
      const liberar = pausar('delete', RUTA_DIA)
      const { result } = renderHook(() => useUnpublishDay(), { wrapper: envoltorio })

      act(() => {
        result.current.mutate('2026-11-02')
      })

      await waitFor(() => expect(publicados(PUBLICADOS_1)).toEqual([]))
      expect(result.current.isPending).toBe(true)

      liberar()

      await waitFor(() => expect(result.current.isSuccess).toBe(true))
      expect(publicados(PUBLICADOS_1)).toEqual([])
      expect(onMutationError).not.toHaveBeenCalled()
    })

    it('ante un 500 el día vuelve y se emite "Couldn\'t save the change. ..."', async () => {
      const liberar = pausar('delete', RUTA_DIA, error500)
      const { result } = renderHook(() => useUnpublishDay(), { wrapper: envoltorio })

      act(() => {
        result.current.mutate('2026-11-02')
      })

      await waitFor(() => expect(publicados(PUBLICADOS_1)).toEqual([]))
      liberar()

      await waitFor(() => expect(result.current.isError).toBe(true))
      expect(publicados(PUBLICADOS_1)).toEqual([LUNES])
      expect(publicados(PUBLICADOS_2)).toEqual([])
      expect(onMutationError).toHaveBeenCalledTimes(1)
      expect(onMutationError).toHaveBeenCalledWith(MENSAJE_ESPERADO)
    })

    it('despublicar un día que no estaba publicado deja la caché igual', async () => {
      const { result } = renderHook(() => useUnpublishDay(), { wrapper: envoltorio })

      act(() => {
        result.current.mutate('2026-11-05')
      })

      await waitFor(() => expect(result.current.isSuccess).toBe(true))
      expect(publicados(PUBLICADOS_1)).toEqual([LUNES])
    })

    it('al terminar invalida los días publicados', async () => {
      const { result } = renderHook(() => useUnpublishDay(), { wrapper: envoltorio })

      act(() => {
        result.current.mutate('2026-11-02')
      })

      await waitFor(() => expect(result.current.isSuccess).toBe(true))
      expect(client.getQueryState(PUBLICADOS_1)?.isInvalidated).toBe(true)
    })
  })

  describe('pila de deshacer', () => {
    function envoltorioConDeshacer({ children }: { children: ReactNode }) {
      return (
        <QueryClientProvider client={client}>
          <UndoProvider>{children}</UndoProvider>
        </QueryClientProvider>
      )
    }

    it('publicar y despublicar no apilan nada ni muestran el aviso de deshacer', async () => {
      const { result } = renderHook(() => ({ publicar: usePublishDay(), despublicar: useUnpublishDay(), deshacer: useUndo() }), {
        wrapper: envoltorioConDeshacer,
      })

      act(() => {
        result.current.publicar.mutate('2026-11-04')
      })
      await waitFor(() => expect(result.current.publicar.isSuccess).toBe(true))
      act(() => {
        result.current.despublicar.mutate('2026-11-02')
      })
      await waitFor(() => expect(result.current.despublicar.isSuccess).toBe(true))

      expect(result.current.deshacer.stack).toEqual([])
      expect(result.current.deshacer.toast).toBeNull()
    })

    it('un fallo al publicar tampoco apila nada', async () => {
      server.use(http.put(RUTA_DIA, error500))
      const { result } = renderHook(() => ({ publicar: usePublishDay(), deshacer: useUndo() }), {
        wrapper: envoltorioConDeshacer,
      })

      act(() => {
        result.current.publicar.mutate('2026-11-04')
      })
      await waitFor(() => expect(result.current.publicar.isError).toBe(true))

      expect(result.current.deshacer.stack).toEqual([])
    })
  })
})

// Tests de las utilidades de caché de días publicados (tarea 5.4 de `copy-schedules-and-filters`).
//
// Las semanas se guardan en la caché con la clave `['publishedDays', from, to]`.
import { QueryClient } from '@tanstack/react-query'
import { beforeEach, describe, expect, it } from 'vitest'
import { putPublishedDay, removeCachedPublishedDay } from './publishedDayCache'
import { queryKeys } from './queries'
import type { PublishedDay } from './types'

const SEMANA_1 = queryKeys.publishedDays('2026-11-01', '2026-11-07')
const SEMANA_2 = queryKeys.publishedDays('2026-11-08', '2026-11-14')

const LUNES_2: PublishedDay = { date: '2026-11-02', publishedAt: '2026-11-02T16:05:00Z', publishedBy: 'Demo User' }
const LUNES_9: PublishedDay = { date: '2026-11-09', publishedAt: '2026-11-09T16:05:00Z', publishedBy: 'Demo User' }

let client: QueryClient

beforeEach(() => {
  client = new QueryClient()
  client.setQueryData(SEMANA_1, [LUNES_2])
  client.setQueryData(SEMANA_2, [LUNES_9])
})

const semana = (clave: readonly unknown[]) => client.getQueryData<PublishedDay[]>(clave)

describe('putPublishedDay', () => {
  it('añade el día solo a la semana que contiene su fecha', () => {
    const nuevo: PublishedDay = { ...LUNES_2, date: '2026-11-05', publishedBy: 'Ana' }

    putPublishedDay(client, nuevo)

    expect(semana(SEMANA_1)).toEqual([LUNES_2, nuevo])
    expect(semana(SEMANA_2)).toEqual([LUNES_9])
  })

  it('deja la lista ordenada por fecha', () => {
    putPublishedDay(client, { ...LUNES_2, date: '2026-11-01' })
    putPublishedDay(client, { ...LUNES_2, date: '2026-11-06' })

    expect(semana(SEMANA_1)?.map((dia) => dia.date)).toEqual(['2026-11-01', '2026-11-02', '2026-11-06'])
  })

  it('incluye los extremos del rango (domingo y sábado)', () => {
    putPublishedDay(client, { ...LUNES_2, date: '2026-11-01' })
    putPublishedDay(client, { ...LUNES_2, date: '2026-11-07' })

    expect(semana(SEMANA_1)?.map((dia) => dia.date)).toEqual(['2026-11-01', '2026-11-02', '2026-11-07'])
  })

  it('reemplaza el día de la misma fecha sin duplicarlo (la respuesta sustituye a la fila temporal)', () => {
    const real: PublishedDay = { ...LUNES_2, publishedAt: '2026-11-02T17:30:00Z', publishedBy: 'Otra Persona' }

    putPublishedDay(client, real)

    expect(semana(SEMANA_1)).toEqual([real])
  })

  it('una fecha fuera de todas las semanas cacheadas no se añade a ninguna', () => {
    putPublishedDay(client, { ...LUNES_2, date: '2026-12-01' })

    expect(semana(SEMANA_1)).toEqual([LUNES_2])
    expect(semana(SEMANA_2)).toEqual([LUNES_9])
  })

  it('no da datos a una semana que todavía no tiene', () => {
    const cargando = queryKeys.publishedDays('2026-11-15', '2026-11-21')
    void client.prefetchQuery({ queryKey: cargando, queryFn: () => new Promise<PublishedDay[]>(() => {}) })

    putPublishedDay(client, { ...LUNES_2, date: '2026-11-16' })

    expect(semana(cargando)).toBeUndefined()
  })

  it('con la caché vacía no hace nada', () => {
    client.clear()

    putPublishedDay(client, LUNES_2)

    expect(semana(SEMANA_1)).toBeUndefined()
  })
})

describe('removeCachedPublishedDay', () => {
  it('quita el día de su semana sin tocar las demás', () => {
    removeCachedPublishedDay(client, '2026-11-02')

    expect(semana(SEMANA_1)).toEqual([])
    expect(semana(SEMANA_2)).toEqual([LUNES_9])
  })

  it('quita la fecha de todas las semanas cacheadas que la tengan', () => {
    client.setQueryData(SEMANA_2, [LUNES_9, { ...LUNES_2 }])

    removeCachedPublishedDay(client, '2026-11-02')

    expect(semana(SEMANA_1)).toEqual([])
    expect(semana(SEMANA_2)).toEqual([LUNES_9])
  })

  it('una fecha que no está en la caché no cambia nada', () => {
    removeCachedPublishedDay(client, '2026-11-05')

    expect(semana(SEMANA_1)).toEqual([LUNES_2])
    expect(semana(SEMANA_2)).toEqual([LUNES_9])
  })

  it('no da datos a una semana que todavía no tiene', () => {
    const cargando = queryKeys.publishedDays('2026-11-15', '2026-11-21')
    void client.prefetchQuery({ queryKey: cargando, queryFn: () => new Promise<PublishedDay[]>(() => {}) })

    removeCachedPublishedDay(client, '2026-11-16')

    expect(semana(cargando)).toBeUndefined()
  })
})

// Arrastres con "Full names" activado (cambio `full-names-and-copy-absences`): escenario
// "Arrastrar desde un nombre completo" de `specs/employee-assignment/spec.md` y "Soltar un job
// en un día reducido" de `specs/weekly-schedule-board/spec.md`.
//
// El arrastre se maneja con las acciones del gestor de @dnd-kit (ver `src/test/dnd.ts`). La
// semilla programa el lunes 2 "J-1024" (id 1) con Ana López (3) y Luis Martínez (5) y otra (id 2)
// con Ana; el martes 3 (id 3) con Carlos Ruiz (8). El fin de semana está vacío.
import { QueryClientProvider } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import { setupServer } from 'msw/node'
import { useMemo } from 'react'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { useEmployees, useWeekAbsences, useWeekSchedules } from '../api/queries'
import { createQueryClient } from '../api/queryClient'
import { WeekBoard } from '../board/WeekBoard'
import { JobCatalog } from '../catalog/JobCatalog'
import { absencesByDay, schedulesByDay } from '../lib/selectors'
import { createHandlers } from '../mocks/handlers'
import { createSeed } from '../mocks/seed'
import { CapturadorDelGestor, arrastrar, gestorActual, simularApisDeArrastre } from '../test/dnd'
import { UndoProvider } from '../undo/UndoProvider'
import { ScheduleDndProvider } from './ScheduleDndProvider'

simularApisDeArrastre()

const DIAS = ['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06', '2026-11-07']
const SABADO = '2026-11-07'
const NORMAL = 'minmax(0, 1fr)'

const server = setupServer()
let client: QueryClient

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' })
})

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 3, 10, 0))
  server.resetHandlers(...createHandlers(createSeed(new Date(2026, 10, 3))))
  client = createQueryClient()
  client.setDefaultOptions({ queries: { retry: false } })
})

afterEach(() => {
  client.clear()
  vi.useRealTimers()
})

afterAll(() => {
  server.close()
})

function Tablero() {
  const schedules = useWeekSchedules(DIAS[0], DIAS[6])
  const employees = useEmployees()
  const absences = useWeekAbsences(DIAS[0], DIAS[6])
  const employeesById = useMemo(
    () => new Map((employees.data ?? []).map((employee) => [employee.employeesId, employee])),
    [employees.data],
  )
  const byDay = useMemo(() => schedulesByDay(schedules.data ?? [], DIAS), [schedules.data])
  const absencesOfDay = useMemo(() => absencesByDay(absences.data ?? [], DIAS), [absences.data])

  return (
    <ScheduleDndProvider schedules={schedules.data ?? []} absences={absences.data ?? []}>
      <CapturadorDelGestor />
      <JobCatalog counts={new Map()} />
      <WeekBoard
        days={DIAS}
        today="2026-11-03"
        schedulesByDay={byDay}
        absencesByDay={absencesOfDay}
        employeesById={employeesById}
        fullNames
      />
    </ScheduleDndProvider>
  )
}

async function renderTablero() {
  render(
    <QueryClientProvider client={client}>
      <UndoProvider>
        <Tablero />
      </UndoProvider>
    </QueryClientProvider>,
  )
  await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(4))
  await waitFor(() => expect(screen.getAllByTitle('Ana López')).toHaveLength(2))
}

const columnaDelDia = (nombre: string) => screen.getByText(nombre).parentElement?.parentElement as HTMLElement
const tarjetasDelDia = (nombre: string) => within(columnaDelDia(nombre)).queryAllByRole('article')
const nombresEnTarjeta = (tarjeta: HTMLElement) =>
  Array.from(tarjeta.querySelectorAll('span[title]:not([aria-label^="Comment:"])')).map((elemento) => elemento.textContent)
const columnas = () => (columnaDelDia('Sun').parentElement as HTMLElement).style.getPropertyValue('--columns')

describe('ScheduleDndProvider con nombres completos', () => {
  it('escenario "Arrastrar desde un nombre completo": Ana sale de la primera tarjeta y entra en la del martes', async () => {
    await renderTablero()
    const [lunes] = tarjetasDelDia('Mon')
    const ana = within(lunes).getByText('Ana López')
    // Lo que se arrastra es el propio elemento con el nombre completo.
    await waitFor(() => expect(gestorActual().registry.draggables.get('employee-3-in-1')?.element).toBe(ana))

    await arrastrar('employee-3-in-1', 'card-3')

    await waitFor(() => expect(nombresEnTarjeta(tarjetasDelDia('Tue')[0])).toEqual(['Carlos Ruiz', 'Ana López']))
    expect(nombresEnTarjeta(tarjetasDelDia('Mon')[0])).toEqual(['Luis Martínez'])
    // El contador de ambas tarjetas se actualiza.
    expect(within(tarjetasDelDia('Mon')[0]).getByLabelText('1 employee')).toHaveTextContent('1')
    expect(within(tarjetasDelDia('Tue')[0]).getByLabelText('2 employees')).toHaveTextContent('2')
  })

  it('escenario "Soltar un job en un día reducido": queda programado el sábado y este recupera el ancho normal', async () => {
    await renderTablero()
    expect(columnas()).toBe(['80px', ...Array(5).fill(NORMAL), '80px'].join(' '))
    expect(columnaDelDia('Sat')).toHaveClass(/collapsed/)

    await arrastrar('job-14', `day-${SABADO}`)

    await waitFor(() => expect(tarjetasDelDia('Sat')).toHaveLength(1))
    expect(tarjetasDelDia('Sat')[0]).toHaveTextContent('J-1031')
    expect(columnas()).toBe(['80px', ...Array(6).fill(NORMAL)].join(' '))
    expect(columnaDelDia('Sat')).not.toHaveClass(/collapsed/)
    expect(columnaDelDia('Sun')).toHaveClass(/collapsed/)
  })
})

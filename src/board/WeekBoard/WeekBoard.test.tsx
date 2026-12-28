// Tests del tablero de la semana (tarea 5.2 de `schedule-assign`): siete columnas de
// días, cada una con las tarjetas de sus programaciones.
import type { QueryClient } from '@tanstack/react-query'
import { render as renderizar, screen, within } from '@testing-library/react'
import { setupServer } from 'msw/node'
import type { ReactElement } from 'react'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createQueryClient } from '../../api/queryClient'
import type { Absence, Employee, IsoDate, Schedule } from '../../api/types'
import { absencesByDay } from '../../lib/selectors'
import { createHandlers } from '../../mocks/handlers'
import { createSeed } from '../../mocks/seed'
import { Proveedores } from '../../test/proveedores'
import { WeekBoard } from './WeekBoard'

// Cada `DayColumn` publica y despublica días: necesita la caché de consultas y la pila de deshacer.
const server = setupServer()
let client: QueryClient

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' })
})

beforeEach(() => {
  server.resetHandlers(...createHandlers(createSeed(new Date(2026, 10, 3))))
  client = createQueryClient()
})

afterAll(() => {
  server.close()
})

const render = (ui: ReactElement) =>
  renderizar(ui, { wrapper: ({ children }) => <Proveedores client={client}>{children}</Proveedores> })

const DIAS: IsoDate[] = ['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06', '2026-11-07']

const semilla = createSeed(new Date(2026, 10, 3))
const EMPLEADOS = new Map<number, Employee>(semilla.employees.map((empleado) => [empleado.employeesId, empleado]))

const pintar = semilla.jobs[6]
const lamparas = semilla.jobs[11]

function porDia(programaciones: Schedule[]): Record<IsoDate, Schedule[]> {
  return Object.fromEntries(DIAS.map((dia) => [dia, programaciones.filter((item) => item.date === dia)]))
}

/** Columna del día con nombre abreviado `nombre` ("Mon"). */
function columnaDelDia(nombre: string): HTMLElement {
  const encabezado = screen.getByText(nombre).parentElement as HTMLElement
  return encabezado.parentElement as HTMLElement
}

const tarjetasDelDia = (nombre: string) => within(columnaDelDia(nombre)).queryAllByRole('article')

const SIN_AUSENCIAS = absencesByDay([], DIAS)

/** Zona "Absences" de la columna del día `nombre`. */
const zonaDelDia = (nombre: string) => within(columnaDelDia(nombre)).getByText('Absences').parentElement as HTMLElement

describe('WeekBoard', () => {
  it('muestra los siete días y resalta solo el día de hoy', () => {
    render(
      <WeekBoard
        days={DIAS}
        today="2026-11-03"
        schedulesByDay={porDia([])}
        absencesByDay={SIN_AUSENCIAS}
        employeesById={EMPLEADOS}
      />,
    )

    for (const nombre of ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']) {
      expect(screen.getByText(nombre)).toBeInTheDocument()
    }
    const resaltados = document.querySelectorAll('[aria-current="date"]')
    expect(resaltados).toHaveLength(1)
    expect(resaltados[0]).toHaveTextContent('Tue')
  })

  it('pone cada tarjeta bajo su día y deja vacíos los días sin programaciones', () => {
    const programaciones: Schedule[] = [
      { jobSchedulesId: 1, job: pintar, date: '2026-11-02', startTime: '07:00', employeesIds: [3], scheduleComment: null },
      { jobSchedulesId: 2, job: lamparas, date: '2026-11-05', startTime: '09:30', employeesIds: [], scheduleComment: null },
    ]

    render(
      <WeekBoard
        days={DIAS}
        today="2026-11-03"
        schedulesByDay={porDia(programaciones)}
        absencesByDay={SIN_AUSENCIAS}
        employeesById={EMPLEADOS}
      />,
    )

    expect(tarjetasDelDia('Mon')).toHaveLength(1)
    expect(tarjetasDelDia('Mon')[0]).toHaveTextContent('J-1024')
    expect(tarjetasDelDia('Thu')).toHaveLength(1)
    expect(tarjetasDelDia('Thu')[0]).toHaveTextContent('J-1029')
    for (const nombre of ['Sun', 'Tue', 'Wed', 'Fri', 'Sat']) {
      expect(tarjetasDelDia(nombre)).toHaveLength(0)
    }
  })

  it('muestra las tarjetas de un día en el orden en que las recibe', () => {
    const programaciones: Schedule[] = [
      { jobSchedulesId: 1, job: pintar, date: '2026-11-02', startTime: '07:00', employeesIds: [], scheduleComment: null },
      { jobSchedulesId: 2, job: pintar, date: '2026-11-02', startTime: '08:00', employeesIds: [], scheduleComment: null },
      { jobSchedulesId: 3, job: lamparas, date: '2026-11-02', startTime: '09:00', employeesIds: [], scheduleComment: null },
    ]

    render(
      <WeekBoard
        days={DIAS}
        today="2026-11-03"
        schedulesByDay={porDia(programaciones)}
        absencesByDay={SIN_AUSENCIAS}
        employeesById={EMPLEADOS}
      />,
    )

    const horas = tarjetasDelDia('Mon').map((tarjeta) => tarjeta.textContent?.match(/\d{2}:\d{2}/)?.[0])
    expect(horas).toEqual(['07:00', '08:00', '09:00'])
  })
})

// Requisito "Zona de ausencias por día" de `specs/employee-absences/spec.md`.
describe('WeekBoard: zonas de ausencias', () => {
  const ANA_VACACIONES: Absence = {
    employeeAbsencesId: 1,
    employeesId: 3,
    date: '2026-11-02',
    absenceType: 'Vacation',
    absenceComment: 'Viaje familiar',
  }

  const renderConAusencias = (ausencias: Absence[]) =>
    render(
      <WeekBoard
        days={DIAS}
        today="2026-11-03"
        schedulesByDay={porDia([])}
        absencesByDay={absencesByDay(ausencias, DIAS)}
        employeesById={EMPLEADOS}
      />,
    )

  it('escenario "Ana de vacaciones el lunes": la zona del lunes la muestra con "Vacation" y las demás no', () => {
    renderConAusencias([ANA_VACACIONES])

    const lunes = zonaDelDia('Mon')
    expect(within(lunes).getByText('Ana López')).toBeInTheDocument()
    expect(within(lunes).getByText('Vacation')).toBeInTheDocument()
    expect(within(lunes).queryByText('No absences')).not.toBeInTheDocument()
    for (const nombre of ['Sun', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']) {
      expect(within(zonaDelDia(nombre)).queryByText('Ana López')).not.toBeInTheDocument()
      expect(within(zonaDelDia(nombre)).getByText('No absences')).toBeInTheDocument()
    }
  })

  it('el comentario de la ausencia se ve al pasar el puntero (title del chip)', () => {
    renderConAusencias([ANA_VACACIONES])

    expect(within(zonaDelDia('Mon')).getByText('Ana López').parentElement).toHaveAttribute('title', 'Viaje familiar')
  })

  it('una ausencia sin comentario no tiene title', () => {
    renderConAusencias([{ ...ANA_VACACIONES, absenceComment: null }])

    expect(within(zonaDelDia('Mon')).getByText('Ana López').parentElement).not.toHaveAttribute('title')
  })

  it('escenario "Cambio de semana": sin ausencias las siete zonas se muestran vacías', () => {
    renderConAusencias([])

    expect(screen.getAllByText('Absences')).toHaveLength(7)
    expect(screen.getAllByText('No absences')).toHaveLength(7)
  })

  it('varias ausencias del mismo día aparecen en la misma zona', () => {
    renderConAusencias([ANA_VACACIONES, { ...ANA_VACACIONES, employeeAbsencesId: 2, employeesId: 8, absenceType: 'Sick' }])

    const lunes = zonaDelDia('Mon')
    expect(within(lunes).getByText('Ana López')).toBeInTheDocument()
    expect(within(lunes).getByText('Carlos Ruiz')).toBeInTheDocument()
    expect(within(lunes).getByText('Sick')).toBeInTheDocument()
  })
})

// Tarea 5.5 de `copy-schedules-and-filters`: cada columna recibe el día publicado de su fecha.
describe('WeekBoard: días publicados', () => {
  const PUBLICADO_LUNES = { date: '2026-11-02', publishedAt: '2026-11-02T16:05:00Z', publishedBy: 'Demo User' }

  /** Checkbox "Published" del día con nombre abreviado `nombre`. */
  const publicado = (nombre: string) => within(columnaDelDia(nombre)).getByRole('checkbox', { name: 'Published' })

  it('muestra el checkbox "Published" en los siete días, también en los que no tienen programaciones', () => {
    render(
      <WeekBoard days={DIAS} today="2026-11-03" schedulesByDay={porDia([])} absencesByDay={SIN_AUSENCIAS} employeesById={EMPLEADOS} />,
    )

    expect(screen.getAllByRole('checkbox', { name: 'Published' })).toHaveLength(7)
  })

  it('sin publishedByDay ningún día está marcado', () => {
    render(
      <WeekBoard days={DIAS} today="2026-11-03" schedulesByDay={porDia([])} absencesByDay={SIN_AUSENCIAS} employeesById={EMPLEADOS} />,
    )

    for (const checkbox of screen.getAllByRole('checkbox', { name: 'Published' })) expect(checkbox).not.toBeChecked()
  })

  it('marca solo el día de publishedByDay: el lunes marcado y los demás desmarcados', () => {
    render(
      <WeekBoard
        days={DIAS}
        today="2026-11-03"
        schedulesByDay={porDia([])}
        absencesByDay={SIN_AUSENCIAS}
        publishedByDay={{ '2026-11-02': PUBLICADO_LUNES }}
        employeesById={EMPLEADOS}
      />,
    )

    expect(publicado('Mon')).toBeChecked()
    for (const nombre of ['Sun', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']) expect(publicado(nombre)).not.toBeChecked()
  })

  it('el lunes publicado no tiene aspecto de borrador y los demás días sí', () => {
    render(
      <WeekBoard
        days={DIAS}
        today="2026-11-03"
        schedulesByDay={porDia([])}
        absencesByDay={SIN_AUSENCIAS}
        publishedByDay={{ '2026-11-02': PUBLICADO_LUNES }}
        employeesById={EMPLEADOS}
      />,
    )

    const encabezadoDe = (nombre: string) => screen.getByText(nombre).parentElement as HTMLElement
    expect(encabezadoDe('Mon')).not.toHaveClass(/draft/)
    for (const nombre of ['Sun', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']) expect(encabezadoDe(nombre)).toHaveClass(/draft/)
  })

  it('la ayuda del lunes dice quién lo publicó', () => {
    render(
      <WeekBoard
        days={DIAS}
        today="2026-11-03"
        schedulesByDay={porDia([])}
        absencesByDay={SIN_AUSENCIAS}
        publishedByDay={{ '2026-11-02': PUBLICADO_LUNES }}
        employeesById={EMPLEADOS}
      />,
    )

    expect(publicado('Mon').closest('label')?.getAttribute('title')).toMatch(/^Published Nov 2, \d{2}:\d{2} by Demo User$/)
    expect(publicado('Tue').closest('label')).not.toHaveAttribute('title')
  })
})

// Cambio `full-names-and-copy-absences`: requisito "Fin de semana reducido". jsdom no calcula
// tamaños: se comprueba la variable `--columns`; los anchos reales, en `e2e/nombres-completos.spec.ts`.
describe('WeekBoard: fin de semana reducido', () => {
  const NORMAL = 'minmax(0, 1fr)'
  const [DOMINGO, , , MIERCOLES, , , SABADO] = DIAS

  const programacion = (date: IsoDate): Schedule => ({
    jobSchedulesId: 1,
    job: pintar,
    date,
    startTime: '07:00',
    employeesIds: [3],
    scheduleComment: null,
  })
  const ausencia = (date: IsoDate): Absence => ({
    employeeAbsencesId: 1,
    employeesId: 3,
    date,
    absenceType: 'Vacation',
    absenceComment: null,
  })

  const tablero = (programaciones: Schedule[], ausencias: Absence[] = [], fullNames = true) => (
    <WeekBoard
      days={DIAS}
      today="2026-11-03"
      schedulesByDay={porDia(programaciones)}
      absencesByDay={absencesByDay(ausencias, DIAS)}
      employeesById={EMPLEADOS}
      fullNames={fullNames}
    />
  )

  const rejilla = () => columnaDelDia('Sun').parentElement as HTMLElement
  const columnas = () => rejilla().style.getPropertyValue('--columns')
  /** Valor de `--columns` con los anchos de domingo y sábado dados y los demás días normales. */
  const esperadas = (domingo: string, sabado: string) => [domingo, NORMAL, NORMAL, NORMAL, NORMAL, NORMAL, sabado].join(' ')
  const diasReducidos = () =>
    ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].filter((nombre) => /collapsed/.test(columnaDelDia(nombre).className))

  it('escenario "Fin de semana vacío": sábado y domingo a 80px y los demás iguales entre sí', () => {
    render(tablero([]))

    expect(columnas()).toBe(esperadas('80px', '80px'))
    expect(diasReducidos()).toEqual(['Sun', 'Sat'])
  })

  it('escenario "Solo el sábado tiene trabajo": se reduce el domingo y no el sábado', () => {
    render(tablero([programacion(SABADO)]))

    expect(columnas()).toBe(esperadas('80px', NORMAL))
    expect(diasReducidos()).toEqual(['Sun'])
  })

  it('escenario "Domingo con una ausencia": el domingo tiene el ancho normal', () => {
    render(tablero([], [ausencia(DOMINGO)]))

    expect(columnas()).toBe(esperadas(NORMAL, '80px'))
    expect(diasReducidos()).toEqual(['Sat'])
  })

  it('escenario "Entre semana vacío": el miércoles no se reduce', () => {
    render(tablero([programacion(SABADO)], [ausencia(DOMINGO)]))

    expect(DIAS.indexOf(MIERCOLES)).toBe(3)
    expect(columnas()).toBe(esperadas(NORMAL, NORMAL))
    expect(diasReducidos()).toEqual([])
  })

  it('con "Full names" desactivado las siete columnas son iguales', () => {
    render(tablero([], [], false))

    expect(columnas()).toBe(Array(7).fill(NORMAL).join(' '))
    expect(diasReducidos()).toEqual([])
  })

  it('un día reducido sigue mostrando "Published" y la zona "Absences"', () => {
    render(tablero([]))

    expect(within(columnaDelDia('Sat')).getByRole('checkbox', { name: 'Published' })).toBeInTheDocument()
    expect(zonaDelDia('Sat')).toBeInTheDocument()
  })

  // Un `grid-template-columns` en línea anularía la media query que apila los días (decisión 3).
  it('define las columnas solo con la variable, sin `grid-template-columns` en línea', () => {
    render(tablero([]))

    expect(rejilla().style.gridTemplateColumns).toBe('')
  })
})

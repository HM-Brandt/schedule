// Tests de los selectores derivados (tarea 4.4 de `schedule-assign`).
//
// Cubren "Orden de las programaciones dentro del día" e "Indicador de trabajo en uso"
// de `specs/weekly-schedule-board/spec.md`, e "Indicador de carga al arrastrar" de
// `specs/employee-assignment/spec.md`.
import { describe, expect, it } from 'vitest'
import { empleado, trabajo } from '../test/fabricas'
import type { Absence, Job, Schedule } from '../api/types'
import { getWeekDays } from './dates'
import {
  absenceLookup,
  absencesByDay,
  absentEmployees,
  compareSchedules,
  employeeDayCounts,
  jobWeekCounts,
  schedulesByDay,
  unassignedOn,
} from './selectors'

const PINTAR_OFICINA: Job = trabajo(7, 'J-1024', 'Pintar oficina')
const JARDIN_PEREZ: Job = trabajo(14, 'J-1031', 'Jardín Pérez')
const MUDANZA_LOPEZ: Job = trabajo(23, 'J-1040', 'Mudanza López')

/** Semana del domingo 2026-11-01 al sábado 2026-11-07. */
const DIAS = getWeekDays('2026-11-01')
const LUNES = '2026-11-02'
const MARTES = '2026-11-03'
const MIERCOLES = '2026-11-04'

const ANA = 3
const LUIS = 5

function programacion(
  id: number,
  date: string,
  startTime: string,
  job: Job = PINTAR_OFICINA,
  employeesIds: number[] = [],
): Schedule {
  return { jobSchedulesId: id, job, date, startTime, employeesIds, scheduleComment: null }
}

const horas = (programaciones: Schedule[]) => programaciones.map((item) => item.startTime)
const ids = (programaciones: Schedule[]) => programaciones.map((item) => item.jobSchedulesId)

describe('schedulesByDay', () => {
  it('ordena el lunes con 09:00, 07:00 y 08:00 como 07:00, 08:00, 09:00', () => {
    const programaciones = [
      programacion(1, LUNES, '09:00'),
      programacion(2, LUNES, '07:00'),
      programacion(3, LUNES, '08:00'),
    ]

    const porDia = schedulesByDay(programaciones, DIAS)

    expect(horas(porDia[LUNES])).toEqual(['07:00', '08:00', '09:00'])
  })

  it('a igual hora ordena por id ascendente y deja los ids temporales negativos al final', () => {
    const programaciones = [
      programacion(-2, LUNES, '07:00'),
      programacion(5, LUNES, '07:00'),
      programacion(-1, LUNES, '07:00'),
      programacion(2, LUNES, '07:00'),
    ]

    const porDia = schedulesByDay(programaciones, DIAS)

    expect(ids(porDia[LUNES])).toEqual([2, 5, -1, -2])
  })

  it('una programación temporal con hora anterior va antes que una real más tarde', () => {
    const programaciones = [programacion(1, LUNES, '08:00'), programacion(-1, LUNES, '07:00')]

    expect(ids(schedulesByDay(programaciones, DIAS)[LUNES])).toEqual([-1, 1])
  })

  it('incluye los 7 días aunque estén vacíos', () => {
    const porDia = schedulesByDay([programacion(1, LUNES, '07:00')], DIAS)

    expect(Object.keys(porDia)).toEqual(DIAS)
    expect(porDia['2026-11-01']).toEqual([])
    expect(porDia[MARTES]).toEqual([])
    expect(porDia['2026-11-07']).toEqual([])
    expect(ids(porDia[LUNES])).toEqual([1])
  })

  it('reparte cada programación en su día e ignora las de fuera de la semana', () => {
    const programaciones = [
      programacion(1, LUNES, '07:00'),
      programacion(2, MIERCOLES, '07:00'),
      programacion(3, '2026-11-09', '07:00'),
    ]

    const porDia = schedulesByDay(programaciones, DIAS)

    expect(ids(porDia[LUNES])).toEqual([1])
    expect(ids(porDia[MIERCOLES])).toEqual([2])
    expect(Object.values(porDia).flat()).toHaveLength(2)
  })

  it('no modifica la lista recibida', () => {
    const programaciones = [programacion(1, LUNES, '09:00'), programacion(2, LUNES, '07:00')]

    schedulesByDay(programaciones, DIAS)

    expect(ids(programaciones)).toEqual([1, 2])
  })
})

describe('compareSchedules', () => {
  it('con el mismo trabajo ordena por hora de inicio', () => {
    expect(compareSchedules(programacion(9, LUNES, '07:00'), programacion(1, LUNES, '08:00'))).toBeLessThan(0)
    expect(compareSchedules(programacion(1, LUNES, '08:00'), programacion(9, LUNES, '07:00'))).toBeGreaterThan(0)
  })

  it('con el mismo trabajo y hora, la real va antes que la temporal', () => {
    expect(compareSchedules(programacion(-1, LUNES, '07:00'), programacion(100, LUNES, '07:00'))).toBeGreaterThan(0)
  })

  it('escenario "Orden por número de trabajo": J-1040 antes que J-1031 y J-1024, aunque tenga hora posterior', () => {
    const programaciones = [
      programacion(1, LUNES, '07:00', PINTAR_OFICINA),
      programacion(2, LUNES, '06:00', JARDIN_PEREZ),
      programacion(3, LUNES, '15:00', MUDANZA_LOPEZ),
    ]

    const orden = schedulesByDay(programaciones, DIAS)[LUNES].map((item) => item.job.number)

    expect(orden).toEqual(['J-1040', 'J-1031', 'J-1024'])
  })

  it('compara la parte numérica del número: J-1000 va antes que J-999', () => {
    const grande = programacion(1, LUNES, '07:00', trabajo(1, 'J-1000', 'Grande'))
    const pequeno = programacion(2, LUNES, '07:00', trabajo(2, 'J-999', 'Pequeño'))

    expect(compareSchedules(grande, pequeno)).toBeLessThan(0)
  })

  it('escenario "Orden por hora" del mismo trabajo: 07:00 antes que 09:00 y 13:00', () => {
    const programaciones = [
      programacion(1, LUNES, '13:00'),
      programacion(2, LUNES, '07:00'),
      programacion(3, LUNES, '09:00'),
    ]

    expect(horas(schedulesByDay(programaciones, DIAS)[LUNES])).toEqual(['07:00', '09:00', '13:00'])
  })

  it('escenario "Una programación nueva ocupa su lugar": la temporal de J-1031 se coloca por número y hora', () => {
    const programaciones = [
      programacion(1, LUNES, '07:00', PINTAR_OFICINA),
      programacion(2, LUNES, '07:00', MUDANZA_LOPEZ),
      programacion(-1, LUNES, '08:00', JARDIN_PEREZ),
      programacion(3, LUNES, '07:00', JARDIN_PEREZ),
    ]

    expect(ids(schedulesByDay(programaciones, DIAS)[LUNES])).toEqual([2, 3, -1, 1])
  })
})

describe('jobWeekCounts', () => {
  it('un trabajo programado el lunes y el miércoles cuenta 2', () => {
    const programaciones = [
      programacion(1, LUNES, '07:00', PINTAR_OFICINA),
      programacion(2, MIERCOLES, '07:00', PINTAR_OFICINA),
      programacion(3, MARTES, '07:00', JARDIN_PEREZ),
    ]

    const contadores = jobWeekCounts(programaciones)

    expect(contadores.get(PINTAR_OFICINA.jobsId)).toBe(2)
    expect(contadores.get(JARDIN_PEREZ.jobsId)).toBe(1)
  })

  it('un trabajo sin programar no aparece', () => {
    const contadores = jobWeekCounts([programacion(1, LUNES, '07:00', PINTAR_OFICINA)])

    expect(contadores.has(MUDANZA_LOPEZ.jobsId)).toBe(false)
  })

  it('sin programaciones devuelve un mapa vacío', () => {
    expect(jobWeekCounts([]).size).toBe(0)
  })
})

describe('absenceLookup', () => {
  const ausencia = (id: number, employeesId: number, date: string): Absence => ({
    employeeAbsencesId: id,
    employeesId,
    date,
    absenceType: 'Vacation',
    absenceComment: null,
  })

  it('devuelve la ausencia del empleado en su fecha', () => {
    const vacaciones = ausencia(1, ANA, LUNES)

    const busqueda = absenceLookup([vacaciones])

    expect(busqueda.get(ANA)?.get(LUNES)).toBe(vacaciones)
  })

  it('devuelve undefined en otra fecha y para otro empleado', () => {
    const busqueda = absenceLookup([ausencia(1, ANA, LUNES)])

    expect(busqueda.get(ANA)?.get(MARTES)).toBeUndefined()
    expect(busqueda.get(LUIS)?.get(LUNES)).toBeUndefined()
  })

  it('agrupa varias fechas de un mismo empleado', () => {
    const busqueda = absenceLookup([ausencia(1, ANA, LUNES), ausencia(2, ANA, MIERCOLES), ausencia(3, LUIS, LUNES)])

    expect(busqueda.get(ANA)?.get(LUNES)?.employeeAbsencesId).toBe(1)
    expect(busqueda.get(ANA)?.get(MIERCOLES)?.employeeAbsencesId).toBe(2)
    expect(busqueda.get(LUIS)?.get(LUNES)?.employeeAbsencesId).toBe(3)
  })

  it('sin ausencias devuelve un mapa vacío', () => {
    expect(absenceLookup([]).size).toBe(0)
  })
})

describe('absentEmployees', () => {
  const ausencia = (id: number, employeesId: number, date: string): Absence => ({
    employeeAbsencesId: id,
    employeesId,
    date,
    absenceType: 'Sick',
    absenceComment: null,
  })

  it('devuelve solo los ausentes de la lista en esa fecha, en el orden de la lista', () => {
    const busqueda = absenceLookup([ausencia(1, LUIS, LUNES), ausencia(2, ANA, LUNES)])

    expect(absentEmployees([ANA, 8, LUIS], LUNES, busqueda)).toEqual([ANA, LUIS])
  })

  it('un empleado ausente otro día no cuenta', () => {
    const busqueda = absenceLookup([ausencia(1, ANA, MIERCOLES)])

    expect(absentEmployees([ANA, LUIS], LUNES, busqueda)).toEqual([])
  })

  it('sin ausencias o sin empleados devuelve una lista vacía', () => {
    expect(absentEmployees([ANA], LUNES, absenceLookup([]))).toEqual([])
    expect(absentEmployees([], LUNES, absenceLookup([ausencia(1, ANA, LUNES)]))).toEqual([])
  })
})

describe('absencesByDay', () => {
  const ausencia = (id: number, employeesId: number, date: string): Absence => ({
    employeeAbsencesId: id,
    employeesId,
    date,
    absenceType: 'Off',
    absenceComment: null,
  })

  it('incluye los 7 días aunque estén vacíos', () => {
    const porDia = absencesByDay([ausencia(1, ANA, LUNES)], DIAS)

    expect(Object.keys(porDia)).toEqual(DIAS)
    expect(porDia[MARTES]).toEqual([])
    expect(porDia[LUNES].map((item) => item.employeeAbsencesId)).toEqual([1])
  })

  it('reparte cada ausencia en su día y agrupa varias del mismo día', () => {
    const porDia = absencesByDay([ausencia(1, ANA, LUNES), ausencia(2, LUIS, LUNES), ausencia(3, ANA, MIERCOLES)], DIAS)

    expect(porDia[LUNES].map((item) => item.employeesId)).toEqual([ANA, LUIS])
    expect(porDia[MIERCOLES].map((item) => item.employeesId)).toEqual([ANA])
  })

  it('ignora las ausencias de fuera de la semana', () => {
    const porDia = absencesByDay([ausencia(1, ANA, '2026-11-09')], DIAS)

    expect(Object.values(porDia).flat()).toEqual([])
  })

  it('sin ausencias devuelve los 7 días vacíos', () => {
    expect(Object.values(absencesByDay([], DIAS))).toEqual(Array(7).fill([]))
  })
})

describe('employeeDayCounts', () => {
  it('Ana con dos programaciones el lunes cuenta 2 el lunes y no tiene entrada el martes', () => {
    const programaciones = [
      programacion(1, LUNES, '07:00', PINTAR_OFICINA, [ANA, LUIS]),
      programacion(2, LUNES, '08:00', JARDIN_PEREZ, [ANA]),
    ]

    const contadores = employeeDayCounts(programaciones)

    expect(contadores.get(ANA)?.get(LUNES)).toBe(2)
    expect(contadores.get(ANA)?.has(MARTES)).toBe(false)
    expect(contadores.get(LUIS)?.get(LUNES)).toBe(1)
  })

  it('cuenta por separado cada día del empleado', () => {
    const programaciones = [
      programacion(1, LUNES, '07:00', PINTAR_OFICINA, [ANA]),
      programacion(2, MIERCOLES, '07:00', PINTAR_OFICINA, [ANA]),
    ]

    const contadores = employeeDayCounts(programaciones)

    expect(contadores.get(ANA)?.get(LUNES)).toBe(1)
    expect(contadores.get(ANA)?.get(MIERCOLES)).toBe(1)
  })

  it('un empleado sin programaciones no aparece', () => {
    const contadores = employeeDayCounts([programacion(1, LUNES, '07:00', PINTAR_OFICINA, [LUIS])])

    expect(contadores.has(ANA)).toBe(false)
  })
})

describe('unassignedOn', () => {
  const EMPLEADA_ANA = empleado(ANA, 'Ana', 'López', 'Labor')
  const EMPLEADO_BRUNO = empleado(8, 'Bruno', 'Gil', 'Labor')
  const EMPLEADO_LUIS = empleado(LUIS, 'Luis', 'Martínez', 'Labor')
  const EMPLEADA_CARLA = empleado(9, 'Carla', 'Ruiz', 'Labor')

  const ausencia = (employeesId: number, date: string): Absence => ({
    employeeAbsencesId: employeesId,
    employeesId,
    date,
    absenceType: 'Vacation',
    absenceComment: null,
  })

  const nombres = (lista: { firstName: string }[]) => lista.map((item) => item.firstName)

  it('separa a los empleados por asignar de los ausentes', () => {
    const contadores = employeeDayCounts([])
    const busqueda = absenceLookup([ausencia(LUIS, MARTES)])

    const { unassigned, absent } = unassignedOn([EMPLEADA_ANA, EMPLEADO_LUIS, EMPLEADO_BRUNO], MARTES, contadores, busqueda)

    expect(nombres(unassigned)).toEqual(['Ana', 'Bruno'])
    expect(nombres(absent)).toEqual(['Luis'])
  })

  it('excluye a los que tienen al menos una programación ese día', () => {
    const contadores = employeeDayCounts([
      programacion(1, MARTES, '07:00', PINTAR_OFICINA, [9]),
      programacion(2, MARTES, '08:00', JARDIN_PEREZ, [9]),
    ])

    const { unassigned, absent } = unassignedOn([EMPLEADA_ANA, EMPLEADA_CARLA], MARTES, contadores, absenceLookup([]))

    expect(nombres(unassigned)).toEqual(['Ana'])
    expect(absent).toEqual([])
  })

  it('excluye también a los que tienen programación ese día aunque estén ausentes', () => {
    const contadores = employeeDayCounts([programacion(1, MARTES, '07:00', PINTAR_OFICINA, [LUIS])])
    const busqueda = absenceLookup([ausencia(LUIS, MARTES)])

    const { unassigned, absent } = unassignedOn([EMPLEADO_LUIS, EMPLEADA_ANA], MARTES, contadores, busqueda)

    expect(nombres(unassigned)).toEqual(['Ana'])
    expect(absent).toEqual([])
  })

  it('una programación de otro día no excluye al empleado', () => {
    const contadores = employeeDayCounts([programacion(1, LUNES, '07:00', PINTAR_OFICINA, [ANA])])

    const { unassigned } = unassignedOn([EMPLEADA_ANA], MARTES, contadores, absenceLookup([]))

    expect(nombres(unassigned)).toEqual(['Ana'])
  })

  it('conserva el orden de entrada en ambos grupos', () => {
    const busqueda = absenceLookup([ausencia(LUIS, MARTES), ausencia(8, MARTES)])

    const { unassigned, absent } = unassignedOn(
      [EMPLEADO_LUIS, EMPLEADA_CARLA, EMPLEADO_BRUNO, EMPLEADA_ANA],
      MARTES,
      employeeDayCounts([]),
      busqueda,
    )

    expect(nombres(unassigned)).toEqual(['Carla', 'Ana'])
    expect(nombres(absent)).toEqual(['Luis', 'Bruno'])
  })

  it('sin empleados devuelve ambos grupos vacíos', () => {
    expect(unassignedOn([], MARTES, employeeDayCounts([]), absenceLookup([]))).toEqual({ unassigned: [], absent: [] })
  })
})

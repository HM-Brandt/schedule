import type { Absence, Employee, IsoDate, Schedule } from '../api/types'

export function compareSchedules(a: Schedule, b: Schedule): number {
  const byNumber = b.job.number.localeCompare(a.job.number, undefined, { numeric: true })
  if (byNumber !== 0) return byNumber
  if (a.startTime !== b.startTime) return a.startTime < b.startTime ? -1 : 1
  if ((a.jobSchedulesId < 0) !== (b.jobSchedulesId < 0)) return a.jobSchedulesId < 0 ? 1 : -1
  return Math.abs(a.jobSchedulesId) - Math.abs(b.jobSchedulesId)
}

export function schedulesByDay(schedules: Schedule[], days: IsoDate[]): Record<IsoDate, Schedule[]> {
  return Object.fromEntries(
    days.map((day) => [day, schedules.filter((schedule) => schedule.date === day).sort(compareSchedules)]),
  )
}

export function absencesByDay(absences: Absence[], days: IsoDate[]): Record<IsoDate, Absence[]> {
  return Object.fromEntries(days.map((day) => [day, absences.filter((absence) => absence.date === day)]))
}

export function jobWeekCounts(schedules: Schedule[]) {
  const counts = new Map<number, number>()
  for (const schedule of schedules) counts.set(schedule.job.jobsId, (counts.get(schedule.job.jobsId) ?? 0) + 1)
  return counts
}

export function employeeDayCounts(schedules: Schedule[]) {
  const counts = new Map<number, Map<IsoDate, number>>()
  for (const schedule of schedules) {
    for (const employeeId of schedule.employeesIds) {
      const days = counts.get(employeeId) ?? new Map<IsoDate, number>()
      days.set(schedule.date, (days.get(schedule.date) ?? 0) + 1)
      counts.set(employeeId, days)
    }
  }
  return counts
}

export function absenceLookup(absences: Absence[]) {
  const lookup = new Map<number, Map<IsoDate, Absence>>()
  for (const absence of absences) {
    const days = lookup.get(absence.employeesId) ?? new Map<IsoDate, Absence>()
    days.set(absence.date, absence)
    lookup.set(absence.employeesId, days)
  }
  return lookup
}

export function absentEmployees(
  employeesIds: number[],
  date: IsoDate,
  lookup: Map<number, Map<IsoDate, Absence>>,
): number[] {
  return employeesIds.filter((id) => lookup.get(id)?.has(date))
}

export function unassignedOn(
  employees: Employee[],
  day: IsoDate,
  counts: Map<number, Map<IsoDate, number>>,
  lookup: Map<number, Map<IsoDate, Absence>>,
) {
  const free = employees.filter((employee) => !counts.get(employee.employeesId)?.get(day))
  return {
    unassigned: free.filter((employee) => !lookup.get(employee.employeesId)?.has(day)),
    absent: free.filter((employee) => lookup.get(employee.employeesId)?.has(day)),
  }
}

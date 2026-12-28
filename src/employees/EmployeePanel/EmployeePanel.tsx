import { useMemo, useState } from 'react'
import type { Absence, Employee, IsoDate, Schedule } from '../../api/types'
import { formatDayName } from '../../lib/dates'
import { panelEmployees } from '../../lib/employees'
import { absenceLookup, employeeDayCounts, unassignedOn } from '../../lib/selectors'
import { DayFilter } from '../DayFilter'
import { EmployeeItem } from '../EmployeeItem'
import styles from './EmployeePanel.module.css'

export function EmployeePanel({
  employees,
  error,
  schedules,
  absences,
  days,
  today,
  hours,
  selectedEmployeeId,
  onSelectEmployee,
}: {
  employees: Employee[]
  error: Error | null
  schedules: Schedule[]
  absences: Absence[]
  days: IsoDate[]
  today: IsoDate
  hours: Map<number, number> | undefined
  selectedEmployeeId?: number | null
  onSelectEmployee?: (employeeId: number) => void
}) {
  const counts = useMemo(() => employeeDayCounts(schedules), [schedules])
  const lookup = useMemo(() => absenceLookup(absences), [absences])
  const panel = useMemo(() => panelEmployees(employees), [employees])
  const byDay = useMemo(
    () => Object.fromEntries(days.map((day) => [day, unassignedOn(panel, day, counts, lookup)])),
    [days, panel, counts, lookup],
  )
  const [filter, setFilter] = useState<{ from: IsoDate; day: IsoDate | null }>({ from: days[0], day: null })
  if (filter.from !== days[0]) setFilter({ from: days[0], day: null })
  const filtered = filter.day ? byDay[filter.day] : undefined

  return (
    <section className={styles.panel}>
      <h2 className={styles.title}>Employees</h2>
      <DayFilter
        days={days}
        today={today}
        counts={Object.fromEntries(days.map((day) => [day, byDay[day].unassigned.length]))}
        selected={filter.day}
        onSelect={(day) => setFilter({ from: days[0], day })}
      />
      {error && (
        <p role="alert" className={styles.error}>
          Couldn't load employees. {error.message}
        </p>
      )}
      {filter.day && filtered?.unassigned.length === 0 && (
        <p className={styles.empty}>Everyone is assigned on {formatDayName(filter.day)}</p>
      )}
      <ul className={styles.list}>
        {(filtered ? [...filtered.unassigned, ...filtered.absent] : panel)
          .map((employee) => (
            <EmployeeItem
              key={employee.employeesId}
              employee={employee}
              days={days}
              today={today}
              load={counts.get(employee.employeesId)}
              absences={lookup.get(employee.employeesId)}
              hours={hours ? (hours.get(employee.employeesId) ?? 0) : undefined}
              absenceType={filter.day ? lookup.get(employee.employeesId)?.get(filter.day)?.absenceType : undefined}
              selected={employee.employeesId === selectedEmployeeId}
              onSelect={() => onSelectEmployee?.(employee.employeesId)}
            />
          ))}
      </ul>
    </section>
  )
}

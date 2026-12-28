import { useDraggable } from '@dnd-kit/react'
import type { Absence, AbsenceType, Employee, IsoDate } from '../../api/types'
import { employeeHue } from '../../lib/colors'
import { formatHours, fullName, initials } from '../../lib/employees'
import { WeekLoad } from '../WeekLoad'
import styles from './EmployeeItem.module.css'

export function EmployeeItem({
  employee,
  days,
  today,
  load,
  absences,
  hours,
  absenceType,
  selected,
  onSelect,
}: {
  employee: Employee
  days: IsoDate[]
  today: IsoDate
  load: Map<IsoDate, number> | undefined
  absences?: Map<IsoDate, Absence>
  hours: number | undefined
  absenceType?: AbsenceType
  selected?: boolean
  onSelect?: () => void
}) {
  const { ref } = useDraggable({
    id: `employee-${employee.employeesId}`,
    type: 'employee',
    data: { kind: 'employee', employeeId: employee.employeesId },
  })

  return (
    <li
      ref={ref}
      role="listitem"
      className={styles.employee}
      data-absent={absenceType !== undefined || undefined}
      aria-current={selected || undefined}
      onClick={onSelect}
    >
      <span className={styles.initials} data-hue={employeeHue(employee.employeesId)}>
        {initials(employee)}
      </span>
      <span className={styles.name}>{fullName(employee)}</span>
      <span className={styles.title}>
        {employee.title}
        {hours !== undefined && ` · ${formatHours(hours)}`}
        {absenceType && ` · ${absenceType}`}
      </span>
      <WeekLoad days={days} today={today} load={load} absences={absences} fill className={styles.week} />
    </li>
  )
}

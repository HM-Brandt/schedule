import type { CSSProperties } from 'react'
import type { Absence, Employee, IsoDate, PublishedDay, Schedule } from '../../api/types'
import { isWeekend } from '../../lib/dates'
import { DayColumn } from '../DayColumn'
import styles from './WeekBoard.module.css'

export function WeekBoard({
  days,
  today,
  schedulesByDay,
  absencesByDay,
  publishedByDay,
  employeesById,
  onOpenSchedule,
  onAssignSchedule,
  fullNames,
  selectedEmployeeId,
  selectedJobId,
}: {
  days: IsoDate[]
  today: IsoDate
  schedulesByDay: Record<IsoDate, Schedule[]>
  absencesByDay: Record<IsoDate, Absence[]>
  publishedByDay?: Record<IsoDate, PublishedDay>
  employeesById: Map<number, Employee>
  onOpenSchedule?: (schedule: Schedule) => void
  onAssignSchedule?: (schedule: Schedule) => void
  fullNames?: boolean
  selectedEmployeeId?: number | null
  selectedJobId?: number | null
}) {
  const isCollapsed = (day: IsoDate) =>
    fullNames && isWeekend(day) && schedulesByDay[day].length === 0 && absencesByDay[day].length === 0
  const columns = days.map((day) => (isCollapsed(day) ? '80px' : 'minmax(0, 1fr)')).join(' ')

  return (
    <div className={styles.board} style={{ '--columns': columns } as CSSProperties}>
      {days.map((day) => (
        <DayColumn
          key={day}
          date={day}
          isToday={day === today}
          schedules={schedulesByDay[day]}
          absences={absencesByDay[day]}
          employeesById={employeesById}
          onOpenSchedule={onOpenSchedule}
          onAssignSchedule={onAssignSchedule}
          published={publishedByDay?.[day]}
          fullNames={fullNames}
          collapsed={isCollapsed(day)}
          selectedEmployeeId={selectedEmployeeId}
          selectedJobId={selectedJobId}
        />
      ))}
    </div>
  )
}

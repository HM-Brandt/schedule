import type { Absence, Employee, IsoDate, PublishedDay, Schedule } from '../../api/types'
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
}: {
  days: IsoDate[]
  today: IsoDate
  schedulesByDay: Record<IsoDate, Schedule[]>
  absencesByDay: Record<IsoDate, Absence[]>
  publishedByDay?: Record<IsoDate, PublishedDay>
  employeesById: Map<number, Employee>
  onOpenSchedule?: (schedule: Schedule) => void
  onAssignSchedule?: (schedule: Schedule) => void
}) {
  return (
    <div className={styles.board}>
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
        />
      ))}
    </div>
  )
}

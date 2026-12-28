import { useDroppable } from '@dnd-kit/react'
import { useState } from 'react'
import { AbsenceZone } from '../../absences/AbsenceZone'
import { usePublishDay, useUnpublishDay } from '../../api/mutations'
import { mutationErrorMessage } from '../../api/queryClient'
import type { Absence, Employee, IsoDate, PublishedDay, Schedule } from '../../api/types'
import { ACCEPTS } from '../../dnd/dropResolution'
import { useAcceptsDrag } from '../../dnd/useAcceptsDrag'
import { useDraggedEmployeeId } from '../../dnd/useDraggedEmployeeId'
import { isWeekend } from '../../lib/dates'
import { useUndo } from '../../undo/UndoProvider'
import { CopyDayDialog } from '../CopyDayDialog'
import { DayHeading } from '../DayHeading'
import { ScheduleCard } from '../ScheduleCard'
import styles from './DayColumn.module.css'

export function DayColumn({
  date,
  isToday,
  schedules,
  absences,
  employeesById,
  onOpenSchedule,
  onAssignSchedule,
  published,
  fullNames,
  collapsed,
  selectedEmployeeId,
  selectedJobId,
}: {
  date: IsoDate
  isToday: boolean
  schedules: Schedule[]
  absences: Absence[]
  employeesById: Map<number, Employee>
  onOpenSchedule?: (schedule: Schedule) => void
  onAssignSchedule?: (schedule: Schedule) => void
  published?: PublishedDay
  fullNames?: boolean
  collapsed?: boolean
  selectedEmployeeId?: number | null
  selectedJobId?: number | null
}) {
  const { ref, isDropTarget } = useDroppable({ id: `day-${date}`, type: 'day', accept: ACCEPTS.day, data: { kind: 'day', date } })
  const accepting = useAcceptsDrag('day')
  const employeeId = useDraggedEmployeeId()
  const load = employeeId === null ? 0 : schedules.filter((schedule) => schedule.employeesIds.includes(employeeId)).length
  const blockEmployeeDrop = absences.some((absence) => absence.employeesId === employeeId)
  const [copying, setCopying] = useState(false)
  const publishDay = usePublishDay()
  const unpublishDay = useUnpublishDay()
  const { showError } = useUndo()
  const togglePublished = () =>
    (published ? unpublishDay : publishDay).mutate(date, { onError: (error) => showError(mutationErrorMessage(error)) })

  return (
    <div
      ref={ref}
      className={[
        styles.day,
        isWeekend(date) && styles.weekend,
        collapsed && styles.collapsed,
        isToday && styles.today,
        accepting && styles.accepting,
        isDropTarget && styles.over,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <DayHeading
        date={date}
        isToday={isToday}
        onCopy={schedules.length > 0 ? () => setCopying(true) : undefined}
        published={published}
        onTogglePublished={togglePublished}
      />
      <AbsenceZone date={date} absences={absences} employeesById={employeesById} className={styles.absences} />
      {blockEmployeeDrop ? (
        <div className={styles.load}>Absent</div>
      ) : (
        load > 0 && <div className={styles.load}>{load === 1 ? '1 job' : `${load} jobs`}</div>
      )}
      <div className={styles.cards}>
        {schedules.map((schedule) => (
          <ScheduleCard
            key={schedule.jobSchedulesId}
            schedule={schedule}
            employeesById={employeesById}
            onOpen={onOpenSchedule}
            onAssign={onAssignSchedule}
            blockEmployeeDrop={blockEmployeeDrop}
            fullNames={fullNames}
            selectedEmployeeId={selectedEmployeeId}
            selectedJobId={selectedJobId}
          />
        ))}
      </div>
      {copying && <CopyDayDialog date={date} schedules={schedules} onClose={() => setCopying(false)} />}
    </div>
  )
}

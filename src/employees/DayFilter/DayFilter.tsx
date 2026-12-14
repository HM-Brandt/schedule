import type { IsoDate } from '../../api/types'
import { formatDayName } from '../../lib/dates'
import styles from './DayFilter.module.css'

export function DayFilter({
  days,
  today,
  counts,
  selected,
  onSelect,
}: {
  days: IsoDate[]
  today: IsoDate
  counts: Record<IsoDate, number>
  selected: IsoDate | null
  onSelect: (day: IsoDate | null) => void
}) {
  return (
    <div className={styles.filter}>
      {days.map((day) => (
        <button
          key={day}
          type="button"
          className={styles.day}
          aria-pressed={day === selected}
          aria-label={`${formatDayName(day)}: ${counts[day]} unassigned`}
          data-today={day === today || undefined}
          onClick={() => onSelect(day === selected ? null : day)}
        >
          <span>{formatDayName(day).charAt(0)}</span>
          <span>{counts[day]}</span>
        </button>
      ))}
    </div>
  )
}

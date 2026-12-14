import { Copy } from 'lucide-react'
import type { IsoDate } from '../../api/types'
import { dayOfMonth, formatDayName } from '../../lib/dates'
import styles from './DayHeading.module.css'

export function DayHeading({ date, isToday, onCopy }: { date: IsoDate; isToday: boolean; onCopy?: () => void }) {
  return (
    <div className={isToday ? `${styles.heading} ${styles.today}` : styles.heading} aria-current={isToday ? 'date' : undefined}>
      <span className={styles.name}>{formatDayName(date)}</span>
      <span className={styles.number}>{dayOfMonth(date)}</span>
      {onCopy && (
        <button type="button" className={styles.copy} aria-label="Copy day" title="Copy day" onClick={onCopy}>
          <Copy size={14} />
        </button>
      )}
    </div>
  )
}

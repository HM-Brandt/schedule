import { format } from 'date-fns'
import { Copy } from 'lucide-react'
import type { IsoDate, PublishedDay } from '../../api/types'
import { dayOfMonth, formatDayName } from '../../lib/dates'
import styles from './DayHeading.module.css'

export function DayHeading({
  date,
  isToday,
  onCopy,
  published,
  onTogglePublished,
}: {
  date: IsoDate
  isToday: boolean
  onCopy?: () => void
  published?: PublishedDay
  onTogglePublished?: () => void
}) {
  return (
    <div
      className={[styles.heading, isToday && styles.today, !published && styles.draft].filter(Boolean).join(' ')}
      aria-current={isToday ? 'date' : undefined}
    >
      <span className={styles.name}>{formatDayName(date)}</span>
      <span className={styles.number}>{dayOfMonth(date)}</span>
      {onCopy && (
        <button type="button" className={styles.copy} aria-label="Copy day" title="Copy day" onClick={onCopy}>
          <Copy size={14} />
        </button>
      )}
      <label
        className={styles.published}
        title={
          published &&
          `Published ${format(new Date(published.publishedAt), 'MMM d, HH:mm')} by ${published.publishedBy}`
        }
      >
        <input type="checkbox" checked={!!published} onChange={onTogglePublished} />
        Published
      </label>
    </div>
  )
}

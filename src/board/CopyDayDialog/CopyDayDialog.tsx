import { addDays, format } from 'date-fns'
import { useEffect, useState } from 'react'
import type { IsoDate, Schedule } from '../../api/types'
import { parseIsoDate, toIsoDate } from '../../lib/dates'
import { useScheduleActions } from '../../undo/useScheduleActions'
import styles from './CopyDayDialog.module.css'

export function CopyDayDialog({
  date,
  schedules,
  onClose,
}: {
  date: IsoDate
  schedules: Schedule[]
  onClose: () => void
}) {
  const actions = useScheduleActions(schedules)
  const [target, setTarget] = useState(() => toIsoDate(addDays(parseIsoDate(date), 1)))

  useEffect(() => {
    const cancelOnEscape = (event: KeyboardEvent) => event.key === 'Escape' && onClose()
    document.addEventListener('keydown', cancelOnEscape)
    return () => document.removeEventListener('keydown', cancelOnEscape)
  }, [onClose])

  return (
    <div className={styles.backdrop}>
      <div role="dialog" aria-modal="true" aria-label="Copy day" className={styles.dialog}>
        <h2 className={styles.title}>{`Copy ${format(parseIsoDate(date), 'EEE, MMM d')}`}</h2>
        <div className={styles.subtitle}>
          {schedules.length === 1 ? '1 job will be copied' : `${schedules.length} jobs will be copied`}
        </div>
        <label className={styles.field}>
          Copy to
          <input className={styles.input} type="date" value={target} onChange={(event) => setTarget(event.target.value)} />
        </label>
        <div className={styles.actions}>
          <button type="button" className={styles.button} onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className={`${styles.button} ${styles.primary}`}
            disabled={!target || actions.copying}
            onClick={() => actions.copy(schedules, target).then(onClose)}
          >
            Copy
          </button>
        </div>
      </div>
    </div>
  )
}

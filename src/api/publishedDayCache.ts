import type { QueryClient } from '@tanstack/react-query'
import type { IsoDate, PublishedDay } from './types'

const publishedDaysFilter = { queryKey: ['publishedDays'] }

export function putPublishedDay(client: QueryClient, day: PublishedDay) {
  for (const [key, data] of client.getQueriesData<PublishedDay[]>(publishedDaysFilter)) {
    if (!data) continue
    const [, from, to] = key as [string, IsoDate, IsoDate]
    const rest = data.filter((item) => item.date !== day.date)
    client.setQueryData(
      key,
      from <= day.date && day.date <= to ? [...rest, day].sort((a, b) => a.date.localeCompare(b.date)) : rest,
    )
  }
}

export function removeCachedPublishedDay(client: QueryClient, date: IsoDate) {
  client.setQueriesData<PublishedDay[]>(publishedDaysFilter, (data) => data?.filter((day) => day.date !== date))
}

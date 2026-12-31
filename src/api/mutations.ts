import { useMutation } from '@tanstack/react-query'
import type { MutationFunctionContext, QueryKey } from '@tanstack/react-query'
import { toSchedule, unknownJob } from '../lib/schedules'
import { useAuthStore } from '../stores/authStore'
import { putAbsence, removeCachedAbsence } from './absenceCache'
import { api } from './client'
import { putPublishedDay, removeCachedPublishedDay } from './publishedDayCache'
import {
  findCachedSchedule,
  nextTempId,
  putSchedule,
  removeCachedSchedule,
  snapshotSchedules,
} from './scheduleCache'
import type { CreateAbsenceBody, IsoDate, Job, Schedule, StartTime, UpdateScheduleBody } from './types'

type Snapshot = { snapshot: [QueryKey, unknown][] }

async function startOptimistic(context: MutationFunctionContext, keys: QueryKey[]): Promise<Snapshot> {
  await Promise.all(keys.map((queryKey) => context.client.cancelQueries({ queryKey })))
  return { snapshot: keys.flatMap((queryKey) => context.client.getQueriesData({ queryKey })) }
}

function rollbackAndRefetch(keys: QueryKey[]) {
  return {
    onError: (_error: unknown, _variables: unknown, result: Snapshot | undefined, context: MutationFunctionContext) => {
      result?.snapshot.forEach(([key, data]) => context.client.setQueryData(key, data))
    },
    onSettled: (
      _data: unknown,
      _error: unknown,
      _variables: unknown,
      _result: unknown,
      context: MutationFunctionContext,
    ) => Promise.all(keys.map((queryKey) => context.client.invalidateQueries({ queryKey }))),
  }
}

export function useCreateSchedule() {
  return useMutation({
    mutationFn: ({
      job,
      ...body
    }: {
      job: Job
      date: IsoDate
      startTime: StartTime
      employeesIds?: number[]
      scheduleComment?: string | null
    }) => api.createSchedule({ jobsId: job.jobsId, ...body }).then((response) => toSchedule(response, job)),
    onMutate: async (variables, context) => {
      const result = await startOptimistic(context, [['schedules']])
      const tempId = nextTempId()
      putSchedule(context.client, {
        ...variables,
        jobSchedulesId: tempId,
        employeesIds: variables.employeesIds ?? [],
        scheduleComment: variables.scheduleComment ?? null,
      })
      return { ...result, tempId }
    },
    onSuccess: (schedule, _variables, result, context) => putSchedule(context.client, schedule, result.tempId),
    ...rollbackAndRefetch([['schedules']]),
  })
}

export function useCopySchedules() {
  return useMutation({
    mutationFn: async ({ schedules, date }: { schedules: Schedule[]; date: IsoDate }) => {
      const absentIds = (await api.getAbsences({ from: date, to: date })).map((absence) => absence.employeesId)
      const copies = await api.copySchedules({ jobSchedulesIds: schedules.map((schedule) => schedule.jobSchedulesId), date })
      const cleaned = copies.map(async (copy) => {
        const employeesIds = copy.employeesIds.filter((id) => !absentIds.includes(id))
        let response = copy
        if (employeesIds.length !== copy.employeesIds.length) {
          response = await api.replaceScheduleEmployees(copy.jobSchedulesId, { employeesIds })
        }
        if (copy.scheduleComment) response = await api.updateSchedule(copy.jobSchedulesId, { scheduleComment: null })
        return response
      })
      try {
        return (await Promise.all(cleaned)).map((response) =>
          toSchedule(
            response,
            schedules.find((schedule) => schedule.job.jobsId === response.jobsId)?.job ?? unknownJob(response.jobsId),
          ),
        )
      } catch (error) {
        await Promise.allSettled(cleaned)
        await Promise.allSettled(copies.map((copy) => api.deleteSchedule(copy.jobSchedulesId)))
        throw error
      }
    },
    onSuccess: (copies, _variables, _result, context) => copies.forEach((copy) => putSchedule(context.client, copy)),
    onSettled: (_data, _error, _variables, _result, context) => context.client.invalidateQueries({ queryKey: ['schedules'] }),
  })
}

export function useUpdateSchedule() {
  return useMutation({
    mutationFn: ({ id, changes }: { id: number; changes: UpdateScheduleBody }) => api.updateSchedule(id, changes),
    onMutate: async ({ id, changes }, context) => {
      const result = await startOptimistic(context, [['schedules']])
      const schedule = findCachedSchedule(context.client, id)
      if (schedule) putSchedule(context.client, { ...schedule, ...changes })
      return result
    },
    ...rollbackAndRefetch([['schedules']]),
  })
}

export function useDeleteSchedule() {
  return useMutation({
    mutationFn: (id: number) => api.deleteSchedule(id),
    onMutate: async (id, context) => {
      const result = await startOptimistic(context, [['schedules']])
      removeCachedSchedule(context.client, id)
      return result
    },
    ...rollbackAndRefetch([['schedules']]),
  })
}

export function useReplaceEmployees() {
  return useMutation({
    mutationFn: ({ id, employeesIds }: { id: number; employeesIds: number[] }) =>
      api.replaceScheduleEmployees(id, { employeesIds }),
    onMutate: async ({ id, employeesIds }, context) => {
      const result = await startOptimistic(context, [['schedules']])
      const schedule = findCachedSchedule(context.client, id)
      if (schedule) putSchedule(context.client, { ...schedule, employeesIds })
      return result
    },
    ...rollbackAndRefetch([['schedules']]),
  })
}

export function useCreateAbsence() {
  return useMutation({
    mutationFn: (body: CreateAbsenceBody) => api.createAbsence(body),
    onMutate: async (body, context) => {
      const result = await startOptimistic(context, [['absences'], ['schedules']])
      const tempId = nextTempId()
      putAbsence(context.client, { ...body, employeeAbsencesId: tempId, absenceComment: body.absenceComment ?? null })
      for (const [, data] of snapshotSchedules(context.client)) {
        for (const schedule of data ?? []) {
          if (schedule.date === body.date && schedule.employeesIds.includes(body.employeesId)) {
            putSchedule(context.client, {
              ...schedule,
              employeesIds: schedule.employeesIds.filter((id) => id !== body.employeesId),
            })
          }
        }
      }
      return { ...result, tempId }
    },
    onSuccess: ({ absence, updatedSchedules }, _body, result, context) => {
      putAbsence(context.client, absence, result.tempId)
      for (const r of updatedSchedules) {
        putSchedule(
          context.client,
          toSchedule(r, findCachedSchedule(context.client, r.jobSchedulesId)?.job ?? unknownJob(r.jobsId)),
        )
      }
    },
    ...rollbackAndRefetch([['absences'], ['schedules']]),
  })
}

export function useDeleteAbsence() {
  return useMutation({
    mutationFn: (id: number) => api.deleteAbsence(id),
    onMutate: async (id, context) => {
      const result = await startOptimistic(context, [['absences']])
      removeCachedAbsence(context.client, id)
      return result
    },
    ...rollbackAndRefetch([['absences']]),
  })
}

export function usePublishDay() {
  return useMutation({
    mutationFn: (date: IsoDate) => api.publishDay(date),
    onMutate: async (date, context) => {
      const result = await startOptimistic(context, [['publishedDays']])
      putPublishedDay(context.client, {
        date,
        publishedAt: new Date().toISOString(),
        publishedBy: useAuthStore.getState().user?.fullName ?? '',
      })
      return result
    },
    onSuccess: (day, _date, _result, context) => putPublishedDay(context.client, day),
    ...rollbackAndRefetch([['publishedDays']]),
  })
}

export function useUnpublishDay() {
  return useMutation({
    mutationFn: (date: IsoDate) => api.unpublishDay(date),
    onMutate: async (date, context) => {
      const result = await startOptimistic(context, [['publishedDays']])
      removeCachedPublishedDay(context.client, date)
      return result
    },
    ...rollbackAndRefetch([['publishedDays']]),
  })
}

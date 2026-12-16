
export type IsoDate = string

export type StartTime = string

/** Estado del empleado. Contrato: "Listar empleados". */
export type EmployeeStatus = 'Active' | 'Terminated'

export interface Employee {
  employeesId: number
  legalName: string
  employeeNumber: string
  firstName: string
  lastName: string
  status: EmployeeStatus
  title: string
  user: string
}

export interface Job {
  jobsId: number
  number: string
  type: string
  name: string
  address: string
  contractor: string
  contact: string
  status: string
  user: string
}

export interface Schedule {
  jobSchedulesId: number
  job: Job
  date: IsoDate
  startTime: StartTime
  employeesIds: number[]
  scheduleComment: string | null
}

export type ScheduleResponse = Omit<Schedule, 'job'> & { jobsId: number }

export interface CreateScheduleBody {
  jobsId: number
  date: IsoDate
  startTime: StartTime
  employeesIds?: number[]
  scheduleComment?: string | null
}

export interface CopySchedulesBody {
  jobSchedulesIds: number[]
  date: IsoDate
}

export type UpdateScheduleBody ={ date?: IsoDate; startTime?: StartTime; scheduleComment?: string | null }

export interface ReplaceEmployeesBody {
  employeesIds: number[]
}

export type AbsenceType = 'Off' | 'Vacation' | 'Sick' | 'Other'

export interface Absence {
  employeeAbsencesId: number
  employeesId: number
  date: IsoDate
  absenceType: AbsenceType
  absenceComment: string | null
}

export type AbsenceResponse = Omit<Absence, 'employeeAbsencesId'> & { id: number }

export interface CreateAbsenceBody {
  employeesId: number
  date: IsoDate
  absenceType: AbsenceType
  absenceComment?: string | null
}

export interface CreateAbsenceResponse {
  absence: Absence
  updatedSchedules: ScheduleResponse[]
}

export interface ApiErrorBody {
  error: string
}

/** Parámetros de `GET /api/employees`. Sin `status` se devuelven todos. Contrato: "Listar empleados". */
export interface EmployeesQuery {
  /** Filtra por estado del empleado. */
  status?: EmployeeStatus
}

/** Parámetros de `GET /api/schedules`. Contrato: "Listar programaciones de un rango de fechas". */
export interface SchedulesQuery {
  /** Primer día del rango, incluido. */
  from: IsoDate
  /** Último día del rango, incluido. */
  to: IsoDate
}

export type AbsencesQuery = SchedulesQuery

export interface PublishedDay {
  date: IsoDate
  publishedAt: string
  publishedBy: string
}

export type PublishedDaysQuery = SchedulesQuery

export interface EmployeeHours {
  employeesId: number
  name: string
  totalHrs: number
}

export interface HoursSummaryQuery {
  startDate: IsoDate
  endDate: IsoDate
}

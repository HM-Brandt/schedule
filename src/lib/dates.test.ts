// Tests de las utilidades de fecha y hora (tareas 2.2 y 5.1 de `schedule-assign`).
//
// Los resultados no deben depender de la zona horaria del proceso. Además de la zona
// por defecto, este archivo se ejecuta con `npm run test:tz`, que lo lanza con
// `TZ=Pacific/Honolulu` (UTC−10) y con `TZ=Pacific/Kiritimati` (UTC+14). La zona
// efectiva aparece en el nombre del primer `describe` para verla en la salida.
import { describe, expect, it } from 'vitest'
import {
  isWeekend,
  dayOfMonth,
  formatDayName,
  formatWeekRange,
  getWeekDays,
  getWeekRange,
  normalizeTime,
  parseIsoDate,
  shiftWeek,
  toIsoDate,
} from './dates'

const ZONA = Intl.DateTimeFormat().resolvedOptions().timeZone

/** Semana del martes 2026-11-03: de domingo 1 a sábado 7 de noviembre. */
const SEMANA_NOVIEMBRE = { from: '2026-11-01', to: '2026-11-07' }

describe(`utilidades de fecha (zona horaria del proceso: ${ZONA})`, () => {
  describe('getWeekRange', () => {
    it('da del domingo 1 al sábado 7 para el martes 2026-11-03 como IsoDate', () => {
      expect(getWeekRange('2026-11-03')).toEqual(SEMANA_NOVIEMBRE)
    })

    it('da del domingo 1 al sábado 7 para el martes 2026-11-03 como Date local', () => {
      expect(getWeekRange(new Date(2026, 10, 3))).toEqual(SEMANA_NOVIEMBRE)
    })

    it.each([
      ['el domingo 1 como IsoDate', '2026-11-01'],
      ['el sábado 7 como IsoDate', '2026-11-07'],
    ])('da el mismo rango para %s', (_descripcion, fecha) => {
      expect(getWeekRange(fecha)).toEqual(SEMANA_NOVIEMBRE)
    })

    it.each([
      ['el domingo 1 a las 00:00', new Date(2026, 10, 1, 0, 0, 0, 0)],
      ['el sábado 7 a las 23:59:59.999', new Date(2026, 10, 7, 23, 59, 59, 999)],
      ['el martes 3 a las 23:30', new Date(2026, 10, 3, 23, 30)],
    ])('da el mismo rango para %s hora local', (_descripcion, fecha) => {
      expect(getWeekRange(fecha)).toEqual(SEMANA_NOVIEMBRE)
    })

    it('cruza de año: el 2026-12-31 da del 2026-12-27 al 2027-01-02', () => {
      const esperado = { from: '2026-12-27', to: '2027-01-02' }

      expect(getWeekRange('2026-12-31')).toEqual(esperado)
      expect(getWeekRange(new Date(2026, 11, 31))).toEqual(esperado)
    })

    it('la semana siguiente empieza el domingo 8', () => {
      expect(getWeekRange('2026-11-08')).toEqual({ from: '2026-11-08', to: '2026-11-14' })
    })
  })

  describe('isWeekend', () => {
    it.each([
      ['el sábado 2026-11-07', '2026-11-07', true],
      ['el domingo 2026-11-01', '2026-11-01', true],
      ['el miércoles 2026-11-04', '2026-11-04', false],
      ['el lunes 2026-11-02', '2026-11-02', false],
      ['el viernes 2026-11-06', '2026-11-06', false],
    ])('para %s', (_descripcion, fecha, esperado) => {
      expect(isWeekend(fecha)).toBe(esperado)
    })
  })

  describe('getWeekDays', () => {
    it('da los 7 días del domingo 2026-11-01 al sábado 2026-11-07', () => {
      expect(getWeekDays('2026-11-01')).toEqual([
        '2026-11-01',
        '2026-11-02',
        '2026-11-03',
        '2026-11-04',
        '2026-11-05',
        '2026-11-06',
        '2026-11-07',
      ])
    })

    it('cruza de mes: del 2026-11-29 al 2026-12-05', () => {
      expect(getWeekDays('2026-11-29')).toEqual([
        '2026-11-29',
        '2026-11-30',
        '2026-12-01',
        '2026-12-02',
        '2026-12-03',
        '2026-12-04',
        '2026-12-05',
      ])
    })

    it('cruza de año: del 2026-12-27 al 2027-01-02', () => {
      const dias = getWeekDays('2026-12-27')

      expect(dias).toHaveLength(7)
      expect(dias[0]).toBe('2026-12-27')
      expect(dias[6]).toBe('2027-01-02')
    })

    it('el último día coincide con el `to` de getWeekRange', () => {
      const { from, to } = getWeekRange('2026-11-03')

      expect(getWeekDays(from).at(-1)).toBe(to)
    })

    it('lanza un error si la fecha no es válida', () => {
      expect(() => getWeekDays('2026-02-30')).toThrow()
    })
  })

  describe('toIsoDate', () => {
    it('da la fecha local, no la de UTC', () => {
      expect(toIsoDate(new Date(2026, 10, 1, 0, 0))).toBe('2026-11-01')
      expect(toIsoDate(new Date(2026, 10, 7, 23, 59, 59, 999))).toBe('2026-11-07')
    })

    it('rellena con ceros el mes y el día', () => {
      expect(toIsoDate(new Date(2027, 0, 2))).toBe('2027-01-02')
    })
  })

  describe('parseIsoDate', () => {
    it('devuelve la medianoche local del día indicado', () => {
      const fecha = parseIsoDate('2026-11-03')

      expect(fecha.getFullYear()).toBe(2026)
      expect(fecha.getMonth()).toBe(10)
      expect(fecha.getDate()).toBe(3)
      expect(fecha.getDay()).toBe(2) // martes
      expect(fecha.getHours()).toBe(0)
      expect(fecha.getMinutes()).toBe(0)
      expect(fecha.getSeconds()).toBe(0)
      expect(fecha.getMilliseconds()).toBe(0)
    })

    it.each(['2026-11-01', '2026-11-03', '2026-11-07', '2026-12-31', '2027-01-02', '2028-02-29'])(
      'ida y vuelta con toIsoDate: %s',
      (iso) => {
        expect(toIsoDate(parseIsoDate(iso))).toBe(iso)
      },
    )

    it('ida y vuelta desde un Date local a medianoche', () => {
      const fecha = new Date(2026, 10, 3)

      expect(parseIsoDate(toIsoDate(fecha)).getTime()).toBe(fecha.getTime())
    })

    it.each([
      ['una fecha que no existe', '2026-02-30'],
      ['mes y día sin cero a la izquierda', '2026-1-3'],
      ['un texto vacío', ''],
      ['el formato DD/MM/AAAA', '03/11/2026'],
    ])('rechaza %s ("%s")', (_descripcion, valor) => {
      expect(() => parseIsoDate(valor)).toThrow(Error)
    })
  })

  describe('normalizeTime', () => {
    it('quita los segundos de "08:00:00"', () => {
      expect(normalizeTime('08:00:00')).toBe('08:00')
    })

    it.each(['23:59', '00:00', '07:30'])('deja "%s" igual', (hora) => {
      expect(normalizeTime(hora)).toBe(hora)
    })

    it.each([
      ['una hora 24', '24:00'],
      ['la hora sin cero a la izquierda', '8:00'],
      ['minutos fuera de rango', '08:60'],
      ['segundos fuera de rango', '08:00:60'],
    ])('rechaza %s ("%s")', (_descripcion, valor) => {
      expect(() => normalizeTime(valor)).toThrow(Error)
    })
  })

  describe('formatWeekRange', () => {
    it('mismo mes: "Nov 1 - 7, 2026"', () => {
      expect(formatWeekRange('2026-11-01', '2026-11-07')).toBe('Nov 1 - 7, 2026')
    })

    it('mismo mes con días de dos cifras y sin ceros a la izquierda: "Nov 8 - 14, 2026"', () => {
      expect(formatWeekRange('2026-11-08', '2026-11-14')).toBe('Nov 8 - 14, 2026')
    })

    it('meses distintos del mismo año: "Nov 29 - Dec 5, 2026"', () => {
      expect(formatWeekRange('2026-11-29', '2026-12-05')).toBe('Nov 29 - Dec 5, 2026')
    })

    it('años distintos: "Dec 27, 2026 - Jan 2, 2027"', () => {
      expect(formatWeekRange('2026-12-27', '2027-01-02')).toBe('Dec 27, 2026 - Jan 2, 2027')
    })

    it('encadenado con getWeekRange del martes 2026-11-03', () => {
      const { from, to } = getWeekRange('2026-11-03')

      expect(formatWeekRange(from, to)).toBe('Nov 1 - 7, 2026')
    })

    it('usa las abreviaturas en inglés de los doce meses', () => {
      const meses = Array.from({ length: 12 }, (_, indice) => {
        const mes = String(indice + 1).padStart(2, '0')
        return formatWeekRange(`2026-${mes}-01`, `2026-${mes}-07`).split(' ')[0]
      })

      expect(meses).toEqual(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'])
    })
  })

  describe('shiftWeek', () => {
    it('−1 desde el domingo 2026-11-01 da el domingo 2026-10-25 (cambio de mes)', () => {
      expect(shiftWeek('2026-11-01', -1)).toBe('2026-10-25')
    })

    it('+1 desde el domingo 2026-11-01 da el domingo 2026-11-08', () => {
      expect(shiftWeek('2026-11-01', 1)).toBe('2026-11-08')
    })

    it('0 desde el domingo 2026-11-01 da el mismo domingo', () => {
      expect(shiftWeek('2026-11-01', 0)).toBe('2026-11-01')
    })

    it('+1 cruza de mes: del 2026-11-22 al 2026-11-29 y de ahí al 2026-12-06', () => {
      expect(shiftWeek('2026-11-22', 1)).toBe('2026-11-29')
      expect(shiftWeek('2026-11-29', 1)).toBe('2026-12-06')
    })

    it('+1 cruza de año: del 2026-12-27 al 2027-01-03', () => {
      expect(shiftWeek('2026-12-27', 1)).toBe('2027-01-03')
    })

    it('−1 cruza de año hacia atrás: del 2027-01-03 al 2026-12-27', () => {
      expect(shiftWeek('2027-01-03', -1)).toBe('2026-12-27')
    })

    it('desplaza varias semanas de una vez: +4 desde el 2026-11-01 da el 2026-11-29', () => {
      expect(shiftWeek('2026-11-01', 4)).toBe('2026-11-29')
    })

    it.each([
      ['el martes 2026-11-03', '2026-11-03', 1, '2026-11-08'],
      ['el sábado 2026-11-07', '2026-11-07', 1, '2026-11-08'],
      ['el miércoles 2026-11-04', '2026-11-04', -1, '2026-10-25'],
      ['el jueves 2026-12-31', '2026-12-31', 1, '2027-01-03'],
    ])('devuelve domingo aunque el origen sea %s', (_descripcion, origen, semanas, esperado) => {
      const resultado = shiftWeek(origen, semanas)

      expect(resultado).toBe(esperado)
      expect(parseIsoDate(resultado).getDay()).toBe(0)
    })

    it('ida y vuelta: +1 y luego −1 vuelve al mismo domingo', () => {
      expect(shiftWeek(shiftWeek('2026-11-01', 1), -1)).toBe('2026-11-01')
    })

    it('lanza un error si la fecha no es válida', () => {
      expect(() => shiftWeek('2026-02-30', 1)).toThrow()
    })
  })

  describe('formatDayName', () => {
    it('da Sun … Sat del domingo 2026-11-01 al sábado 2026-11-07', () => {
      expect(getWeekDays('2026-11-01').map(formatDayName)).toEqual([
        'Sun',
        'Mon',
        'Tue',
        'Wed',
        'Thu',
        'Fri',
        'Sat',
      ])
    })

    it('el martes 2026-11-03 es "Tue"', () => {
      expect(formatDayName('2026-11-03')).toBe('Tue')
    })

    it('respeta el día local al cruzar de año: 2026-12-31 es "Thu" y 2027-01-02 es "Sat"', () => {
      expect(formatDayName('2026-12-31')).toBe('Thu')
      expect(formatDayName('2027-01-02')).toBe('Sat')
    })

    it('lanza un error si la fecha no es válida', () => {
      expect(() => formatDayName('2026-02-30')).toThrow()
    })
  })

  describe('dayOfMonth', () => {
    it('da los números 1 a 7 para la semana del 2026-11-01', () => {
      expect(getWeekDays('2026-11-01').map(dayOfMonth)).toEqual([1, 2, 3, 4, 5, 6, 7])
    })

    it('da números sin ceros a la izquierda y respeta el cambio de mes', () => {
      expect(getWeekDays('2026-11-29').map(dayOfMonth)).toEqual([29, 30, 1, 2, 3, 4, 5])
    })

    it('da el último día del mes y del año', () => {
      expect(dayOfMonth('2026-12-31')).toBe(31)
      expect(dayOfMonth('2028-02-29')).toBe(29)
    })

    it('lanza un error si la fecha no es válida', () => {
      expect(() => dayOfMonth('03/11/2026')).toThrow()
    })
  })
})

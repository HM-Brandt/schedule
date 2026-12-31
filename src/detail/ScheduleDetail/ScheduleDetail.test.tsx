// Tests del panel de detalle de una programación (tarea 8.1 de `schedule-assign`) con `msw/node`.
//
// Cubren de `specs/weekly-schedule-board/spec.md` los requisitos "Solo hora de inicio"
// (escenario "Editar la hora de inicio": a 10:30, la tarjeta lo muestra y se reordena en su
// día), "Mover una programación a otro día" (con "Move to") y "Quitar una programación"; y de
// `specs/employee-assignment/spec.md`, "Retirar un empleado de una programación" (desde el
// detalle) y "Empleados que pasan a inactivos" (el detalle lo marca como inactivo). También
// cubren "Comentario de una programación" (tarea 12.2), y
// "Cerrar el detalle de una programación" (tarea 14.1): click fuera cierra, click dentro no,
// guardar lo que se editaba antes de cerrar, click en otra tarjeta y "Undo" cierra el detalle.
//
// El requisito "Duplicar una programación" se eliminó (cambio `copy-schedules-and-filters`): el
// detalle ya no tiene botón "Duplicate" y lo sustituye "Copy to…" (tarea 4.3, al final del
// archivo). Las horas de cada empleado se prueban más abajo.
//
// Se monta la aplicación completa: el detalle se abre al pulsar una tarjeta y sus cambios se
// comprueban en el tablero y en las peticiones que llegan al servidor.
//
// La fecha del sistema se fija en el martes 2026-11-03. La semilla programa esa semana:
// - lunes 2: "J-1024 Pintar oficina" (id 1) a las 07:00 con Ana López y Luis Martínez y el
//   comentario "Llevar escalera", y otra (id 2) a las 08:00 con Ana y sin comentario;
// - martes 3: "J-1019 Cambiar ventanas" (id 3) a las 07:00 con Carlos Ruiz;
// - jueves 5: "J-1029 Instalar lámparas" (id 4) a las 09:30, sin empleados.
// Raúl Torres (9) está inactivo.
import { QueryClientProvider } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../App'
import { createQueryClient } from '../../api/queryClient'
import type { Job, Schedule } from '../../api/types'
import { createHandlers } from '../../mocks/handlers'
import { createSeed } from '../../mocks/seed'
import { programacionesConTrabajo } from '../../test/semilla'
import { trabajo } from '../../test/fabricas'
import { UndoProvider } from '../../undo/UndoProvider'
import { ScheduleDetail } from './ScheduleDetail'

const LUNES = '2026-11-02'
const MIERCOLES = '2026-11-04'
const JUEVES = '2026-11-05'

type Peticion = { metodo: string; ruta: string; cuerpo: unknown }

const server = setupServer()

let semilla: ReturnType<typeof createSeed>
let client: QueryClient
let peticiones: Peticion[]

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' })
})

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 3, 10, 0))
  semilla = createSeed(new Date(2026, 10, 3))
  peticiones = []
  client = createQueryClient()
  client.setDefaultOptions({ queries: { retry: false } })
})

afterEach(() => {
  client.clear()
  vi.useRealTimers()
})

afterAll(() => {
  server.close()
})

/** Registra los manejadores de la semilla y, delante, uno que anota cada petición de cambio. */
function prepararServidor() {
  const anotar = async ({ request }: { request: Request }) => {
    const texto = await request.clone().text()
    peticiones.push({
      metodo: request.method,
      ruta: new URL(request.url).pathname,
      cuerpo: texto ? JSON.parse(texto) : null,
    })
    return undefined
  }
  server.resetHandlers(
    http.post('/v2/job-management/schedules', anotar),
    http.post('/v2/job-management/schedules/copy', anotar),
    http.patch('/v2/job-management/schedules/:id', anotar),
    http.delete('/v2/job-management/schedules/:id', anotar),
    http.put('/v2/job-management/schedules/:id/employees', anotar),
    ...createHandlers(semilla),
  )
}

/** Monta la aplicación y espera a que estén las `total` programaciones y los empleados. */
async function renderApp(total = 4) {
  prepararServidor()
  render(
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>,
  )
  await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(total))
  await waitFor(() => expect(screen.getAllByTitle('Ana López').length).toBeGreaterThan(0))
}

/** Columna del día con nombre abreviado `nombre` ("Mon"): su encabezado y sus tarjetas. */
function columnaDelDia(nombre: string): HTMLElement {
  const encabezado = screen.getByText(nombre).parentElement as HTMLElement
  return encabezado.parentElement as HTMLElement
}

const tarjetasDelDia = (nombre: string) => within(columnaDelDia(nombre)).queryAllByRole('article')

/** Tarjeta del día `nombre` que contiene `texto` (una hora o un número de trabajo). */
const tarjeta = (nombre: string, texto: string) =>
  tarjetasDelDia(nombre).find((elemento) => elemento.textContent?.includes(texto)) as HTMLElement

/** Hora que muestra cada tarjeta del día, en orden. */
const horasDelDia = (nombre: string) =>
  tarjetasDelDia(nombre).map((elemento) => elemento.textContent?.match(/\d{2}:\d{2}/)?.[0])

/** Nombres completos de los empleados de una tarjeta, en orden. */
const nombresEnTarjeta = (elemento: HTMLElement) =>
  Array.from(elemento.querySelectorAll('span[title]:not([aria-label^="Comment:"])')).map((item) => item.textContent)

/** Pulsa la tarjeta y devuelve el panel de detalle que abre. */
function abrirDetalle(elemento: HTMLElement, nombre: string): HTMLElement {
  fireEvent.click(elemento)
  return screen.getByRole('dialog', { name: nombre })
}

const campoHora = (detalle: HTMLElement) => within(detalle).getByLabelText('Start time') as HTMLInputElement

const campoComentario = (detalle: HTMLElement) => within(detalle).getByLabelText('Comment') as HTMLTextAreaElement

/** Icono de comentario de una tarjeta, o `null` si no lo tiene. */
const iconoComentario = (elemento: HTMLElement) => within(elemento).queryByLabelText(/^Comment: /)

/** Espera un momento y comprueba que no se envió ninguna petición de cambio. */
async function sinPeticiones() {
  await new Promise((resolve) => setTimeout(resolve, 50))
  expect(peticiones).toEqual([])
}

describe('ScheduleDetail', () => {
  it('al pulsar una tarjeta muestra su número y nombre, la fecha, la hora, los empleados y las acciones', async () => {
    await renderApp()

    const detalle = abrirDetalle(tarjeta('Mon', '07:00'), 'J-1024 Pintar oficina')

    expect(detalle).toHaveTextContent('J-1024')
    expect(within(detalle).getByRole('heading', { name: 'Pintar oficina' })).toBeInTheDocument()
    expect(within(detalle).getByText('Mon, Nov 2', { selector: 'div' })).toBeInTheDocument()
    expect(campoHora(detalle)).toHaveValue('07:00')
    expect(within(detalle).getByText(/^Ana López/)).toBeInTheDocument()
    expect(within(detalle).getByText(/^Luis Martínez/)).toBeInTheDocument()
    expect(within(detalle).getByRole('button', { name: 'Remove Ana López' })).toBeInTheDocument()
    expect(within(detalle).getByRole('button', { name: 'Remove Luis Martínez' })).toBeInTheDocument()
    expect(within(detalle).getByRole('combobox', { name: 'Move to' })).toHaveValue(LUNES)
    expect(within(detalle).getAllByRole('option')).toHaveLength(7)
    for (const accion of ['Remove', 'Close']) {
      expect(within(detalle).getByRole('button', { name: accion })).toBeInTheDocument()
    }
    // Solo hora de inicio: ni hora de fin ni duración.
    expect(within(detalle).queryByText(/end|duration/i)).not.toBeInTheDocument()
  })

  it('"Close" cierra el detalle sin enviar nada', async () => {
    await renderApp()
    const detalle = abrirDetalle(tarjeta('Mon', '07:00'), 'J-1024 Pintar oficina')

    fireEvent.click(within(detalle).getByRole('button', { name: 'Close' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(peticiones).toEqual([])
  })

  describe('hora de inicio', () => {
    it('escenario "Editar la hora de inicio": a 10:30 la tarjeta muestra "10:30" y pasa detrás de la de las 08:00', async () => {
      await renderApp()
      expect(horasDelDia('Mon')).toEqual(['07:00', '08:00'])
      const detalle = abrirDetalle(tarjeta('Mon', '07:00'), 'J-1024 Pintar oficina')

      fireEvent.change(campoHora(detalle), { target: { value: '10:30' } })
      fireEvent.blur(campoHora(detalle))

      await waitFor(() => expect(horasDelDia('Mon')).toEqual(['08:00', '10:30']))
      // La de las 10:30 es la editada: conserva a Ana y Luis.
      expect(nombresEnTarjeta(tarjetasDelDia('Mon')[1])).toEqual(['Ana López', 'Luis Martínez'])
      expect(nombresEnTarjeta(tarjetasDelDia('Mon')[0])).toEqual(['Ana López'])
      await waitFor(() =>
        expect(peticiones).toEqual([{ metodo: 'PATCH', ruta: '/v2/job-management/schedules/1', cuerpo: { startTime: '10:30' } }]),
      )
      expect(campoHora(screen.getByRole('dialog'))).toHaveValue('10:30')
      expect(await screen.findByText('Start time changed')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Undo' })).toBeInTheDocument()
    })

    it('con Enter también guarda la hora', async () => {
      await renderApp()
      const detalle = abrirDetalle(tarjeta('Mon', '07:00'), 'J-1024 Pintar oficina')
      const campo = campoHora(detalle)

      act(() => campo.focus())
      fireEvent.change(campo, { target: { value: '10:30' } })
      fireEvent.keyDown(campo, { key: 'Enter' })

      await waitFor(() =>
        expect(peticiones).toEqual([{ metodo: 'PATCH', ruta: '/v2/job-management/schedules/1', cuerpo: { startTime: '10:30' } }]),
      )
      await waitFor(() => expect(horasDelDia('Mon')).toEqual(['08:00', '10:30']))
    })

    it('al salir del campo sin cambiar la hora no envía nada', async () => {
      await renderApp()
      const detalle = abrirDetalle(tarjeta('Mon', '07:00'), 'J-1024 Pintar oficina')

      fireEvent.blur(campoHora(detalle))

      await new Promise((resolve) => setTimeout(resolve, 50))
      expect(peticiones).toEqual([])
    })

    it('al vaciar el campo no envía nada', async () => {
      await renderApp()
      const detalle = abrirDetalle(tarjeta('Mon', '07:00'), 'J-1024 Pintar oficina')

      fireEvent.change(campoHora(detalle), { target: { value: '' } })
      fireEvent.blur(campoHora(detalle))

      await new Promise((resolve) => setTimeout(resolve, 50))
      expect(peticiones).toEqual([])
      expect(horasDelDia('Mon')).toEqual(['07:00', '08:00'])
    })
  })

  describe('comentario', () => {
    it('el campo "Comment" va debajo de "Start time" y muestra el comentario de la programación', async () => {
      await renderApp()
      const detalle = abrirDetalle(tarjeta('Mon', '07:00'), 'J-1024 Pintar oficina')

      const campo = campoComentario(detalle)
      expect(campo.tagName).toBe('TEXTAREA')
      expect(campo).toHaveValue('Llevar escalera')
      expect(campoHora(detalle).compareDocumentPosition(campo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    })

    it('sin comentario el campo aparece vacío', async () => {
      await renderApp()
      const detalle = abrirDetalle(tarjeta('Mon', '08:00'), 'J-1024 Pintar oficina')

      expect(campoComentario(detalle)).toHaveValue('')
    })

    it('escenario "Agregar un comentario": escribir "Llevar escalera" y salir del campo lo guarda y la tarjeta muestra el icono', async () => {
      await renderApp()
      expect(iconoComentario(tarjeta('Mon', '08:00'))).toBeNull()
      const detalle = abrirDetalle(tarjeta('Mon', '08:00'), 'J-1024 Pintar oficina')

      fireEvent.change(campoComentario(detalle), { target: { value: 'Llevar escalera' } })
      fireEvent.blur(campoComentario(detalle))

      await waitFor(() =>
        expect(peticiones).toEqual([
          { metodo: 'PATCH', ruta: '/v2/job-management/schedules/2', cuerpo: { scheduleComment: 'Llevar escalera' } },
        ]),
      )
      await waitFor(() => expect(iconoComentario(tarjeta('Mon', '08:00'))).toHaveAttribute('title', 'Llevar escalera'))
      expect(iconoComentario(tarjeta('Mon', '08:00'))).toHaveAccessibleName('Comment: Llevar escalera')
      expect(await screen.findByText('Comment updated')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Undo' })).toBeInTheDocument()
      expect(campoComentario(screen.getByRole('dialog'))).toHaveValue('Llevar escalera')
    })

    it('escribir no envía nada hasta salir del campo, y Enter no lo guarda', async () => {
      await renderApp()
      const detalle = abrirDetalle(tarjeta('Mon', '08:00'), 'J-1024 Pintar oficina')
      const campo = campoComentario(detalle)

      act(() => campo.focus())
      fireEvent.change(campo, { target: { value: 'Llevar escalera' } })
      fireEvent.keyDown(campo, { key: 'Enter' })

      await sinPeticiones()
      expect(campo).toHaveFocus()
    })

    it('guarda un comentario de varias líneas tal cual', async () => {
      await renderApp()
      const detalle = abrirDetalle(tarjeta('Mon', '08:00'), 'J-1024 Pintar oficina')

      fireEvent.change(campoComentario(detalle), { target: { value: 'Llevar escalera\nY rodillos' } })
      fireEvent.blur(campoComentario(detalle))

      await waitFor(() =>
        expect(peticiones).toEqual([
          { metodo: 'PATCH', ruta: '/v2/job-management/schedules/2', cuerpo: { scheduleComment: 'Llevar escalera\nY rodillos' } },
        ]),
      )
      await waitFor(() =>
        expect(iconoComentario(tarjeta('Mon', '08:00'))).toHaveAttribute('title', 'Llevar escalera\nY rodillos'),
      )
    })

    it.each([
      ['vaciar', ''],
      ['dejar solo espacios en', '   '],
    ])('escenario "Borrar el comentario": %s el campo y salir envía null y la tarjeta deja de mostrar el icono', async (_accion, texto) => {
      await renderApp()
      expect(iconoComentario(tarjeta('Mon', '07:00'))).not.toBeNull()
      const detalle = abrirDetalle(tarjeta('Mon', '07:00'), 'J-1024 Pintar oficina')

      fireEvent.change(campoComentario(detalle), { target: { value: texto } })
      fireEvent.blur(campoComentario(detalle))

      await waitFor(() =>
        expect(peticiones).toEqual([{ metodo: 'PATCH', ruta: '/v2/job-management/schedules/1', cuerpo: { scheduleComment: null } }]),
      )
      await waitFor(() => expect(iconoComentario(tarjeta('Mon', '07:00'))).toBeNull())
      expect(campoComentario(screen.getByRole('dialog'))).toHaveValue('')
      expect(await screen.findByText('Comment updated')).toBeInTheDocument()
    })

    it('escenario "Salir sin cambios": entrar y salir del campo con comentario no envía nada', async () => {
      await renderApp()
      const detalle = abrirDetalle(tarjeta('Mon', '07:00'), 'J-1024 Pintar oficina')
      const campo = campoComentario(detalle)

      act(() => campo.focus())
      fireEvent.blur(campo)

      await sinPeticiones()
      expect(screen.queryByText('Comment updated')).not.toBeInTheDocument()
      expect(iconoComentario(tarjeta('Mon', '07:00'))).toHaveAttribute('title', 'Llevar escalera')
    })

    it('salir sin cambios de un campo vacío, o dejar solo espacios donde no había comentario, no envía nada', async () => {
      await renderApp()
      const detalle = abrirDetalle(tarjeta('Mon', '08:00'), 'J-1024 Pintar oficina')

      fireEvent.blur(campoComentario(detalle))
      fireEvent.change(campoComentario(detalle), { target: { value: '   ' } })
      fireEvent.blur(campoComentario(detalle))

      await sinPeticiones()
      expect(iconoComentario(tarjeta('Mon', '08:00'))).toBeNull()
    })

    it('al abrir otra programación el campo muestra el comentario de esa', async () => {
      await renderApp()
      abrirDetalle(tarjeta('Mon', '07:00'), 'J-1024 Pintar oficina')
      expect(campoComentario(screen.getByRole('dialog'))).toHaveValue('Llevar escalera')

      fireEvent.click(tarjeta('Mon', '08:00'))

      await waitFor(() => expect(campoComentario(screen.getByRole('dialog'))).toHaveValue(''))
      expect(peticiones).toEqual([])
    })
  })

  it('requisito REMOVED "Duplicar una programación": el detalle ya no tiene botón "Duplicate"', async () => {
    await renderApp()
    const detalle = abrirDetalle(tarjeta('Mon', '07:00'), 'J-1024 Pintar oficina')

    expect(within(detalle).queryByRole('button', { name: /duplicate/i })).not.toBeInTheDocument()
    expect(within(detalle).getAllByRole('button').map((boton) => boton.textContent)).not.toContain('Duplicate')
    expect(peticiones).toEqual([])
  })

  it('"Move to" el jueves mueve la programación con su hora y sus empleados', async () => {
    await renderApp()
    const detalle = abrirDetalle(tarjeta('Mon', '07:00'), 'J-1024 Pintar oficina')

    fireEvent.change(within(detalle).getByRole('combobox', { name: 'Move to' }), { target: { value: JUEVES } })

    await waitFor(() => expect(tarjetasDelDia('Thu')).toHaveLength(2))
    const movida = tarjeta('Thu', 'J-1024')
    expect(movida).toHaveTextContent('07:00')
    expect(nombresEnTarjeta(movida)).toEqual(['Ana López', 'Luis Martínez'])
    expect(horasDelDia('Mon')).toEqual(['08:00'])
    await waitFor(() =>
      expect(peticiones).toEqual([
        { metodo: 'PATCH', ruta: '/v2/job-management/schedules/1', cuerpo: { date: JUEVES, startTime: '07:00' } },
      ]),
    )
    // El detalle sigue abierto y muestra la nueva fecha.
    const abierto = screen.getByRole('dialog', { name: 'J-1024 Pintar oficina' })
    expect(within(abierto).getByText('Thu, Nov 5', { selector: 'div' })).toBeInTheDocument()
    expect(within(abierto).getByRole('combobox', { name: 'Move to' })).toHaveValue(JUEVES)
    expect(await screen.findByText('Job moved')).toBeInTheDocument()
  })

  it('"Remove" quita la programación del día y cierra el detalle', async () => {
    await renderApp()
    const detalle = abrirDetalle(tarjeta('Thu', 'J-1029'), 'J-1029 Instalar lámparas')

    fireEvent.click(within(detalle).getByRole('button', { name: 'Remove' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await waitFor(() => expect(tarjetasDelDia('Thu')).toHaveLength(0))
    await waitFor(() =>
      expect(peticiones).toEqual([{ metodo: 'DELETE', ruta: '/v2/job-management/schedules/4', cuerpo: null }]),
    )
    expect(await screen.findByText('Job removed')).toBeInTheDocument()
    expect(screen.getAllByRole('article')).toHaveLength(3)
  })

  describe('empleados', () => {
    it('"Remove Ana López" la retira de la programación', async () => {
      await renderApp()
      const detalle = abrirDetalle(tarjeta('Mon', '07:00'), 'J-1024 Pintar oficina')

      fireEvent.click(within(detalle).getByRole('button', { name: 'Remove Ana López' }))

      await waitFor(() => expect(nombresEnTarjeta(tarjeta('Mon', '07:00'))).toEqual(['Luis Martínez']))
      const abierto = screen.getByRole('dialog', { name: 'J-1024 Pintar oficina' })
      expect(within(abierto).queryByText(/^Ana López/)).not.toBeInTheDocument()
      expect(within(abierto).getByText(/^Luis Martínez/)).toBeInTheDocument()
      await waitFor(() =>
        expect(peticiones).toEqual([
          { metodo: 'PUT', ruta: '/v2/job-management/schedules/1/employees', cuerpo: { employeesIds: [5] } },
        ]),
      )
      // La otra programación de Ana ese día no cambia.
      expect(nombresEnTarjeta(tarjeta('Mon', '08:00'))).toEqual(['Ana López'])
      expect(await screen.findByText('Employees updated')).toBeInTheDocument()
    })

    it('retirar al último empleado deja la tarjeta con "No employees"', async () => {
      await renderApp()
      const detalle = abrirDetalle(tarjeta('Tue', 'J-1019'), 'J-1019 Cambiar ventanas')

      fireEvent.click(within(detalle).getByRole('button', { name: 'Remove Carlos Ruiz' }))

      await waitFor(() => expect(within(tarjeta('Tue', 'J-1019')).getByText('No employees')).toBeInTheDocument())
      expect(within(screen.getByRole('dialog')).queryAllByRole('listitem')).toHaveLength(0)
    })

    it('un empleado inactivo aparece con "(inactive)" y se puede retirar', async () => {
      semilla.schedules.push({ jobSchedulesId: 10, jobsId: semilla.jobs[13].jobsId, date: MIERCOLES, startTime: '07:00', employeesIds: [3, 9], scheduleComment: null })
      await renderApp(5)
      const detalle = abrirDetalle(tarjeta('Wed', 'J-1031'), 'J-1031 Jardín Pérez')

      expect(within(detalle).getByText(/^Raúl Torres \(inactive\)/)).toBeInTheDocument()
      expect(within(detalle).getByText(/^Ana López/)).toBeInTheDocument()
      expect(within(detalle).queryByText(/^Ana López \(inactive\)/)).not.toBeInTheDocument()

      fireEvent.click(within(detalle).getByRole('button', { name: 'Remove Raúl Torres' }))

      await waitFor(() =>
        expect(peticiones).toEqual([
          { metodo: 'PUT', ruta: '/v2/job-management/schedules/10/employees', cuerpo: { employeesIds: [3] } },
        ]),
      )
      await waitFor(() =>
        expect(within(screen.getByRole('dialog')).queryByText(/^Raúl Torres \(inactive\)/)).not.toBeInTheDocument(),
      )
      expect(nombresEnTarjeta(tarjeta('Wed', 'J-1031'))).toEqual(['Ana López'])
    })
  })
})

// Tarea 14.1: requisito "Cerrar el detalle de una programación".
describe('ScheduleDetail: cerrar el detalle', () => {
  const DIAS = ['2026-11-01', LUNES, '2026-11-03', MIERCOLES, JUEVES, '2026-11-06', '2026-11-07']

  /**
   * Monta solo el detalle de la programación `id` de la semilla, con un título fuera del panel,
   * y devuelve el panel, el espía de `onClose` y el elemento de fuera.
   */
  function renderDetalle(id = 1) {
    prepararServidor()
    const onClose = vi.fn()
    const porId = new Map(semilla.employees.map((empleado) => [empleado.employeesId, empleado]))
    const resultado = render(
      <QueryClientProvider client={client}>
        <UndoProvider>
          <h1>Tablero</h1>
          <ScheduleDetail scheduleId={id} schedules={programacionesConTrabajo(semilla)} absences={[]} days={DIAS} employeesById={porId} hours={undefined} onClose={onClose} />
        </UndoProvider>
      </QueryClientProvider>,
    )
    return {
      detalle: screen.getByRole('dialog', { name: 'J-1024 Pintar oficina' }),
      onClose,
      fuera: screen.getByRole('heading', { level: 1, name: 'Tablero' }),
      unmount: resultado.unmount,
    }
  }

  /**
   * Hace click en `destino` con el orden de eventos del navegador: al pulsar, el foco sale del
   * campo que lo tenía (su `blur` se dispara antes del `click`).
   */
  function clickComoNavegador(destino: HTMLElement) {
    fireEvent.mouseDown(destino)
    act(() => (document.activeElement as HTMLElement | null)?.blur())
    fireEvent.mouseUp(destino)
    fireEvent.click(destino)
  }

  describe('con el componente solo', () => {
    it('un click fuera del panel llama a onClose una vez', () => {
      const { onClose, fuera } = renderDetalle()

      fireEvent.click(fuera)

      expect(onClose).toHaveBeenCalledTimes(1)
    })

    it('un click en el cuerpo del documento también llama a onClose', () => {
      const { onClose } = renderDetalle()

      fireEvent.click(document.body)

      expect(onClose).toHaveBeenCalledTimes(1)
    })

    it('los clicks dentro del panel no llaman a onClose: panel, título, fecha, hora, comentario, "Move to" y sus opciones', () => {
      const { detalle, onClose } = renderDetalle()

      fireEvent.click(detalle)
      fireEvent.click(within(detalle).getByRole('heading', { name: 'Pintar oficina' }))
      fireEvent.click(within(detalle).getByText('Mon, Nov 2', { selector: 'div' }))
      fireEvent.click(campoHora(detalle))
      fireEvent.click(campoComentario(detalle))
      fireEvent.click(within(detalle).getByRole('combobox', { name: 'Move to' }))
      fireEvent.click(within(detalle).getAllByRole('option')[4])
      // Icono SVG dentro de la etiqueta "Move to…".
      fireEvent.click(within(detalle).getByText('Move to…').querySelector('svg') as SVGElement)

      expect(onClose).not.toHaveBeenCalled()
    })

    it('"Close" llama a onClose una sola vez (el click no cuenta además como click fuera)', () => {
      const { detalle, onClose } = renderDetalle()

      fireEvent.click(within(detalle).getByRole('button', { name: 'Close' }))

      expect(onClose).toHaveBeenCalledTimes(1)
    })

    it('al desmontarse deja de escuchar los clicks del documento', () => {
      const { onClose, unmount } = renderDetalle()
      unmount()

      fireEvent.click(document.body)

      expect(onClose).not.toHaveBeenCalled()
    })
  })

  // En táctil, tocar fuera o en "Close" puede no quitar el foco del campo. Aquí se usa
  // `fireEvent.click` directo, que no simula el `blur`, al contrario que `clickComoNavegador`.
  describe('cerrar sin que el campo pierda antes el foco (táctil)', () => {
    const CAMPOS = [
      { nombre: '"Comment"', campo: campoComentario, valor: 'Llevar andamio', cuerpo: { scheduleComment: 'Llevar andamio' } },
      { nombre: '"Start time"', campo: campoHora, valor: '10:30', cuerpo: { startTime: '10:30' } },
    ]
    const CIERRES = [
      { como: 'click fuera', destino: () => columnaDelDia('Wed') },
      { como: '"Close"', destino: (detalle: HTMLElement) => within(detalle).getByRole('button', { name: 'Close' }) },
    ]
    const casos = CAMPOS.flatMap((campo) => CIERRES.map((cierre) => ({ ...campo, ...cierre })))

    /** Espera a que llegue el `PATCH` y comprueba que no hay un segundo. */
    async function unSoloPatch(cuerpo: unknown) {
      await waitFor(() => expect(peticiones.length).toBeGreaterThan(0))
      await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
      expect(peticiones).toEqual([{ metodo: 'PATCH', ruta: '/v2/job-management/schedules/1', cuerpo }])
    }

    /** Abre el detalle de las 07:00 del lunes y escribe `valor` en el campo, que queda con el foco. */
    function escribir(campoDe: (detalle: HTMLElement) => HTMLElement, valor: string) {
      const detalle = abrirDetalle(tarjeta('Mon', '07:00'), 'J-1024 Pintar oficina')
      const campo = campoDe(detalle)
      act(() => campo.focus())
      fireEvent.change(campo, { target: { value: valor } })
      expect(campo).toHaveFocus()
      return detalle
    }

    it.each(casos)('escribir en $nombre y cerrar con $como envía un solo PATCH y cierra', async ({ campo, valor, cuerpo, destino }) => {
      await renderApp()
      const detalle = escribir(campo, valor)

      fireEvent.click(destino(detalle))

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      await unSoloPatch(cuerpo)
    })

    it.each(casos)('si $nombre ya perdió el foco, cerrar con $como sigue enviando un solo PATCH', async ({ campo, valor, cuerpo, destino }) => {
      await renderApp()
      const detalle = escribir(campo, valor)

      clickComoNavegador(destino(detalle))

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      await unSoloPatch(cuerpo)
    })

    it.each(CIERRES)('con el foco fuera del panel, cerrar con $como no se lo quita a ese elemento', ({ como }) => {
      const { detalle, onClose, fuera } = renderDetalle()
      const externo = document.createElement('input')
      document.body.append(externo)
      act(() => externo.focus())

      fireEvent.click(como === '"Close"' ? within(detalle).getByRole('button', { name: 'Close' }) : fuera)

      expect(onClose).toHaveBeenCalledTimes(1)
      expect(externo).toHaveFocus()
      externo.remove()
    })
  })

  describe('en la aplicación', () => {
    it('escenario "Click fuera del panel": con el detalle de "J-1024" abierto, un click en el miércoles vacío lo cierra sin enviar nada', async () => {
      await renderApp()
      abrirDetalle(tarjeta('Mon', '07:00'), 'J-1024 Pintar oficina')
      expect(tarjetasDelDia('Wed')).toHaveLength(0)

      fireEvent.click(columnaDelDia('Wed'))

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      await sinPeticiones()
    })

    it('un click en el panel de empleados o en el catálogo también lo cierra', async () => {
      await renderApp()
      abrirDetalle(tarjeta('Mon', '07:00'), 'J-1024 Pintar oficina')
      fireEvent.click(screen.getByRole('heading', { level: 2, name: 'Employees' }))
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

      abrirDetalle(tarjeta('Mon', '07:00'), 'J-1024 Pintar oficina')
      fireEvent.click(screen.getByRole('searchbox', { name: 'Search jobs' }))
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it('interactuar dentro (hora, "Comment", "Move to") no lo cierra', async () => {
      await renderApp()
      const detalle = abrirDetalle(tarjeta('Mon', '07:00'), 'J-1024 Pintar oficina')

      fireEvent.click(campoHora(detalle))
      fireEvent.click(campoComentario(detalle))
      fireEvent.click(within(detalle).getByRole('combobox', { name: 'Move to' }))

      expect(screen.getByRole('dialog', { name: 'J-1024 Pintar oficina' })).toBe(detalle)
    })

    it('escenario "Guardar al cerrar": escribir "Llevar andamio" en "Comment" y hacer click fuera guarda el comentario y cierra', async () => {
      await renderApp()
      const detalle = abrirDetalle(tarjeta('Mon', '07:00'), 'J-1024 Pintar oficina')
      const campo = campoComentario(detalle)
      act(() => campo.focus())
      fireEvent.change(campo, { target: { value: 'Llevar andamio' } })

      clickComoNavegador(columnaDelDia('Wed'))

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      await waitFor(() =>
        expect(peticiones).toEqual([
          { metodo: 'PATCH', ruta: '/v2/job-management/schedules/1', cuerpo: { scheduleComment: 'Llevar andamio' } },
        ]),
      )
      await waitFor(() => expect(iconoComentario(tarjeta('Mon', '07:00'))).toHaveAttribute('title', 'Llevar andamio'))
      expect(await screen.findByText('Comment updated')).toBeInTheDocument()
    })

    it('cambiar la hora a 10:30 y hacer click fuera guarda la hora y cierra', async () => {
      await renderApp()
      const detalle = abrirDetalle(tarjeta('Mon', '07:00'), 'J-1024 Pintar oficina')
      const campo = campoHora(detalle)
      act(() => campo.focus())
      fireEvent.change(campo, { target: { value: '10:30' } })

      clickComoNavegador(columnaDelDia('Wed'))

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      await waitFor(() =>
        expect(peticiones).toEqual([{ metodo: 'PATCH', ruta: '/v2/job-management/schedules/1', cuerpo: { startTime: '10:30' } }]),
      )
      await waitFor(() => expect(horasDelDia('Mon')).toEqual(['08:00', '10:30']))
    })

    it('escenario "Click en otra tarjeta": con el de las 07:00 abierto, click en la de las 08:00 muestra el detalle de las 08:00', async () => {
      await renderApp()
      abrirDetalle(tarjeta('Mon', '07:00'), 'J-1024 Pintar oficina')

      fireEvent.click(tarjeta('Mon', '08:00'))

      const dialogos = screen.getAllByRole('dialog')
      expect(dialogos).toHaveLength(1)
      expect(campoHora(dialogos[0])).toHaveValue('08:00')
      expect(campoComentario(dialogos[0])).toHaveValue('')
      expect(within(dialogos[0]).queryByText('Luis Martínez')).not.toBeInTheDocument()
      await sinPeticiones()
    })

    it('click en una tarjeta de otro día y otro trabajo muestra el detalle de esa', async () => {
      await renderApp()
      abrirDetalle(tarjeta('Mon', '07:00'), 'J-1024 Pintar oficina')

      fireEvent.click(tarjeta('Tue', 'J-1019'))

      const detalle = screen.getByRole('dialog', { name: 'J-1019 Cambiar ventanas' })
      expect(within(detalle).getByText(/^Carlos Ruiz/)).toBeInTheDocument()
      expect(screen.queryByRole('dialog', { name: 'J-1024 Pintar oficina' })).not.toBeInTheDocument()
    })

    it('pulsar "Undo" en el aviso cierra el detalle y deshace el cambio', async () => {
      await renderApp()
      const detalle = abrirDetalle(tarjeta('Mon', '07:00'), 'J-1024 Pintar oficina')
      fireEvent.change(campoHora(detalle), { target: { value: '10:30' } })
      fireEvent.blur(campoHora(detalle))
      await screen.findByText('Start time changed')
      expect(screen.getByRole('dialog')).toBeInTheDocument()

      fireEvent.click(screen.getByRole('button', { name: 'Undo' }))

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      await waitFor(() => expect(horasDelDia('Mon')).toEqual(['07:00', '08:00']))
    })
  })
})

// Tarea 4.5 de `employee-absences`: "Move to…" a un día con algún asignado ausente no envía nada y
// el aviso nombra a los ausentes (`specs/weekly-schedule-board/spec.md`, "Mover una programación
// a un día con empleados ausentes"). La tarjeta 1 del lunes lleva a Ana (3) y a Luis (5).
describe('ScheduleDetail: "Move to" con empleados ausentes', () => {
  const ausente = (employeeAbsencesId: number, employeesId: number, date: string) =>
    semilla.absences.push({ employeeAbsencesId, employeesId, date, absenceType: 'Sick', absenceComment: null })

  const selectorDia = (detalle: HTMLElement) => within(detalle).getByRole('combobox', { name: 'Move to' })

  it('con Luis ausente el jueves no envía nada, la tarjeta sigue el lunes y el aviso lo nombra', async () => {
    ausente(2, 5, JUEVES)
    await renderApp()
    const detalle = abrirDetalle(tarjeta('Mon', '07:00'), 'J-1024 Pintar oficina')

    fireEvent.change(selectorDia(detalle), { target: { value: JUEVES } })

    const aviso = await screen.findByRole('alert')
    expect(aviso.textContent).toContain("Can't move the job. Absent on Thu, Nov 5: Luis Martínez.")
    await sinPeticiones()
    expect(tarjetasDelDia('Mon')).toHaveLength(2)
    expect(tarjeta('Mon', '07:00')).toHaveTextContent('J-1024')
    expect(tarjetasDelDia('Thu')).toHaveLength(1)
    expect(selectorDia(screen.getByRole('dialog', { name: 'J-1024 Pintar oficina' }))).toHaveValue(LUNES)
    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument()
  })

  it('con varios asignados ausentes los nombra a todos', async () => {
    ausente(2, 5, JUEVES)
    ausente(3, 3, JUEVES)
    await renderApp()
    const detalle = abrirDetalle(tarjeta('Mon', '07:00'), 'J-1024 Pintar oficina')

    fireEvent.change(selectorDia(detalle), { target: { value: JUEVES } })

    const aviso = await screen.findByRole('alert')
    expect(aviso.textContent).toContain("Can't move the job. Absent on Thu, Nov 5: Ana López, Luis Martínez.")
    await sinPeticiones()
  })

  it('si el ausente ese día no está en la tarjeta, la mueve con normalidad', async () => {
    // Sofía Romero (7) está ausente el miércoles en la semilla y no está en la tarjeta.
    await renderApp()
    const detalle = abrirDetalle(tarjeta('Mon', '07:00'), 'J-1024 Pintar oficina')

    fireEvent.change(selectorDia(detalle), { target: { value: MIERCOLES } })

    await waitFor(() => expect(tarjetasDelDia('Wed')).toHaveLength(1))
    await waitFor(() =>
      expect(peticiones).toEqual([
        { metodo: 'PATCH', ruta: '/v2/job-management/schedules/1', cuerpo: { date: MIERCOLES, startTime: '07:00' } },
      ]),
    )
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

// Requisito "Horas en el detalle de una programación" de `specs/employee-assignment/spec.md`:
// junto al nombre de cada empleado, sus horas de la semana ("Ana López · 32.5 h"); y el botón de
// quitar empleado es solo un icono con nombre accesible "Remove <nombre completo>".
describe('ScheduleDetail: horas de cada empleado', () => {
  const DIAS = ['2026-11-01', LUNES, '2026-11-03', MIERCOLES, JUEVES, '2026-11-06', '2026-11-07']

  /** Monta solo el detalle de la programación 1 de la semilla (Ana y Luis) con las horas dadas. */
  function renderDetalle(hours: Map<number, number> | undefined) {
    prepararServidor()
    const porId = new Map(semilla.employees.map((empleado) => [empleado.employeesId, empleado]))
    render(
      <QueryClientProvider client={client}>
        <UndoProvider>
          <ScheduleDetail scheduleId={1} schedules={programacionesConTrabajo(semilla)} absences={[]} days={DIAS} employeesById={porId} hours={hours} onClose={vi.fn()} />
        </UndoProvider>
      </QueryClientProvider>,
    )
    return screen.getByRole('dialog', { name: 'J-1024 Pintar oficina' })
  }

  it('muestra junto al nombre las horas de la semana: "Ana López · 32.5 h"', () => {
    const detalle = renderDetalle(new Map([[3, 32.5], [5, 40]]))

    expect(within(detalle).getByText('Ana López · 32.5 h')).toBeInTheDocument()
    expect(within(detalle).getByText('Luis Martínez · 40 h')).toBeInTheDocument()
  })

  it('un empleado que no aparece en el mapa muestra "0 h"', () => {
    const detalle = renderDetalle(new Map([[3, 32.5]]))

    expect(within(detalle).getByText('Ana López · 32.5 h')).toBeInTheDocument()
    expect(within(detalle).getByText('Luis Martínez · 0 h')).toBeInTheDocument()
  })

  it('con el mapa vacío todos muestran "0 h"', () => {
    const detalle = renderDetalle(new Map())

    expect(within(detalle).getByText('Ana López · 0 h')).toBeInTheDocument()
    expect(within(detalle).getByText('Luis Martínez · 0 h')).toBeInTheDocument()
  })

  it('mientras las horas no han cargado (undefined) no muestra horas', () => {
    const detalle = renderDetalle(undefined)

    expect(within(detalle).getByText('Ana López')).toBeInTheDocument()
    expect(within(detalle).getByText('Luis Martínez')).toBeInTheDocument()
    expect(within(detalle).queryByText(/ h$/)).not.toBeInTheDocument()
  })

  it('redondea las horas a un decimal: 12.04 se muestra como "12 h"', () => {
    const detalle = renderDetalle(new Map([[3, 12.04], [5, 7.25]]))

    expect(within(detalle).getByText('Ana López · 12 h')).toBeInTheDocument()
    expect(within(detalle).getByText('Luis Martínez · 7.3 h')).toBeInTheDocument()
  })

  it('el botón de quitar empleado es solo un icono: sin texto visible y con nombre accesible y título "Remove <nombre>"', () => {
    const detalle = renderDetalle(new Map([[3, 32.5]]))

    const boton = within(detalle).getByRole('button', { name: 'Remove Ana López' })
    expect(boton).toHaveAttribute('title', 'Remove Ana López')
    expect(boton).toHaveTextContent('')
    expect(boton.querySelector('svg')).not.toBeNull()
  })

  it('las acciones del pie son solo "Remove" y "Close"', () => {
    const detalle = renderDetalle(new Map())

    expect(within(detalle).getByRole('button', { name: 'Remove' })).toHaveTextContent('Remove')
    expect(within(detalle).getByRole('button', { name: 'Close' })).toHaveTextContent('Close')
    expect(within(detalle).queryByRole('button', { name: 'Duplicate' })).not.toBeInTheDocument()
  })
})

// Debajo del nombre, el detalle muestra el tipo del trabajo y su dirección como enlace a Google
// Maps, que se abre en otra pestaña. Cada uno se oculta si viene vacío.
describe('ScheduleDetail: tipo y dirección del trabajo', () => {
  const DIAS = ['2026-11-01', LUNES, '2026-11-03', MIERCOLES, JUEVES, '2026-11-06', '2026-11-07']

  /** Programación del lunes de "J-1024 Pintar oficina" con el tipo y la dirección indicados. */
  function programacion(cambios: Partial<Job> = {}): Schedule {
    return {
      jobSchedulesId: 1,
      job: { ...trabajo(7, 'J-1024', 'Pintar oficina'), type: 'Interior', address: 'Calle Mayor 1', ...cambios },
      date: LUNES,
      startTime: '07:00',
      employeesIds: [],
      scheduleComment: null,
    }
  }

  /** Monta solo el detalle de `schedule` y devuelve el panel y el espía de `onClose`. */
  function renderDetalle(schedule: Schedule) {
    prepararServidor()
    const onClose = vi.fn()
    render(
      <QueryClientProvider client={client}>
        <UndoProvider>
          <ScheduleDetail scheduleId={schedule.jobSchedulesId} schedules={[schedule]} absences={[]} days={DIAS} employeesById={new Map()} hours={undefined} onClose={onClose} />
        </UndoProvider>
      </QueryClientProvider>,
    )
    return { detalle: screen.getByRole('dialog', { name: 'J-1024 Pintar oficina' }), onClose }
  }

  const enlace = (detalle: HTMLElement) => within(detalle).queryByRole('link')

  it('muestra el tipo "Interior" debajo del nombre', () => {
    const { detalle } = renderDetalle(programacion())

    const tipo = within(detalle).getByText('Interior')
    const nombre = within(detalle).getByRole('heading', { name: 'Pintar oficina' })
    expect(nombre.compareDocumentPosition(tipo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('muestra la dirección como enlace a Google Maps que se abre en otra pestaña', () => {
    const { detalle } = renderDetalle(programacion())

    const direccion = within(detalle).getByRole('link', { name: 'Calle Mayor 1' })
    expect(direccion).toHaveAttribute('href', 'https://www.google.com/maps/search/?api=1&query=Calle%20Mayor%201')
    expect(direccion).toHaveAttribute('target', '_blank')
    expect(direccion).toHaveAttribute('rel', 'noopener noreferrer')
  })

  it('el enlace va debajo del nombre y antes de la fecha', () => {
    const { detalle } = renderDetalle(programacion())

    const direccion = within(detalle).getByRole('link', { name: 'Calle Mayor 1' })
    const nombre = within(detalle).getByRole('heading', { name: 'Pintar oficina' })
    const fecha = within(detalle).getByText('Mon, Nov 2', { selector: 'div' })
    expect(nombre.compareDocumentPosition(direccion) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(direccion.compareDocumentPosition(fecha) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('codifica en el enlace los caracteres especiales de la dirección', () => {
    const direccion = 'Av. Juárez #12, Col. Centro & Sur'
    const { detalle } = renderDetalle(programacion({ address: direccion }))

    expect(within(detalle).getByRole('link', { name: direccion })).toHaveAttribute(
      'href',
      'https://www.google.com/maps/search/?api=1&query=Av.%20Ju%C3%A1rez%20%2312%2C%20Col.%20Centro%20%26%20Sur',
    )
  })

  it('sin tipo no muestra el tipo, y la dirección sigue apareciendo', () => {
    const { detalle } = renderDetalle(programacion({ type: '' }))

    expect(within(detalle).queryByText('Interior')).not.toBeInTheDocument()
    expect(enlace(detalle)).toHaveTextContent('Calle Mayor 1')
  })

  it('sin dirección no muestra ningún enlace, y el tipo sigue apareciendo', () => {
    const { detalle } = renderDetalle(programacion({ address: '' }))

    expect(enlace(detalle)).not.toBeInTheDocument()
    expect(within(detalle).getByText('Interior')).toBeInTheDocument()
  })

  it('sin tipo ni dirección muestra el nombre seguido de la fecha', () => {
    const { detalle } = renderDetalle(programacion({ type: '', address: '' }))

    expect(enlace(detalle)).not.toBeInTheDocument()
    const nombre = within(detalle).getByRole('heading', { name: 'Pintar oficina' })
    expect(nombre.nextElementSibling).toHaveTextContent('Mon, Nov 2')
  })

  it('hacer click en el enlace de la dirección no cierra el detalle', () => {
    const { detalle, onClose } = renderDetalle(programacion())
    // jsdom no navega: se evita que intente abrir el enlace.
    const evitarNavegacion = (evento: Event) => evento.preventDefault()
    window.addEventListener('click', evitarNavegacion)

    try {
      fireEvent.click(within(detalle).getByRole('link', { name: 'Calle Mayor 1' }))
      fireEvent.click(within(detalle).getByText('Calle Mayor 1').querySelector('svg') as SVGElement)
    } finally {
      window.removeEventListener('click', evitarNavegacion)
    }

    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog', { name: 'J-1024 Pintar oficina' })).toBe(detalle)
  })

  it('en la aplicación, el detalle de "J-1024" muestra el tipo y el enlace de la dirección de la semilla', async () => {
    await renderApp()

    const detalle = abrirDetalle(tarjeta('Mon', '07:00'), 'J-1024 Pintar oficina')

    expect(within(detalle).getByText('Interior')).toBeInTheDocument()
    expect(within(detalle).getByRole('link', { name: 'Calle Mayor 1' })).toHaveAttribute(
      'href',
      'https://www.google.com/maps/search/?api=1&query=Calle%20Mayor%201',
    )
  })
})

// Tarea 4.3 de `copy-schedules-and-filters`: requisito "Copiar una programación" de
// `specs/weekly-schedule-board/spec.md` (escenarios "Copiar al día siguiente desde el detalle" y
// "Copiar a otra semana") y "Copiar es una sola operación" (la acción queda deshabilitada mientras
// se copia). La copia la crea el servidor de la semilla con `POST .../schedules/copy`.
describe('ScheduleDetail: "Copy to…"', () => {
  const MARTES = '2026-11-03'
  const VIERNES = '2026-11-06'
  const LUNES_SIGUIENTE = '2026-11-09'

  const campoCopiar = (detalle: HTMLElement) => within(detalle).getByLabelText('Copy to') as HTMLInputElement
  const botonCopiar = (detalle: HTMLElement) => within(detalle).getByRole('button', { name: 'Copy' })

  /** Añade a la semilla "J-1024 Pintar oficina" el viernes a las 07:00 con Ana. */
  function programarElViernes() {
    semilla.schedules.push({
      jobSchedulesId: 10,
      jobsId: semilla.jobs[6].jobsId,
      date: VIERNES,
      startTime: '07:00',
      employeesIds: [3],
      scheduleComment: null,
    })
  }

  it('propone el día siguiente a la programación', async () => {
    await renderApp()
    const detalle = abrirDetalle(tarjeta('Mon', '07:00'), 'J-1024 Pintar oficina')

    expect(campoCopiar(detalle)).toHaveValue(MARTES)
    expect(botonCopiar(detalle)).toBeEnabled()
  })

  it('escenario "Copiar al día siguiente desde el detalle": el martes tiene una nueva con la misma hora y empleados, sin el comentario, y el lunes conserva la suya con él', async () => {
    await renderApp()
    const detalle = abrirDetalle(tarjeta('Mon', '07:00'), 'J-1024 Pintar oficina')

    fireEvent.click(botonCopiar(detalle))

    await waitFor(() => expect(tarjetasDelDia('Tue')).toHaveLength(2))
    expect(peticiones).toEqual([
      { metodo: 'POST', ruta: '/v2/job-management/schedules/copy', cuerpo: { jobSchedulesIds: [1], date: MARTES } },
      { metodo: 'PATCH', ruta: '/v2/job-management/schedules/5', cuerpo: { scheduleComment: null } },
    ])
    const copia = tarjeta('Tue', 'J-1024')
    expect(copia).toHaveTextContent('Pintar oficina')
    expect(copia).toHaveTextContent('07:00')
    expect(nombresEnTarjeta(copia)).toEqual(['Ana López', 'Luis Martínez'])
    expect(iconoComentario(copia)).toBeNull()
    expect(tarjetasDelDia('Mon')).toHaveLength(2)
    expect(nombresEnTarjeta(tarjeta('Mon', '07:00'))).toEqual(['Ana López', 'Luis Martínez'])
    expect(iconoComentario(tarjeta('Mon', '07:00'))).toHaveAttribute('title', 'Llevar escalera')
  })

  it('si no se puede quitar el comentario de la copia, no queda ninguna copia y se muestra el error', async () => {
    await renderApp()
    server.use(
      http.patch('/v2/job-management/schedules/:id', () => HttpResponse.json({ error: 'Fallo simulado' }, { status: 500 })),
    )
    const detalle = abrirDetalle(tarjeta('Mon', '07:00'), 'J-1024 Pintar oficina')

    fireEvent.click(botonCopiar(detalle))

    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't save the change. Fallo simulado")
    await waitFor(() => expect(peticiones.map((peticion) => peticion.metodo)).toContain('DELETE'))
    await waitFor(() => expect(botonCopiar(detalle)).toBeEnabled())
    expect(tarjetasDelDia('Tue')).toHaveLength(1)
    expect(iconoComentario(tarjeta('Mon', '07:00'))).toHaveAttribute('title', 'Llevar escalera')
  })

  it('el detalle no se cierra al copiar', async () => {
    await renderApp()
    const detalle = abrirDetalle(tarjeta('Mon', '07:00'), 'J-1024 Pintar oficina')

    fireEvent.click(botonCopiar(detalle))

    await waitFor(() => expect(tarjetasDelDia('Tue')).toHaveLength(2))
    expect(screen.getByRole('dialog', { name: 'J-1024 Pintar oficina' })).toBeInTheDocument()
  })

  it('copiar con la misma fecha: la copia queda a la hora siguiente de ese trabajo, 09:00', async () => {
    await renderApp()
    const detalle = abrirDetalle(tarjeta('Mon', '07:00'), 'J-1024 Pintar oficina')

    fireEvent.change(campoCopiar(detalle), { target: { value: LUNES } })
    fireEvent.click(botonCopiar(detalle))

    await waitFor(() => expect(tarjetasDelDia('Mon')).toHaveLength(3))
    expect(horasDelDia('Mon')).toEqual(['07:00', '08:00', '09:00'])
  })

  it('escenario "Copiar a otra semana": del viernes al lunes de la semana siguiente; al pasar a esa semana el lunes muestra la copia', async () => {
    programarElViernes()
    await renderApp(5)
    const detalle = abrirDetalle(tarjeta('Fri', 'J-1024'), 'J-1024 Pintar oficina')

    fireEvent.change(campoCopiar(detalle), { target: { value: LUNES_SIGUIENTE } })
    fireEvent.click(botonCopiar(detalle))
    await waitFor(() =>
      expect(peticiones).toEqual([
        {
          metodo: 'POST',
          ruta: '/v2/job-management/schedules/copy',
          cuerpo: { jobSchedulesIds: [10], date: LUNES_SIGUIENTE },
        },
      ]),
    )
    // La copia queda fuera de la semana visible: el viernes conserva solo la original.
    expect(tarjetasDelDia('Fri')).toHaveLength(1)

    fireEvent.click(screen.getByRole('button', { name: 'Next week' }))

    await waitFor(() => expect(tarjetasDelDia('Mon')).toHaveLength(1))
    expect(tarjetasDelDia('Mon')[0]).toHaveTextContent('J-1024')
    expect(tarjetasDelDia('Mon')[0]).toHaveTextContent('07:00')
    expect(nombresEnTarjeta(tarjetasDelDia('Mon')[0])).toEqual(['Ana López'])
  })

  it('con la fecha vacía, "Copy" está deshabilitado y no envía nada', async () => {
    await renderApp()
    const detalle = abrirDetalle(tarjeta('Mon', '07:00'), 'J-1024 Pintar oficina')

    fireEvent.change(campoCopiar(detalle), { target: { value: '' } })

    expect(botonCopiar(detalle)).toBeDisabled()
    fireEvent.click(botonCopiar(detalle))
    await sinPeticiones()
  })

  it('"Copy" queda deshabilitado mientras se copia y no hay copia hasta que responde el servidor', async () => {
    await renderApp()
    let liberar!: () => void
    const pausa = new Promise<void>((resolve) => {
      liberar = resolve
    })
    server.use(
      http.post('/v2/job-management/schedules/copy', async () => {
        await pausa
        return undefined
      }),
    )
    const detalle = abrirDetalle(tarjeta('Mon', '07:00'), 'J-1024 Pintar oficina')

    fireEvent.click(botonCopiar(detalle))

    await waitFor(() => expect(botonCopiar(detalle)).toBeDisabled())
    expect(tarjetasDelDia('Tue')).toHaveLength(1)

    await act(async () => {
      liberar()
    })

    await waitFor(() => expect(tarjetasDelDia('Tue')).toHaveLength(2))
    await waitFor(() => expect(botonCopiar(detalle)).toBeEnabled())
  })
})

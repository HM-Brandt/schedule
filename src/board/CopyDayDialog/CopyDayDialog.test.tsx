// Tests de copiar un día (tareas 4.2 y 4.4 de `copy-schedules-and-filters`) con `msw/node`.
//
// Cubren de `specs/weekly-schedule-board/spec.md` los requisitos "Copiar un día" (escenarios
// "Copiar el viernes al lunes siguiente", "Cancelar" y "Día vacío"), "Copiar es una sola
// operación" (escenario "Fallo al copiar un día"), "Empleados que no se copian" (el servidor de
// la semilla omite a los ausentes en el destino y a los inactivos) y "Deshacer" (escenario
// "Deshacer la copia de un día"), y la decisión 3 de `design.md` (la copia no es optimista).
//
// Se monta la aplicación completa: el diálogo se abre con el botón "Copy day" del encabezado de
// cada día con programaciones.
//
// La fecha del sistema se fija en el martes 2026-11-03. A la semilla (lunes 2: "J-1024" 07:00 con
// Ana y Luis y comentario, y "J-1024" 08:00 con Ana; martes 3: "J-1019"; jueves 5: "J-1029") se
// le añaden en cada test, según haga falta:
// - viernes 6, tres programaciones: "J-1031" 08:00 con Ana y el comentario "Revisar planos",
//   "J-1030" 09:00 con Luis y Carlos, y "J-1020" 07:30 sin empleados;
// - lunes 2, una tercera ("J-1031" a las 10:00 con Carlos) para tener tres el lunes.
import { QueryClientProvider } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../App'
import { createQueryClient } from '../../api/queryClient'
import { createHandlers } from '../../mocks/handlers'
import { createSeed } from '../../mocks/seed'

const LUNES = '2026-11-02'
const MARTES = '2026-11-03'
const VIERNES = '2026-11-06'
const LUNES_SIGUIENTE = '2026-11-09'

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
    http.post('/v2/job-management/schedules/copy', anotar),
    http.patch('/v2/job-management/schedules/:id', anotar),
    http.delete('/v2/job-management/schedules/:id', anotar),
    ...createHandlers(semilla),
  )
}

/** Añade el viernes las tres programaciones descritas arriba. */
function programarElViernes(empleadosDelSegundo = [5, 8]) {
  semilla.schedules.push(
    {
      jobSchedulesId: 10,
      jobsId: semilla.jobs[13].jobsId,
      date: VIERNES,
      startTime: '08:00',
      employeesIds: [3],
      scheduleComment: 'Revisar planos',
    },
    {
      jobSchedulesId: 11,
      jobsId: semilla.jobs[12].jobsId,
      date: VIERNES,
      startTime: '09:00',
      employeesIds: empleadosDelSegundo,
      scheduleComment: null,
    },
    {
      jobSchedulesId: 12,
      jobsId: semilla.jobs[2].jobsId,
      date: VIERNES,
      startTime: '07:30',
      employeesIds: [],
      scheduleComment: null,
    },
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

/** Nombres completos de los empleados de una tarjeta, en orden. */
const nombresEnTarjeta = (elemento: HTMLElement) =>
  Array.from(elemento.querySelectorAll('span[title]:not([aria-label^="Comment:"])')).map((item) => item.textContent)

const iconoComentario = (elemento: HTMLElement) => within(elemento).queryByLabelText(/^Comment: /)

const botonCopiarDia = (nombre: string) => within(columnaDelDia(nombre)).queryByRole('button', { name: 'Copy day' })

/** Pulsa "Copy day" del día y devuelve el diálogo que abre. */
function abrirDialogo(nombre: string): HTMLElement {
  fireEvent.click(botonCopiarDia(nombre) as HTMLElement)
  return screen.getByRole('dialog', { name: 'Copy day' })
}

const campoFecha = (dialogo: HTMLElement) => within(dialogo).getByLabelText('Copy to') as HTMLInputElement

/** Cambia la fecha de destino del diálogo y pulsa "Copy". */
function copiarA(dialogo: HTMLElement, fecha: string) {
  fireEvent.change(campoFecha(dialogo), { target: { value: fecha } })
  fireEvent.click(within(dialogo).getByRole('button', { name: 'Copy' }))
}

/** Espera un momento y comprueba que no se envió ninguna petición de cambio. */
async function sinPeticiones() {
  await new Promise((resolve) => setTimeout(resolve, 50))
  expect(peticiones).toEqual([])
}

describe('CopyDayDialog: abrir el diálogo', () => {
  it('escenario "Día vacío": el miércoles sin programaciones no ofrece "Copy day", y los días con programaciones sí', async () => {
    await renderApp()

    expect(botonCopiarDia('Wed')).toBeNull()
    expect(botonCopiarDia('Sun')).toBeNull()
    expect(botonCopiarDia('Mon')).not.toBeNull()
    expect(botonCopiarDia('Tue')).not.toBeNull()
    expect(botonCopiarDia('Thu')).not.toBeNull()
  })

  it('el botón del encabezado tiene el título "Copy day"', async () => {
    await renderApp()

    expect(botonCopiarDia('Mon')).toHaveAttribute('title', 'Copy day')
  })

  it('muestra el título con el día, "2 jobs will be copied" y propone el día siguiente', async () => {
    await renderApp()

    const dialogo = abrirDialogo('Mon')

    expect(within(dialogo).getByRole('heading', { name: 'Copy Mon, Nov 2' })).toBeInTheDocument()
    expect(within(dialogo).getByText('2 jobs will be copied')).toBeInTheDocument()
    expect(campoFecha(dialogo)).toHaveValue(MARTES)
    expect(within(dialogo).getByRole('button', { name: 'Cancel' })).toBeInTheDocument()
    expect(within(dialogo).getByRole('button', { name: 'Copy' })).toBeEnabled()
  })

  it('con una sola programación dice "1 job will be copied"', async () => {
    await renderApp()

    const dialogo = abrirDialogo('Tue')

    expect(within(dialogo).getByText('1 job will be copied')).toBeInTheDocument()
  })

  it('con la fecha vacía, "Copy" está deshabilitado', async () => {
    await renderApp()
    const dialogo = abrirDialogo('Mon')

    fireEvent.change(campoFecha(dialogo), { target: { value: '' } })

    expect(within(dialogo).getByRole('button', { name: 'Copy' })).toBeDisabled()
  })
})

describe('CopyDayDialog: cancelar', () => {
  it('escenario "Cancelar": "Cancel" cierra el diálogo y no se crea ninguna programación', async () => {
    await renderApp()
    const dialogo = abrirDialogo('Mon')

    fireEvent.click(within(dialogo).getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByRole('dialog', { name: 'Copy day' })).not.toBeInTheDocument()
    await sinPeticiones()
    expect(screen.getAllByRole('article')).toHaveLength(4)
  })

  it('Escape también cierra el diálogo sin crear nada', async () => {
    await renderApp()
    abrirDialogo('Mon')

    fireEvent.keyDown(document.body, { key: 'Escape' })

    expect(screen.queryByRole('dialog', { name: 'Copy day' })).not.toBeInTheDocument()
    await sinPeticiones()
    expect(screen.getAllByRole('article')).toHaveLength(4)
  })
})

describe('CopyDayDialog: copiar', () => {
  it('escenario "Copiar el viernes al lunes siguiente": al pasar de semana el lunes muestra las tres con sus horas y empleados, sin comentarios, y el viernes conserva el suyo', async () => {
    programarElViernes()
    await renderApp(7)
    const dialogo = abrirDialogo('Fri')
    expect(within(dialogo).getByText('3 jobs will be copied')).toBeInTheDocument()
    expect(campoFecha(dialogo)).toHaveValue('2026-11-07')

    copiarA(dialogo, LUNES_SIGUIENTE)

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Copy day' })).not.toBeInTheDocument())
    // Una sola petición de copia con las tres y un PATCH para quitar el único comentario.
    expect(peticiones.map((peticion) => peticion.metodo)).toEqual(['POST', 'PATCH'])
    expect(peticiones[1].cuerpo).toEqual({ scheduleComment: null })
    expect(peticiones[0]).toMatchObject({
      metodo: 'POST',
      ruta: '/v2/job-management/schedules/copy',
      cuerpo: { date: LUNES_SIGUIENTE },
    })
    expect((peticiones[0].cuerpo as { jobSchedulesIds: number[] }).jobSchedulesIds.slice().sort()).toEqual([10, 11, 12])
    // Las copias están fuera de la semana visible: el viernes sigue con las suyas.
    expect(tarjetasDelDia('Fri')).toHaveLength(3)
    expect(iconoComentario(tarjeta('Fri', 'J-1031'))).toHaveAttribute('aria-label', 'Comment: Revisar planos')

    fireEvent.click(screen.getByRole('button', { name: 'Next week' }))

    await waitFor(() => expect(tarjetasDelDia('Mon')).toHaveLength(3))
    const planos = tarjeta('Mon', 'J-1031')
    expect(planos).toHaveTextContent('08:00')
    expect(nombresEnTarjeta(planos)).toEqual(['Ana López'])
    expect(iconoComentario(planos)).toBeNull()
    const segunda = tarjeta('Mon', 'J-1030')
    expect(segunda).toHaveTextContent('09:00')
    expect(nombresEnTarjeta(segunda)).toEqual(['Luis Martínez', 'Carlos Ruiz'])
    expect(iconoComentario(segunda)).toBeNull()
    const tercera = tarjeta('Mon', 'J-1020')
    expect(tercera).toHaveTextContent('07:30')
    expect(nombresEnTarjeta(tercera)).toEqual([])
  })

  it('el diálogo se cierra al terminar y el día original conserva sus programaciones', async () => {
    await renderApp()
    const dialogo = abrirDialogo('Mon')

    fireEvent.click(within(dialogo).getByRole('button', { name: 'Copy' }))

    await waitFor(() => expect(tarjetasDelDia('Tue')).toHaveLength(3))
    expect(screen.queryByRole('dialog', { name: 'Copy day' })).not.toBeInTheDocument()
    expect(tarjetasDelDia('Mon')).toHaveLength(2)
  })

  it('"Copy" queda deshabilitado mientras se copia y no hay copias hasta que responde el servidor', async () => {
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
    const dialogo = abrirDialogo('Mon')

    fireEvent.click(within(dialogo).getByRole('button', { name: 'Copy' }))

    await waitFor(() => expect(within(dialogo).getByRole('button', { name: 'Copy' })).toBeDisabled())
    expect(tarjetasDelDia('Tue')).toHaveLength(1)

    liberar()

    await waitFor(() => expect(tarjetasDelDia('Tue')).toHaveLength(3))
  })

  it('escenario "Fallo al copiar un día": el servidor responde un error, no aparece ninguna copia y se avisa', async () => {
    programarElViernes()
    await renderApp(7)
    server.use(
      http.post('/v2/job-management/schedules/copy', () =>
        HttpResponse.json({ error: 'Fallo simulado del servidor' }, { status: 500 }),
      ),
    )
    const dialogo = abrirDialogo('Fri')

    copiarA(dialogo, LUNES)

    const aviso = await screen.findByRole('alert')
    expect(aviso).toHaveTextContent(/^Couldn't save the change\./)
    expect(tarjetasDelDia('Mon')).toHaveLength(2)
    expect(screen.getAllByRole('article')).toHaveLength(7)
    expect(screen.queryByRole('dialog', { name: 'Copy day' })).not.toBeInTheDocument()
  })

  it('un 422 también muestra el aviso "Couldn\'t save the change." y no crea copias', async () => {
    await renderApp()
    server.use(
      http.post('/v2/job-management/schedules/copy', () =>
        HttpResponse.json({ error: 'No existe la programación 1' }, { status: 422 }),
      ),
    )
    const dialogo = abrirDialogo('Mon')

    fireEvent.click(within(dialogo).getByRole('button', { name: 'Copy' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/^Couldn't save the change\./)
    expect(tarjetasDelDia('Tue')).toHaveLength(1)
  })
})

describe('CopyDayDialog: empleados que no se copian', () => {
  it('escenarios "Copiar con Luis ausente el viernes" y "Copiar con Pedro inactivo": la copia omite al ausente y al inactivo y conserva al resto', async () => {
    // Luis (5) es el ausente del lunes siguiente; Raúl Torres (9) está inactivo.
    programarElViernes([5, 8, 9])
    semilla.absences.push({
      employeeAbsencesId: 2,
      employeesId: 5,
      date: LUNES_SIGUIENTE,
      absenceType: 'Sick',
      absenceComment: null,
    })
    await renderApp(7)
    const dialogo = abrirDialogo('Fri')

    copiarA(dialogo, LUNES_SIGUIENTE)
    // El POST de la copia y el PATCH que quita el comentario.
    await waitFor(() => expect(peticiones.map((peticion) => peticion.metodo)).toEqual(['POST', 'PATCH']))
    fireEvent.click(screen.getByRole('button', { name: 'Next week' }))

    await waitFor(() => expect(tarjetasDelDia('Mon')).toHaveLength(3))
    expect(nombresEnTarjeta(tarjeta('Mon', 'J-1030'))).toEqual(['Carlos Ruiz'])
    expect(nombresEnTarjeta(tarjeta('Mon', 'J-1031'))).toEqual(['Ana López'])
  })
})

describe('CopyDayDialog: deshacer', () => {
  it('escenario "Deshacer la copia de un día": el martes deja de mostrar las tres copias y el lunes no cambia', async () => {
    semilla.schedules.push({
      jobSchedulesId: 10,
      jobsId: semilla.jobs[13].jobsId,
      date: LUNES,
      startTime: '10:00',
      employeesIds: [8],
      scheduleComment: null,
    })
    await renderApp(5)
    expect(tarjetasDelDia('Mon')).toHaveLength(3)
    const dialogo = abrirDialogo('Mon')

    fireEvent.click(within(dialogo).getByRole('button', { name: 'Copy' }))

    await waitFor(() => expect(tarjetasDelDia('Tue')).toHaveLength(4))
    expect(await screen.findByText('3 jobs copied to Tue, Nov 3')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))

    await waitFor(() => expect(tarjetasDelDia('Tue')).toHaveLength(1))
    expect(tarjetasDelDia('Tue')[0]).toHaveTextContent('J-1019')
    expect(tarjetasDelDia('Mon')).toHaveLength(3)
    // Una petición de borrado por cada copia.
    expect(peticiones.filter((peticion) => peticion.metodo === 'DELETE')).toHaveLength(3)
  })

  it('un solo atajo Ctrl+Z deshace toda la copia del día', async () => {
    await renderApp()
    const dialogo = abrirDialogo('Mon')
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Copy' }))
    await waitFor(() => expect(tarjetasDelDia('Tue')).toHaveLength(3))

    fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true })

    await waitFor(() => expect(tarjetasDelDia('Tue')).toHaveLength(1))
    expect(tarjetasDelDia('Mon')).toHaveLength(2)
  })
})

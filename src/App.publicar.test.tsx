// Tests de publicar días en la página completa (tarea 5.5 de `copy-schedules-and-filters`) con
// `msw/node`.
//
// Cubren de `specs/schedule-publishing/spec.md` los requisitos "Checkbox de publicación por día"
// (escenarios "Publicar el lunes", "Despublicar el lunes" y "Día sin programaciones", y que está
// disponible en escritorio, tablet y teléfono), "Quién y cuándo publicó" (escenario "Ayuda del
// lunes publicado") y "Respuesta inmediata al publicar" (escenarios "Fallo al publicar" y
// "Deshacer no afecta a la publicación").
//
// La fecha del sistema se fija en el martes 2026-11-03 a las 10:00. La semilla publica el lunes 2
// a las 16:05 UTC por "Demo User". Para los escenarios que parten de un lunes sin publicar, el
// test vacía `semilla.publishedDays` antes de montar la página.
import { QueryClientProvider } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { createQueryClient } from './api/queryClient'
import { createHandlers } from './mocks/handlers'
import { createSeed } from './mocks/seed'
import { simularAncho } from './test/viewport'

const NOMBRES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const RUTA_DIA = '/v2/job-management/published-days/:date'

const server = setupServer()

let semilla: ReturnType<typeof createSeed>
let client: QueryClient

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' })
})

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 3, 10, 0))
  semilla = createSeed(new Date(2026, 10, 3))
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

/** Monta la página con el ancho indicado y espera a que carguen las programaciones y los días publicados. */
async function renderApp(ancho = 1280, tarjetas = 4) {
  simularAncho(ancho)
  server.resetHandlers(...createHandlers(semilla))
  const vista = render(
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>,
  )
  await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(tarjetas))
  await waitFor(() => expect(client.getQueryState(['publishedDays', '2026-11-01', '2026-11-07'])?.status).toBe('success'))
  return vista
}

/** Columna del día con nombre abreviado `nombre` ("Mon"). */
function columnaDelDia(nombre: string): HTMLElement {
  const encabezado = screen.getByText(nombre).parentElement as HTMLElement
  return encabezado.parentElement as HTMLElement
}

/** Checkbox "Published" del día `nombre` en las disposiciones con las siete columnas. */
const publicado = (nombre: string) => within(columnaDelDia(nombre)).getByRole('checkbox', { name: 'Published' })

const encabezadoDe = (checkbox: HTMLElement) => (checkbox.closest('label') as HTMLElement).parentElement as HTMLElement

const tarjetasDelDia = (nombre: string) => within(columnaDelDia(nombre)).queryAllByRole('article')

const tarjeta = (nombre: string, texto: string) =>
  tarjetasDelDia(nombre).find((elemento) => elemento.textContent?.includes(texto))

/** Botones de la tira de días del teléfono. */
const diaDeLaTira = (nombre: string) =>
  screen
    .getAllByRole('button')
    .find((boton) => boton.tagName === 'BUTTON' && boton.hasAttribute('aria-pressed') && within(boton).queryByText(nombre, { exact: true })) as HTMLElement

describe('App: checkbox "Published" en cada día', () => {
  it('muestra un checkbox "Published" por cada uno de los siete días, y solo el lunes de la semilla marcado', async () => {
    await renderApp()

    expect(screen.getAllByRole('checkbox', { name: 'Published' })).toHaveLength(7)
    for (const nombre of NOMBRES) {
      if (nombre === 'Mon') expect(publicado(nombre)).toBeChecked()
      else expect(publicado(nombre)).not.toBeChecked()
    }
  })

  it('el lunes publicado no tiene aspecto de borrador y los demás días sí', async () => {
    await renderApp()

    expect(encabezadoDe(publicado('Mon'))).not.toHaveClass(/draft/)
    for (const nombre of NOMBRES.filter((dia) => dia !== 'Mon')) {
      expect(encabezadoDe(publicado(nombre))).toHaveClass(/draft/)
    }
  })

  it('escenario "Día sin programaciones": el miércoles no tiene tarjetas y muestra igualmente el checkbox', async () => {
    await renderApp()

    expect(tarjetasDelDia('Wed')).toHaveLength(0)
    expect(publicado('Wed')).toBeInTheDocument()
  })

  it('escenario "Publicar el lunes": al marcarlo queda marcado y al recargar la página sigue marcado', async () => {
    semilla.publishedDays = []
    const { unmount } = await renderApp()
    expect(publicado('Mon')).not.toBeChecked()

    fireEvent.click(publicado('Mon'))

    await waitFor(() => expect(publicado('Mon')).toBeChecked())
    expect(encabezadoDe(publicado('Mon'))).not.toHaveClass(/draft/)
    await waitFor(() => expect(client.isMutating()).toBe(0))
    expect(publicado('Mon')).toBeChecked()

    // Recargar: se desmonta la página y se vuelve a montar con una caché nueva, que consulta al servidor.
    unmount()
    client.clear()
    client = createQueryClient()
    client.setDefaultOptions({ queries: { retry: false } })
    render(
      <QueryClientProvider client={client}>
        <App />
      </QueryClientProvider>,
    )
    await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(4))
    await waitFor(() => expect(publicado('Mon')).toBeChecked())
    expect(publicado('Tue')).not.toBeChecked()
  })

  it('al publicar el lunes el servidor recibe PUT con su fecha y la ayuda lleva el nombre del usuario de la sesión', async () => {
    semilla.publishedDays = []
    const peticiones: { metodo: string; ruta: string }[] = []
    await renderApp()
    server.use(
      http.put(RUTA_DIA, ({ request }) => {
        peticiones.push({ metodo: request.method, ruta: new URL(request.url).pathname })
        return undefined
      }),
    )

    fireEvent.click(publicado('Mon'))

    await waitFor(() => expect(peticiones).toEqual([{ metodo: 'PUT', ruta: '/v2/job-management/published-days/2026-11-02' }]))
    await waitFor(() => expect(publicado('Mon').closest('label')).toHaveAttribute('title', expect.stringMatching(/by Demo User$/)))
  })

  it('el checkbox se marca antes de que responda el servidor', async () => {
    semilla.publishedDays = []
    await renderApp()
    let liberar!: () => void
    const pausa = new Promise<void>((resolve) => {
      liberar = resolve
    })
    server.use(
      http.put(RUTA_DIA, async () => {
        await pausa
      }),
    )

    fireEvent.click(publicado('Mon'))

    await waitFor(() => expect(publicado('Mon')).toBeChecked())
    expect(client.isMutating()).toBe(1)
    liberar()
    await waitFor(() => expect(client.isMutating()).toBe(0))
    expect(publicado('Mon')).toBeChecked()
  })

  it('escenario "Despublicar el lunes": al desmarcarlo queda desmarcado y con aspecto de borrador, también tras refrescar del servidor', async () => {
    await renderApp()
    expect(publicado('Mon')).toBeChecked()

    fireEvent.click(publicado('Mon'))

    await waitFor(() => expect(publicado('Mon')).not.toBeChecked())
    expect(encabezadoDe(publicado('Mon'))).toHaveClass(/draft/)
    await waitFor(() => expect(client.isMutating()).toBe(0))
    await client.invalidateQueries({ queryKey: ['publishedDays'] })
    expect(publicado('Mon')).not.toBeChecked()
    expect(encabezadoDe(publicado('Mon'))).toHaveClass(/draft/)
  })

  it('despublicar el lunes no cambia sus programaciones', async () => {
    await renderApp()

    fireEvent.click(publicado('Mon'))

    await waitFor(() => expect(publicado('Mon')).not.toBeChecked())
    await waitFor(() => expect(client.isMutating()).toBe(0))
    expect(tarjetasDelDia('Mon')).toHaveLength(2)
    expect(screen.getAllByRole('article')).toHaveLength(4)
  })

  it('publicar y despublicar no piden confirmación ni muestran el aviso "Undo"', async () => {
    await renderApp()

    fireEvent.click(publicado('Tue'))
    await waitFor(() => expect(publicado('Tue')).toBeChecked())
    fireEvent.click(publicado('Mon'))
    await waitFor(() => expect(publicado('Mon')).not.toBeChecked())
    await waitFor(() => expect(client.isMutating()).toBe(0))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument()
  })

  it('al pasar a otra semana consulta sus días publicados: la semana siguiente no tiene ninguno marcado', async () => {
    await renderApp()

    fireEvent.click(screen.getByRole('button', { name: 'Next week' }))

    await waitFor(() => expect(client.getQueryState(['publishedDays', '2026-11-08', '2026-11-14'])?.status).toBe('success'))
    for (const checkbox of screen.getAllByRole('checkbox', { name: 'Published' })) expect(checkbox).not.toBeChecked()
    await waitFor(() => expect(encabezadoDe(screen.getAllByRole('checkbox', { name: 'Published' })[0])).toHaveClass(/draft/))
  })
})

describe('App: ayuda de "Published"', () => {
  it('escenario "Ayuda del lunes publicado": dice "Published Nov 2, HH:mm by Demo User" en hora local', async () => {
    await renderApp()
    const momento = new Date('2026-11-02T16:05:00Z')
    const hora = `${String(momento.getHours()).padStart(2, '0')}:${String(momento.getMinutes()).padStart(2, '0')}`

    expect(publicado('Mon').closest('label')).toHaveAttribute('title', `Published Nov 2, ${hora} by Demo User`)
  })

  it('los días sin publicar no tienen ayuda', async () => {
    await renderApp()

    for (const nombre of NOMBRES.filter((dia) => dia !== 'Mon')) {
      expect(publicado(nombre).closest('label')).not.toHaveAttribute('title')
    }
  })

  it('al despublicar el lunes su ayuda desaparece', async () => {
    await renderApp()

    fireEvent.click(publicado('Mon'))

    await waitFor(() => expect(publicado('Mon').closest('label')).not.toHaveAttribute('title'))
  })
})

describe('App: errores y deshacer al publicar', () => {
  it('escenario "Fallo al publicar": con un 500 el lunes vuelve a quedar desmarcado y el aviso empieza por "Couldn\'t save the change."', async () => {
    semilla.publishedDays = []
    await renderApp()
    server.use(http.put(RUTA_DIA, () => HttpResponse.json({ error: 'Fallo simulado del servidor' }, { status: 500 })))

    fireEvent.click(publicado('Mon'))

    const aviso = await screen.findByRole('alert')
    expect(aviso.textContent?.startsWith("Couldn't save the change.")).toBe(true)
    expect(aviso).toHaveTextContent('Fallo simulado del servidor')
    await waitFor(() => expect(publicado('Mon')).not.toBeChecked())
    expect(encabezadoDe(publicado('Mon'))).toHaveClass(/draft/)
  })

  it('con una caída de red al publicar también vuelve a quedar desmarcado y avisa', async () => {
    semilla.publishedDays = []
    await renderApp()
    server.use(http.put(RUTA_DIA, () => HttpResponse.error()))

    fireEvent.click(publicado('Mon'))

    const aviso = await screen.findByRole('alert')
    expect(aviso.textContent?.startsWith("Couldn't save the change.")).toBe(true)
    await waitFor(() => expect(publicado('Mon')).not.toBeChecked())
  })

  it('con un 500 al despublicar el lunes vuelve a quedar marcado y avisa', async () => {
    await renderApp()
    server.use(http.delete(RUTA_DIA, () => HttpResponse.json({ error: 'Fallo simulado del servidor' }, { status: 500 })))

    fireEvent.click(publicado('Mon'))

    const aviso = await screen.findByRole('alert')
    expect(aviso.textContent?.startsWith("Couldn't save the change.")).toBe(true)
    await waitFor(() => expect(publicado('Mon')).toBeChecked())
    expect(encabezadoDe(publicado('Mon'))).not.toHaveClass(/draft/)
  })

  it('escenario "Deshacer no afecta a la publicación": mover una programación, publicar el lunes y Ctrl+Z deshace el movimiento y el lunes sigue publicado', async () => {
    semilla.publishedDays = []
    await renderApp()
    // Se mueve la programación de las 07:00 del lunes al jueves, desde el detalle.
    fireEvent.click(tarjeta('Mon', '07:00') as HTMLElement)
    const detalle = screen.getByRole('dialog', { name: 'J-1024 Pintar oficina' })
    fireEvent.change(within(detalle).getByRole('combobox', { name: 'Move to' }), { target: { value: '2026-11-05' } })
    fireEvent.click(within(detalle).getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(tarjeta('Thu', 'J-1024')).toBeDefined())
    await waitFor(() => expect(client.isMutating()).toBe(0))
    // Se publica el lunes.
    fireEvent.click(publicado('Mon'))
    await waitFor(() => expect(publicado('Mon')).toBeChecked())
    await waitFor(() => expect(client.isMutating()).toBe(0))

    fireEvent.keyDown(window, { key: 'z', ctrlKey: true })

    await waitFor(() => expect(tarjeta('Thu', 'J-1024')).toBeUndefined())
    expect(tarjetasDelDia('Mon')).toHaveLength(2)
    await waitFor(() => expect(client.isMutating()).toBe(0))
    expect(publicado('Mon')).toBeChecked()
    expect(encabezadoDe(publicado('Mon'))).not.toHaveClass(/draft/)
  })

  it('Ctrl+Z con solo una publicación hecha no la deshace', async () => {
    semilla.publishedDays = []
    await renderApp()
    fireEvent.click(publicado('Mon'))
    await waitFor(() => expect(publicado('Mon')).toBeChecked())
    await waitFor(() => expect(client.isMutating()).toBe(0))

    fireEvent.keyDown(window, { key: 'z', ctrlKey: true })

    await waitFor(() => expect(client.isMutating()).toBe(0))
    expect(publicado('Mon')).toBeChecked()
    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument()
  })
})

describe('App: el checkbox "Published" está en las tres disposiciones', () => {
  it('escritorio (1280 px): siete checkboxes, uno por columna', async () => {
    await renderApp(1280)

    expect(screen.getAllByRole('checkbox', { name: 'Published' })).toHaveLength(7)
  })

  it('tablet vertical (800 px): siete checkboxes y el lunes se publica y despublica', async () => {
    semilla.publishedDays = []
    await renderApp(800)
    expect(screen.getAllByRole('checkbox', { name: 'Published' })).toHaveLength(7)

    fireEvent.click(publicado('Mon'))
    await waitFor(() => expect(publicado('Mon')).toBeChecked())
    await waitFor(() => expect(client.isMutating()).toBe(0))
    fireEvent.click(publicado('Mon'))

    await waitFor(() => expect(publicado('Mon')).not.toBeChecked())
  })

  it('tablet horizontal (1100 px): siete checkboxes con el lunes de la semilla marcado', async () => {
    await renderApp(1100)

    expect(screen.getAllByRole('checkbox', { name: 'Published' })).toHaveLength(7)
    expect(publicado('Mon')).toBeChecked()
  })

  it('teléfono (390 px): el día visible, el martes, muestra su checkbox desmarcado y se publica', async () => {
    await renderApp(390, 1)
    const checkbox = () => screen.getByRole('checkbox', { name: 'Published' })
    expect(screen.getAllByRole('checkbox', { name: 'Published' })).toHaveLength(1)
    expect(checkbox()).not.toBeChecked()
    expect(encabezadoDe(checkbox())).toHaveClass(/draft/)

    fireEvent.click(checkbox())

    await waitFor(() => expect(checkbox()).toBeChecked())
    expect(encabezadoDe(checkbox())).not.toHaveClass(/draft/)
    await waitFor(() => expect(client.isMutating()).toBe(0))
  })

  it('teléfono (390 px): al tocar el lunes se ve marcado con su ayuda, y al tocar el miércoles (sin programaciones) se ve el checkbox desmarcado', async () => {
    await renderApp(390, 1)

    fireEvent.click(diaDeLaTira('Mon'))

    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Published' })).toBeChecked())
    expect(screen.getByRole('checkbox', { name: 'Published' }).closest('label')).toHaveAttribute(
      'title',
      expect.stringMatching(/^Published Nov 2, \d{2}:\d{2} by Demo User$/),
    )

    fireEvent.click(diaDeLaTira('Wed'))

    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Published' }).closest('label')).not.toHaveAttribute('title'))
    expect(screen.getByRole('checkbox', { name: 'Published' })).not.toBeChecked()
    expect(screen.queryAllByRole('article')).toHaveLength(0)
  })

  it('teléfono (390 px): despublicar el lunes lo deja desmarcado y con aspecto de borrador', async () => {
    await renderApp(390, 1)
    fireEvent.click(diaDeLaTira('Mon'))
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Published' })).toBeChecked())

    fireEvent.click(screen.getByRole('checkbox', { name: 'Published' }))

    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Published' })).not.toBeChecked())
    expect(encabezadoDe(screen.getByRole('checkbox', { name: 'Published' }))).toHaveClass(/draft/)
  })

  it('teléfono (390 px): un fallo al publicar deja el checkbox desmarcado y avisa', async () => {
    await renderApp(390, 1)
    server.use(http.put(RUTA_DIA, () => HttpResponse.json({ error: 'Fallo simulado del servidor' }, { status: 500 })))

    fireEvent.click(screen.getByRole('checkbox', { name: 'Published' }))

    const aviso = await screen.findByRole('alert')
    expect(aviso.textContent?.startsWith("Couldn't save the change.")).toBe(true)
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Published' })).not.toBeChecked())
  })
})

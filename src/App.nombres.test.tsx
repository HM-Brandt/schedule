// Tests en la página del switch "Full names" y del fin de semana reducido (cambio
// `full-names-and-copy-absences`, requisitos de `specs/weekly-schedule-board/spec.md`).
//
// jsdom no calcula tamaños: se comprueba la variable `--columns` del tablero; los anchos reales,
// en `e2e/nombres-completos.spec.ts`. La fecha del sistema se fija en el martes 2026-11-03. La
// semilla programa el lunes dos "J-1024" (Ana López y Luis Martínez; Ana), el martes una
// "J-1019" (Carlos Ruiz) y el jueves una "J-1029" sin empleados. El fin de semana está vacío.
import { QueryClientProvider } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { createQueryClient } from './api/queryClient'
import { createHandlers } from './mocks/handlers'
import { createSeed } from './mocks/seed'
import { simularAncho } from './test/viewport'

const NORMAL = 'minmax(0, 1fr)'
const SIETE_IGUALES = Array(7).fill(NORMAL).join(' ')
const FIN_DE_SEMANA_REDUCIDO = ['80px', ...Array(5).fill(NORMAL), '80px'].join(' ')

const server = setupServer()
let client: QueryClient

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' })
})

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 3, 10, 0))
  server.resetHandlers(...createHandlers(createSeed(new Date(2026, 10, 3))))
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

/** Renderiza la página con el ancho `ancho` y espera las tarjetas y los empleados. */
async function renderApp(ancho = 1280) {
  simularAncho(ancho)
  const vista = render(
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>,
  )
  await waitFor(() => expect(screen.getAllByRole('article').length).toBeGreaterThan(0))
  await waitFor(() => expect(empleadosDeLaPrimera().length).toBeGreaterThan(0))
  return vista
}

const interruptor = () => screen.getByRole('switch', { name: 'Full names' })
const sinInterruptor = () => expect(screen.queryByRole('switch', { name: 'Full names' })).not.toBeInTheDocument()

/** Textos de los empleados de la primera tarjeta: la del lunes a las 07:00 o, en teléfono, la de hoy. */
const empleadosDeLaPrimera = () =>
  Array.from(
    screen.getAllByRole('article')[0].querySelectorAll('span[title]:not([aria-label^="Comment:"])'),
  ).map((elemento) => elemento.textContent)

const columnas = () =>
  (screen.getByText('Sun').parentElement?.parentElement?.parentElement as HTMLElement).style.getPropertyValue('--columns')

describe('App: switch "Full names"', () => {
  it('escenario "Vista por defecto": está activado, las tarjetas muestran nombres completos y el fin de semana vacío se reduce', async () => {
    await renderApp()

    expect(interruptor()).toBeChecked()
    expect(empleadosDeLaPrimera()).toEqual(['Ana López', 'Luis Martínez'])
    expect(columnas()).toBe(FIN_DE_SEMANA_REDUCIDO)
  })

  it('escenario "Desactivar el switch": iniciales y siete columnas iguales, y al activarlo vuelve', async () => {
    await renderApp()

    fireEvent.click(interruptor())

    expect(interruptor()).not.toBeChecked()
    expect(empleadosDeLaPrimera()).toEqual(['AL', 'LM'])
    expect(columnas()).toBe(SIETE_IGUALES)

    fireEvent.click(interruptor())

    expect(interruptor()).toBeChecked()
    expect(empleadosDeLaPrimera()).toEqual(['Ana López', 'Luis Martínez'])
    expect(columnas()).toBe(FIN_DE_SEMANA_REDUCIDO)
  })

  it('escenario "Cambiar de semana": desactivado sigue desactivado en la siguiente y al volver', async () => {
    await renderApp()
    fireEvent.click(interruptor())

    fireEvent.click(screen.getByRole('button', { name: 'Next week' }))

    expect(interruptor()).not.toBeChecked()
    expect(columnas()).toBe(SIETE_IGUALES)

    fireEvent.click(screen.getByRole('button', { name: 'Previous week' }))

    await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(4))
    expect(interruptor()).not.toBeChecked()
    expect(empleadosDeLaPrimera()).toEqual(['AL', 'LM'])
  })

  it('no se guarda: al abrir de nuevo la aplicación vuelve activado', async () => {
    const { unmount } = await renderApp()
    fireEvent.click(interruptor())
    unmount()

    await renderApp()

    expect(interruptor()).toBeChecked()
  })

  it.each([640, 800, 1023, 1024, 1180])('a %d px se muestra el switch, activado, con nombres completos', async (ancho) => {
    await renderApp(ancho)

    expect(interruptor()).toBeChecked()
    expect(empleadosDeLaPrimera()).toEqual(['Ana López', 'Luis Martínez'])
  })

  it.each([390, 639])('escenario "Teléfono": a %d px no hay switch y las tarjetas muestran iniciales y el contador', async (ancho) => {
    await renderApp(ancho)

    sinInterruptor()
    // El teléfono muestra solo el día de hoy (martes), con Carlos Ruiz.
    expect(empleadosDeLaPrimera()).toEqual(['CR'])
    expect(within(screen.getAllByRole('article')[0]).getByLabelText('1 employee')).toHaveTextContent('1')
  })

  it('al estrechar la ventana a teléfono desaparece el switch y vuelven las iniciales', async () => {
    await renderApp()

    act(() => simularAncho(390))

    sinInterruptor()
    await waitFor(() => expect(empleadosDeLaPrimera()).toEqual(['CR']))
  })
})

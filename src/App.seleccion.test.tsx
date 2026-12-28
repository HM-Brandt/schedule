// Tests de la selección de un empleado en la página completa, con `msw/node`: click en su card del
// panel "Employees" para resaltar sus trabajos de la semana.
//
// La selección se quita cuando empieza cualquier mutación y se mantiene al cambiar de semana, de
// filtro de día, al abrir un detalle sin editar o cuando termina una mutación que ya estaba en
// curso al seleccionar.
//
// La fecha del sistema se fija en el martes 2026-11-03 a las 10:00. La semilla programa:
// - lunes 2: "J-1024" (id 1, 07:00) con Ana López (3) y Luis Martínez (5), y (id 2, 08:00) con Ana;
// - martes 3: "J-1019" (id 3) con Carlos Ruiz (8);
// - jueves 5: "J-1029" (id 4) sin empleados.
// El lunes está publicado y Sofía Romero (7) está de vacaciones el miércoles 4.
//
// Los arrastres se manejan con las acciones del gestor real de @dnd-kit (ver `src/test/dnd.ts`):
// al proveedor de arrastre de la app solo se le añade el componente que captura el gestor.
import { QueryClientProvider } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { delay, http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import type { ComponentProps } from 'react'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { createQueryClient } from './api/queryClient'
import styles from './board/ScheduleCard/ScheduleCard.module.css'
import { createHandlers } from './mocks/handlers'
import { createSeed } from './mocks/seed'
import { arrastrar, empezarArrastre, gestorActual, simularApisDeArrastre, soltarSobre } from './test/dnd'
import { simularAncho } from './test/viewport'

vi.mock('./dnd/ScheduleDndProvider', async (importOriginal) => {
  const original = await importOriginal<typeof import('./dnd/ScheduleDndProvider')>()
  const { CapturadorDelGestor } = await import('./test/dnd')
  return {
    ...original,
    ScheduleDndProvider: ({ children, ...props }: ComponentProps<typeof original.ScheduleDndProvider>) => (
      <original.ScheduleDndProvider {...props}>
        <CapturadorDelGestor />
        {children}
      </original.ScheduleDndProvider>
    ),
  }
})

simularApisDeArrastre()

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

async function renderApp(ancho = 1280, tarjetas = 4) {
  simularAncho(ancho)
  // Las escrituras tardan un poco, como con un servidor real: una respuesta en el mismo ciclo de
  // eventos termina antes de que React llegue a ver la mutación en curso.
  server.resetHandlers(
    http.all('*', async ({ request }) => {
      if (request.method !== 'GET') await delay(30)
    }),
    ...createHandlers(semilla),
  )
  render(
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>,
  )
  await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(tarjetas))
  await waitFor(() => expect(client.isFetching()).toBe(0))
}

const columnaDelDia = (nombre: string) =>
  screen.getAllByText(nombre).find((texto) => !texto.closest('button, [role="img"]'))!.parentElement!
    .parentElement as HTMLElement

const tarjetasDelDia = (nombre: string) => within(columnaDelDia(nombre)).queryAllByRole('article')

// En teléfono el panel inferior también tiene un `h2` "Employees": el del panel es el último.
const panel = () => screen.getAllByRole('heading', { level: 2, name: 'Employees' }).at(-1)!.closest('section') as HTMLElement

/** Card del panel "Employees" del empleado `nombre`. */
const card = (nombre: string) => within(panel()).getByText(nombre).closest('li') as HTMLElement

/** Cards del panel marcadas como seleccionadas. */
const seleccionadas = () => Array.from(document.querySelectorAll('li[aria-current]'))

/** Chips de `nombre` en las tarjetas del tablero. */
const chips = (nombre: string) =>
  screen.queryAllByRole('article').flatMap((tarjeta) => within(tarjeta).queryAllByTitle(nombre))

/** Selecciona a Ana y comprueba el resaltado. */
function seleccionarAna() {
  fireEvent.click(card('Ana López'))
  expect(card('Ana López')).toHaveAttribute('aria-current', 'true')
}

function esperarSinSeleccion() {
  expect(seleccionadas()).toHaveLength(0)
  for (const chip of document.querySelectorAll('article span[title]')) {
    expect(chip).not.toHaveClass(styles.selected)
    expect(chip).not.toHaveClass(styles.dimmed)
  }
}

/** Espera a que no queden mutaciones ni recargas. */
const enReposo = () => waitFor(() => expect(client.isMutating() + client.isFetching()).toBe(0))

/** Retiene la respuesta de publicar un día hasta que se llame a la función devuelta. */
function retenerPublicacion(status = 200) {
  let liberar!: () => void
  const retenida = new Promise<void>((resolve) => {
    liberar = resolve
  })
  server.use(
    http.put(RUTA_DIA, async ({ params }) => {
      await retenida
      if (status !== 200) return HttpResponse.json({ error: 'Fallo simulado' }, { status })
      return HttpResponse.json({ date: params.date, publishedAt: '2026-11-03T16:00:00Z', publishedBy: 'Demo User' })
    }),
  )
  return liberar
}

const publicado = (nombre: string) => within(columnaDelDia(nombre)).getByRole('checkbox', { name: 'Published' })

describe('App: selección de un empleado', () => {
  describe('seleccionar y deseleccionar', () => {
    it('al abrir no hay ningún seleccionado ni chips resaltados o en gris', async () => {
      await renderApp()

      esperarSinSeleccion()
    })

    it('al hacer click en la card se resaltan sus chips y los demás empleados quedan en gris', async () => {
      await renderApp()

      seleccionarAna()

      expect(styles.selected).toBeTruthy()
      expect(chips('Ana López')).toHaveLength(2)
      for (const chip of chips('Ana López')) {
        expect(chip).toHaveClass(styles.selected)
        expect(chip).not.toHaveClass(styles.dimmed)
      }
      for (const chip of [...chips('Luis Martínez'), ...chips('Carlos Ruiz')]) {
        expect(chip).toHaveClass(styles.dimmed)
        expect(chip).not.toHaveClass(styles.selected)
      }
    })

    it('el click en otra card cambia la selección: solo hay uno a la vez', async () => {
      await renderApp()
      seleccionarAna()

      fireEvent.click(card('Carlos Ruiz'))

      expect(seleccionadas()).toEqual([card('Carlos Ruiz')])
      expect(chips('Carlos Ruiz')[0]).toHaveClass(styles.selected)
      for (const chip of chips('Ana López')) expect(chip).toHaveClass(styles.dimmed)
    })

    it('el segundo click en la misma card deselecciona y quita las clases', async () => {
      await renderApp()
      seleccionarAna()

      fireEvent.click(card('Ana López'))

      esperarSinSeleccion()
    })

    it('un empleado sin trabajos en la semana deja todos los chips en gris', async () => {
      await renderApp()

      fireEvent.click(card('Elena Díaz'))

      for (const nombre of ['Ana López', 'Luis Martínez', 'Carlos Ruiz']) {
        for (const chip of chips(nombre)) expect(chip).toHaveClass(styles.dimmed)
      }
    })

    it.each([
      ['Enter', 'Enter'],
      [' ', 'Space'],
    ])('la tecla "%s" en la card inicia el arrastre y no la selecciona', async (key, code) => {
      await renderApp()
      const ana = card('Ana López')
      await waitFor(() => expect(ana).toHaveAttribute('aria-disabled', 'false'))

      ana.focus()
      fireEvent.keyDown(ana, { key, code })

      await waitFor(() => expect(gestorActual().dragOperation.status.dragging).toBe(true))
      expect(gestorActual().dragOperation.source?.id).toBe('employee-3')
      esperarSinSeleccion()
      await act(async () => {
        gestorActual().actions.stop({ canceled: true })
      })
      await waitFor(() => expect(gestorActual().dragOperation.status.idle).toBe(true))
      esperarSinSeleccion()
    })
  })

  describe('cambios que mantienen la selección', () => {
    it('cambiar de semana y volver: sigue seleccionado y resaltado', async () => {
      await renderApp()
      seleccionarAna()

      fireEvent.click(screen.getByRole('button', { name: 'Next week' }))
      await waitFor(() => expect(screen.queryAllByRole('article')).toHaveLength(0))
      await enReposo()
      expect(seleccionadas()).toEqual([card('Ana López')])

      fireEvent.click(screen.getByRole('button', { name: 'Today' }))
      await waitFor(() => expect(chips('Ana López')).toHaveLength(2))
      for (const chip of chips('Ana López')) expect(chip).toHaveClass(styles.selected)
    })

    it('cambiar el filtro de día, aunque oculte su card, mantiene el resaltado del tablero', async () => {
      await renderApp()
      seleccionarAna()
      const lunes = within(panel()).getByRole('button', { name: /^Mon: \d+ unassigned$/ })

      fireEvent.click(lunes)

      expect(within(panel()).queryByText('Ana López')).not.toBeInTheDocument()
      for (const chip of chips('Ana López')) expect(chip).toHaveClass(styles.selected)

      fireEvent.click(lunes)

      expect(seleccionadas()).toEqual([card('Ana López')])
    })

    it('abrir un detalle y cerrarlo sin editar, aun pasando por sus campos, mantiene la selección', async () => {
      await renderApp()
      seleccionarAna()

      fireEvent.click(tarjetasDelDia('Mon')[0])
      const detalle = screen.getByRole('dialog', { name: /J-1024/ })
      fireEvent.blur(within(detalle).getByLabelText('Comment'))
      fireEvent.blur(within(detalle).getByLabelText('Start time'))
      fireEvent.click(within(detalle).getByRole('button', { name: 'Close' }))

      expect(client.isMutating()).toBe(0)
      expect(seleccionadas()).toEqual([card('Ana López')])
    })

    it.each([
      ['termina bien', 200],
      ['falla con 500', 500],
    ])('con una mutación en curso se puede seleccionar y, cuando %s, sigue seleccionado', async (_caso, status) => {
      await renderApp()
      const liberar = retenerPublicacion(status)
      fireEvent.click(publicado('Tue'))
      await waitFor(() => expect(client.isMutating()).toBe(1))

      seleccionarAna()
      expect(client.isMutating()).toBe(1)
      await act(async () => {
        liberar()
      })
      await enReposo()

      expect(seleccionadas()).toEqual([card('Ana López')])
      for (const chip of chips('Ana López')) expect(chip).toHaveClass(styles.selected)
    })

    it('una segunda mutación que empieza con otra en curso sí deselecciona', async () => {
      await renderApp()
      const liberar = retenerPublicacion()
      fireEvent.click(publicado('Tue'))
      await waitFor(() => expect(client.isMutating()).toBe(1))
      seleccionarAna()

      fireEvent.click(publicado('Thu'))

      await waitFor(() => expect(seleccionadas()).toHaveLength(0))
      await act(async () => {
        liberar()
      })
      await enReposo()
    })

    it('soltar un arrastre donde no hace nada no cambia la selección', async () => {
      await renderApp()
      seleccionarAna()

      await arrastrar('employee-6', null)

      expect(client.isMutating()).toBe(0)
      expect(seleccionadas()).toEqual([card('Ana López')])
    })
  })

  describe('cualquier mutación deselecciona', () => {
    /** Selecciona a Ana, hace `accion` y espera a que la selección desaparezca. */
    async function comprobarQueDeselecciona(accion: () => unknown) {
      seleccionarAna()

      await accion()

      await waitFor(() => expect(seleccionadas()).toHaveLength(0))
      await enReposo()
      esperarSinSeleccion()
    }

    it.each([
      ['asignar un empleado', 'employee-6', 'card-4', false],
      ['asignar al propio seleccionado', 'employee-3', 'card-4', false],
      ['pasar un empleado de una tarjeta a otra', 'employee-5-in-1', 'card-4', false],
      ['retirar un empleado de una tarjeta', 'employee-3-in-1', null, false],
      ['mover una tarjeta a otro día', 'schedule-3', 'day-2026-11-04', false],
      ['copiar una tarjeta con Alt', 'schedule-3', 'day-2026-11-04', true],
      ['quitar una tarjeta arrastrándola al catálogo', 'schedule-3', 'catalog', false],
      ['programar un trabajo del catálogo', 'job-14', 'day-2026-11-04', false],
    ])('%s', async (_caso, origen, destino, altKey) => {
      await renderApp()

      await comprobarQueDeselecciona(() => arrastrar(origen, destino, { altKey }))
    })

    it('marcar una ausencia: al guardar, no al abrir el diálogo', async () => {
      await renderApp()
      seleccionarAna()
      await empezarArrastre('employee-6')
      await soltarSobre('absences-2026-11-04')
      const dialogo = screen.getByRole('dialog', { name: 'Mark absence' })
      expect(seleccionadas()).toHaveLength(1)

      fireEvent.click(within(dialogo).getByRole('button', { name: 'Save' }))

      await waitFor(() => expect(seleccionadas()).toHaveLength(0))
      await enReposo()
    })

    it('quitar una ausencia', async () => {
      await renderApp()

      await comprobarQueDeselecciona(() => arrastrar('absence-1', null))
    })

    it.each([
      ['publicar un día', 'Tue'],
      ['despublicar un día', 'Mon'],
    ])('%s', async (_caso, dia) => {
      await renderApp()

      await comprobarQueDeselecciona(() => fireEvent.click(publicado(dia)))
    })

    it('publicar con error 422: deselecciona, se revierte el checkbox y no vuelve la selección', async () => {
      await renderApp()
      const liberar = retenerPublicacion(422)
      seleccionarAna()
      fireEvent.click(publicado('Tue'))
      await waitFor(() => expect(seleccionadas()).toHaveLength(0))

      await act(async () => {
        liberar()
      })
      await enReposo()

      expect(publicado('Tue')).not.toBeChecked()
      esperarSinSeleccion()
    })

    it('copiar un día completo', async () => {
      await renderApp()

      await comprobarQueDeselecciona(() => {
        fireEvent.click(within(columnaDelDia('Mon')).getByRole('button', { name: /copy/i }))
        const dialogo = screen.getByRole('dialog', { name: 'Copy day' })
        fireEvent.click(within(dialogo).getByRole('button', { name: 'Copy' }))
      })
    })

    it.each([
      [
        'editar el comentario',
        (detalle: HTMLElement) => {
          const comentario = within(detalle).getByLabelText('Comment')
          fireEvent.change(comentario, { target: { value: 'Llevar andamio' } })
          fireEvent.blur(comentario)
        },
      ],
      [
        'editar la hora de inicio',
        (detalle: HTMLElement) => {
          const hora = within(detalle).getByLabelText('Start time')
          fireEvent.change(hora, { target: { value: '11:00' } })
          fireEvent.blur(hora)
        },
      ],
      [
        'quitar un empleado',
        (detalle: HTMLElement) => fireEvent.click(within(detalle).getByRole('button', { name: 'Remove Ana López' })),
      ],
      [
        'mover con "Move to"',
        (detalle: HTMLElement) =>
          fireEvent.change(within(detalle).getByLabelText('Move to'), { target: { value: '2026-11-04' } }),
      ],
      [
        'copiar con "Copy to"',
        (detalle: HTMLElement) => fireEvent.click(within(detalle).getByRole('button', { name: 'Copy' })),
      ],
      [
        'quitar el trabajo',
        (detalle: HTMLElement) => fireEvent.click(within(detalle).getByRole('button', { name: 'Remove' })),
      ],
    ])('en el detalle, %s', async (_caso, editar) => {
      await renderApp()
      // El detalle se abre antes de seleccionar: un click fuera de él lo cerraría.
      seleccionarAna()
      fireEvent.click(tarjetasDelDia('Mon')[0])
      expect(seleccionadas()).toHaveLength(1)

      editar(screen.getByRole('dialog', { name: /J-1024/ }))

      await waitFor(() => expect(seleccionadas()).toHaveLength(0))
      await enReposo()
      esperarSinSeleccion()
    })

    it.each([
      ['con el botón "Undo"', () => fireEvent.click(screen.getByRole('button', { name: 'Undo' }))],
      ['con Ctrl+Z', () => fireEvent.keyDown(window, { key: 'z', ctrlKey: true })],
    ])('deshacer %s', async (_caso, deshacer) => {
      await renderApp()
      await arrastrar('employee-6', 'card-4')
      await screen.findByRole('button', { name: 'Undo' })
      await enReposo()

      await comprobarQueDeselecciona(deshacer)

      expect(chips('Elena Díaz')).toHaveLength(0)
    })

    it('tras deseleccionarse por una mutación se puede volver a seleccionar', async () => {
      await renderApp()
      await comprobarQueDeselecciona(() => arrastrar('employee-6', 'card-4'))

      seleccionarAna()

      expect(chips('Elena Díaz')[0]).toHaveClass(styles.dimmed)
    })
  })

  describe('con "Full names" desactivado', () => {
    it('el seleccionado oculto en el "+N" aparece resaltado y el "+N" lo descuenta', async () => {
      semilla.schedules[0].employeesIds = [1, 2, 4, 6, 3, 5]
      await renderApp()
      fireEvent.click(screen.getByRole('switch', { name: 'Full names' }))
      const tarjeta = tarjetasDelDia('Mon')[0]
      expect(within(tarjeta).getByText('+2')).toHaveAttribute('title', 'Ana López, Luis Martínez')

      seleccionarAna()

      expect(within(tarjeta).getByTitle('Ana López')).toHaveClass(styles.selected)
      expect(within(tarjeta).getByText('+1')).toHaveAttribute('title', 'Luis Martínez')

      fireEvent.click(card('Ana López'))

      expect(within(tarjeta).getByText('+2')).toBeInTheDocument()
      expect(within(tarjeta).queryByTitle('Ana López')).not.toBeInTheDocument()
    })
  })

  describe('tablet (1100 px)', () => {
    it('el cajón "Employees" sigue abierto al seleccionar y al cerrarlo se mantiene la selección', async () => {
      await renderApp(1100)
      fireEvent.click(screen.getByRole('button', { name: 'Employees' }))

      seleccionarAna()
      const cajon = screen.getByRole('dialog', { name: 'Employees' })
      fireEvent.click(within(cajon).getByRole('button', { name: 'Close' }))

      expect(screen.queryByRole('dialog', { name: 'Employees' })).not.toBeInTheDocument()
      for (const chip of chips('Ana López')) expect(chip).toHaveClass(styles.selected)
      expect(chips('Carlos Ruiz')[0]).toHaveClass(styles.dimmed)

      fireEvent.click(screen.getByRole('button', { name: 'Employees' }))
      expect(seleccionadas()).toEqual([card('Ana López')])
    })
  })

  describe('teléfono (390 px)', () => {
    const abrirEmpleados = () => fireEvent.click(screen.getByRole('button', { name: 'Employees' }))
    const cerrarPanel = () =>
      fireEvent.click(within(screen.getByRole('dialog', { name: 'Employees' })).getByRole('button', { name: 'Done' }))
    const irAlDia = (nombre: RegExp) => fireEvent.click(screen.getByRole('button', { name: nombre }))

    it('resalta en el día visible y también al cambiar de día', async () => {
      await renderApp(390, 1)
      abrirEmpleados()

      fireEvent.click(card('Carlos Ruiz'))
      cerrarPanel()

      expect(chips('Carlos Ruiz')[0]).toHaveClass(styles.selected)

      irAlDia(/^Mon/)

      for (const chip of [...chips('Ana López'), ...chips('Luis Martínez')]) expect(chip).toHaveClass(styles.dimmed)
    })

    it('asignar desde la lista del "+" deselecciona', async () => {
      await renderApp(390, 1)
      abrirEmpleados()
      seleccionarAna()
      cerrarPanel()

      fireEvent.click(screen.getByRole('button', { name: 'Assign employees' }))
      fireEvent.click(screen.getByRole('checkbox', { name: 'Elena Díaz' }))

      await waitFor(() => expect(chips('Elena Díaz')).toHaveLength(1))
      await enReposo()
      esperarSinSeleccion()
    })
  })
})

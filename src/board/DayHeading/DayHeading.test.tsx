// Tests del encabezado de un día (tarea 5.5 de `copy-schedules-and-filters`): el checkbox
// "Published", su ayuda emergente y el aspecto de borrador.
//
// Cubren de `specs/schedule-publishing/spec.md` los requisitos "Checkbox de publicación por día"
// (escenarios "Día sin programaciones" y aspecto de borrador) y "Quién y cuándo publicó"
// (escenario "Ayuda del lunes publicado"). La ayuda está en el `<label>`, no en el `<input>`.
//
// `publishedAt` llega en UTC; la ayuda lo muestra en hora local. Para que los tests no dependan
// de la zona horaria del equipo, el momento se construye desde una hora local.
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { PublishedDay } from '../../api/types'
import { DayHeading } from './DayHeading'

/** Lunes 14 de diciembre de 2026 a las 16:05, hora local, publicado por Demo User. */
const PUBLICADO: PublishedDay = {
  date: '2026-12-14',
  publishedAt: new Date(2026, 11, 14, 16, 5, 30).toISOString(),
  publishedBy: 'Demo User',
}

const checkbox = () => screen.getByRole('checkbox', { name: 'Published' })
const etiqueta = () => checkbox().closest('label') as HTMLElement
/** El contenedor del encabezado: el que lleva `aria-current` o la clase de borrador. */
const encabezado = () => etiqueta().parentElement as HTMLElement

describe('DayHeading: checkbox "Published"', () => {
  it('muestra el nombre y el número del día junto al checkbox', () => {
    render(<DayHeading date="2026-12-14" isToday={false} />)

    expect(screen.getByText('Mon')).toBeInTheDocument()
    expect(screen.getByText('14')).toBeInTheDocument()
    expect(checkbox()).toBeInTheDocument()
  })

  it('un día publicado tiene el checkbox marcado', () => {
    render(<DayHeading date="2026-12-14" isToday={false} published={PUBLICADO} />)

    expect(checkbox()).toBeChecked()
  })

  it('un día sin publicar tiene el checkbox desmarcado', () => {
    render(<DayHeading date="2026-12-14" isToday={false} />)

    expect(checkbox()).not.toBeChecked()
  })

  it('escenario "Día sin programaciones": el checkbox se muestra aunque no haya botón "Copy day"', () => {
    render(<DayHeading date="2026-12-16" isToday={false} />)

    expect(screen.queryByRole('button', { name: 'Copy day' })).not.toBeInTheDocument()
    expect(checkbox()).toBeInTheDocument()
  })

  it('el checkbox se muestra también en el día de hoy', () => {
    render(<DayHeading date="2026-12-14" isToday />)

    expect(checkbox()).toBeInTheDocument()
    expect(encabezado()).toHaveAttribute('aria-current', 'date')
  })

  it('al pulsar el checkbox llama una vez a onTogglePublished, sin pedir confirmación', () => {
    const alternar = vi.fn()
    render(<DayHeading date="2026-12-14" isToday={false} onTogglePublished={alternar} />)

    fireEvent.click(checkbox())

    expect(alternar).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('al pulsar el texto "Published" también alterna, porque está dentro del label', () => {
    const alternar = vi.fn()
    render(<DayHeading date="2026-12-14" isToday={false} published={PUBLICADO} onTogglePublished={alternar} />)

    fireEvent.click(screen.getByText('Published'))

    expect(alternar).toHaveBeenCalledTimes(1)
  })

  it('el checkbox es controlado: sin cambiar la prop published no cambia de estado', () => {
    render(<DayHeading date="2026-12-14" isToday={false} onTogglePublished={() => {}} />)

    fireEvent.click(checkbox())

    expect(checkbox()).not.toBeChecked()
  })

  it('al recibir el día publicado el checkbox pasa a marcado', () => {
    const { rerender } = render(<DayHeading date="2026-12-14" isToday={false} />)

    rerender(<DayHeading date="2026-12-14" isToday={false} published={PUBLICADO} />)

    expect(checkbox()).toBeChecked()
  })
})

describe('DayHeading: ayuda emergente', () => {
  it('escenario "Ayuda del lunes publicado": dice "Published Dec 14, 16:05 by Demo User" en hora local', () => {
    render(<DayHeading date="2026-12-14" isToday={false} published={PUBLICADO} />)

    expect(etiqueta()).toHaveAttribute('title', 'Published Dec 14, 16:05 by Demo User')
  })

  it('la ayuda está en el label, no en el input', () => {
    render(<DayHeading date="2026-12-14" isToday={false} published={PUBLICADO} />)

    expect(checkbox()).not.toHaveAttribute('title')
  })

  it('un día sin publicar no muestra la ayuda', () => {
    render(<DayHeading date="2026-12-14" isToday={false} />)

    expect(etiqueta()).not.toHaveAttribute('title')
  })

  it('usa la hora local con dos dígitos: una publicación a las 09:07 dice "09:07"', () => {
    const publicado = { ...PUBLICADO, publishedAt: new Date(2026, 11, 14, 9, 7).toISOString() }
    render(<DayHeading date="2026-12-14" isToday={false} published={publicado} />)

    expect(etiqueta()).toHaveAttribute('title', 'Published Dec 14, 09:07 by Demo User')
  })

  it('la ayuda usa la fecha local de publicación, que puede ser otro día que el publicado', () => {
    const publicado = { date: '2026-12-14', publishedAt: new Date(2026, 11, 10, 23, 59).toISOString(), publishedBy: 'Ana López' }
    render(<DayHeading date="2026-12-14" isToday={false} published={publicado} />)

    expect(etiqueta()).toHaveAttribute('title', 'Published Dec 10, 23:59 by Ana López')
  })

  it('la ayuda desaparece al despublicar', () => {
    const { rerender } = render(<DayHeading date="2026-12-14" isToday={false} published={PUBLICADO} />)

    rerender(<DayHeading date="2026-12-14" isToday={false} />)

    expect(etiqueta()).not.toHaveAttribute('title')
  })
})

describe('DayHeading: aspecto de borrador', () => {
  it('un día sin publicar lleva la clase de borrador', () => {
    render(<DayHeading date="2026-12-14" isToday={false} />)

    expect(encabezado()).toHaveClass(/draft/)
  })

  it('un día publicado no lleva la clase de borrador', () => {
    render(<DayHeading date="2026-12-14" isToday={false} published={PUBLICADO} />)

    expect(encabezado()).not.toHaveClass(/draft/)
  })

  it('el día de hoy sin publicar conserva a la vez las clases de hoy y de borrador', () => {
    render(<DayHeading date="2026-12-14" isToday />)

    expect(encabezado()).toHaveClass(/today/)
    expect(encabezado()).toHaveClass(/draft/)
  })

  it('el día de hoy publicado tiene la clase de hoy y no la de borrador', () => {
    render(<DayHeading date="2026-12-14" isToday published={PUBLICADO} />)

    expect(encabezado()).toHaveClass(/today/)
    expect(encabezado()).not.toHaveClass(/draft/)
  })
})

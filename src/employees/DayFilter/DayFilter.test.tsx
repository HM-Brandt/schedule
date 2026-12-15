// Tests del filtro por día del panel "Employees" (requisito "Filtro de empleados por día"
// de `specs/employee-assignment/spec.md` del cambio `copy-schedules-and-filters`).
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { IsoDate } from '../../api/types'
import { DayFilter } from './DayFilter'

const DIAS: IsoDate[] = ['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06', '2026-11-07']
const MARTES = DIAS[2]
const JUEVES = DIAS[4]
const CONTADORES: Record<IsoDate, number> = Object.fromEntries(DIAS.map((dia, i) => [dia, i === 2 ? 3 : 0]))

function renderFiltro(selected: IsoDate | null = null) {
  const onSelect = vi.fn()
  render(<DayFilter days={DIAS} today={MARTES} counts={CONTADORES} selected={selected} onSelect={onSelect} />)
  return { onSelect }
}

describe('DayFilter', () => {
  it('muestra siete recuadros, uno por día, con la inicial del día y su contador', () => {
    renderFiltro()

    const botones = screen.getAllByRole('button')
    expect(botones).toHaveLength(7)
    expect(botones.map((boton) => boton.textContent)).toEqual(['S0', 'M0', 'T3', 'W0', 'T0', 'F0', 'S0'])
  })

  it('el texto accesible del martes con tres sin asignar es "Tue: 3 unassigned"', () => {
    renderFiltro()

    expect(screen.getByRole('button', { name: 'Tue: 3 unassigned' })).toHaveTextContent('3')
    expect(screen.getByRole('button', { name: 'Mon: 0 unassigned' })).toBeInTheDocument()
  })

  it('sin selección ningún recuadro está activo', () => {
    renderFiltro(null)

    for (const boton of screen.getAllByRole('button')) {
      expect(boton).toHaveAttribute('aria-pressed', 'false')
    }
  })

  it('solo el día seleccionado lleva aria-pressed="true"', () => {
    renderFiltro(MARTES)

    expect(screen.getByRole('button', { name: 'Tue: 3 unassigned' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getAllByRole('button', { pressed: true })).toHaveLength(1)
  })

  it('pulsar un día no activo llama a onSelect con ese día', () => {
    const { onSelect } = renderFiltro(MARTES)

    fireEvent.click(screen.getByRole('button', { name: 'Thu: 0 unassigned' }))

    expect(onSelect).toHaveBeenCalledTimes(1)
    expect(onSelect).toHaveBeenCalledWith(JUEVES)
  })

  it('pulsar un día cuando no hay selección llama a onSelect con ese día', () => {
    const { onSelect } = renderFiltro(null)

    fireEvent.click(screen.getByRole('button', { name: 'Tue: 3 unassigned' }))

    expect(onSelect).toHaveBeenCalledWith(MARTES)
  })

  it('pulsar el día activo llama a onSelect con null', () => {
    const { onSelect } = renderFiltro(MARTES)

    fireEvent.click(screen.getByRole('button', { name: 'Tue: 3 unassigned' }))

    expect(onSelect).toHaveBeenCalledTimes(1)
    expect(onSelect).toHaveBeenCalledWith(null)
  })

  it('marca solo el día actual con data-today', () => {
    renderFiltro()

    const hoy = screen.getAllByRole('button').map((boton) => boton.hasAttribute('data-today'))
    expect(hoy).toEqual([false, false, true, false, false, false, false])
  })
})

// Tests de `fitViewport` y `watchViewport`: corrigen la meta `viewport` cuando el navegador (iPad
// en horizontal) maqueta la página con un ancho distinto del visible, para que el requisito
// "Diseño responsivo por tamaño de pantalla" de `specs/weekly-schedule-board/spec.md` (de 1024 a
// 1279 px, siete columnas a todo el ancho) se cumpla.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fitViewport, watchViewport } from './fitViewport'

const CONTENIDO_INICIAL = 'width=device-width, initial-scale=1'

let anchoMaquetado = 820

function simularVisualViewport(width: number, scale = 1) {
  Object.defineProperty(window, 'visualViewport', { configurable: true, value: { width, scale } })
}

function meta() {
  return document.querySelector('meta[name="viewport"]')
}

beforeEach(() => {
  anchoMaquetado = 820
  vi.spyOn(document.documentElement, 'clientWidth', 'get').mockImplementation(() => anchoMaquetado)
  const etiqueta = document.createElement('meta')
  etiqueta.name = 'viewport'
  etiqueta.content = CONTENIDO_INICIAL
  document.head.appendChild(etiqueta)
})

afterEach(() => {
  meta()?.remove()
  Reflect.deleteProperty(window, 'visualViewport')
  vi.restoreAllMocks()
})

describe('fitViewport', () => {
  it('con visualViewport de 1180 px a escala 1 y la página maquetada a 820 px, fija el ancho en la meta', () => {
    simularVisualViewport(1180)
    fitViewport()
    expect(meta()?.getAttribute('content')).toBe('width=1180, initial-scale=1')
  })

  it('multiplica el ancho del visualViewport por la escala y lo redondea', () => {
    simularVisualViewport(590, 2)
    fitViewport()
    expect(meta()?.getAttribute('content')).toBe('width=1180, initial-scale=1')
  })

  it('con anchos iguales no cambia la meta', () => {
    anchoMaquetado = 1180
    simularVisualViewport(1180)
    fitViewport()
    expect(meta()?.getAttribute('content')).toBe(CONTENIDO_INICIAL)
  })

  it('con una diferencia de 1 px o menos no cambia la meta', () => {
    anchoMaquetado = 1179
    simularVisualViewport(1180)
    fitViewport()
    expect(meta()?.getAttribute('content')).toBe(CONTENIDO_INICIAL)
  })

  it('sin visualViewport no falla y no cambia la meta', () => {
    expect(window.visualViewport).toBeUndefined()
    expect(() => fitViewport()).not.toThrow()
    expect(meta()?.getAttribute('content')).toBe(CONTENIDO_INICIAL)
  })

  it('sin meta viewport no falla y no crea ninguna', () => {
    meta()?.remove()
    simularVisualViewport(1180)
    expect(() => fitViewport()).not.toThrow()
    expect(meta()).toBeNull()
  })
})

describe('watchViewport', () => {
  let oyentes: EventListenerOrEventListenerObject[]

  beforeEach(() => {
    oyentes = []
    const original = window.addEventListener.bind(window)
    vi.spyOn(window, 'addEventListener').mockImplementation((tipo: string, oyente: EventListenerOrEventListenerObject, opciones?: boolean | AddEventListenerOptions) => {
      if (tipo === 'resize') oyentes.push(oyente)
      original(tipo, oyente, opciones)
    })
  })

  afterEach(() => {
    for (const oyente of oyentes) window.removeEventListener('resize', oyente)
  })

  it('ajusta la meta al llamarlo', () => {
    simularVisualViewport(1180)
    watchViewport()
    expect(meta()?.getAttribute('content')).toBe('width=1180, initial-scale=1')
  })

  it('reajusta la meta tras un evento resize, por ejemplo al girar la ventana a 820 px', () => {
    simularVisualViewport(1180)
    watchViewport()
    expect(meta()?.getAttribute('content')).toBe('width=1180, initial-scale=1')

    // La ventana gira a vertical: el navegador maqueta a 1180 y lo visible pasa a 820.
    anchoMaquetado = 1180
    simularVisualViewport(820)
    window.dispatchEvent(new Event('resize'))
    expect(meta()?.getAttribute('content')).toBe('width=820, initial-scale=1')
  })
})

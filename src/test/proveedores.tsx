// Proveedores que necesita `DayColumn` desde que publica y despublica días: la caché de
// consultas y la pila de deshacer (`UndoProvider`, que a su vez consulta los empleados).
// Los tests que lo usen deben tener un servidor MSW con los manejadores de la semilla.
import { QueryClientProvider } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { UndoProvider } from '../undo/UndoProvider'

/** Envuelve a los hijos con `QueryClientProvider` y `UndoProvider`. */
export function Proveedores({ client, children }: { client: QueryClient; children: ReactNode }) {
  return (
    <QueryClientProvider client={client}>
      <UndoProvider>{children}</UndoProvider>
    </QueryClientProvider>
  )
}

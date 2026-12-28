# Tasks

## 1. Copiar sin ausentes

- [x] 1.1 Consultar en `useCopySchedules` las ausencias de la fecha de destino y retirar de las copias a los ausentes, y verificar con tests los escenarios "El servidor incluye a un ausente", "Ausente en otra semana" y "Fallo al consultar las ausencias"
- [x] 1.2 Eliminar todas las copias y mostrar el error si falla la retirada de un ausente, y verificar con tests el escenario "Fallo al retirar a un ausente"

## 2. Número de empleados

- [x] 2.1 Mostrar el número de empleados en el encabezado de `ScheduleCard`, y verificar con tests los escenarios de "Número de empleados en la tarjeta"

## 3. Nombres completos

- [x] 3.1 Mostrar en `ScheduleCard` los nombres completos de todos los empleados con `fullNames`, y verificar con tests los escenarios de "Empleados en la tarjeta"
- [x] 3.2 Añadir el switch "Full names" al encabezado de la semana en computadora y tablet y pasar `fullNames` hasta las tarjetas, y verificar con tests los escenarios de "Switch de nombres completos"

## 4. Fin de semana reducido

- [x] 4.1 Añadir `isWeekend` a `src/lib/dates.ts` y usarla en `DayColumn`, y verificar con tests sábado, domingo y un día entre semana
- [x] 4.2 Reducir en `WeekBoard` y `DayColumn` el sábado y el domingo vacíos, y verificar con tests los escenarios de "Fin de semana reducido"

## 5. Integración

- [x] 5.1 Actualizar los tests unitarios y e2e que esperan iniciales en la vista por defecto, y verificar que pasan
- [x] 5.2 Añadir e2e del camino feliz a 1280 y 1180 px: nombres completos con fin de semana reducido, y desactivar el switch; verificar que `npx playwright test` pasa
- [x] 5.3 Ejecutar `npm test`, `npm run test:tz`, `tsc --noEmit` y `npm run build`, y verificar que terminan sin errores

## Workflow follow-up

- Probar con `VITE_USE_MOCKS=false` la copia de un job y de un día con un empleado ausente en el destino.
- Archivar el cambio cuando la revisión esté completa.

# Tasks

## 1. Ajustes rápidos

- [x] 1.1 Ordenar las programaciones del día por número de trabajo descendente, después por hora y por creación (`compareSchedules`), y verificar con tests los escenarios de "Orden de las programaciones dentro del día"
- [x] 1.2 Ocultar en el catálogo los trabajos "Done" con la casilla "Show done" (`filterJobs`, `JobCatalog`), y verificar con tests los escenarios nuevos de "Catálogo de trabajos"
- [x] 1.3 Quitar el botón "Duplicate" del detalle y verificar que el detalle ya no lo muestra
- [x] 1.4 Mostrar en el detalle las horas de la semana de cada empleado asignado y verificar con tests los escenarios de "Horas en el detalle de una programación"

## 2. Filtro de empleados por día

- [x] 2.1 Implementar el selector `unassignedOn` y verificar con tests que separa por asignar y ausentes y excluye a los asignados ese día
- [x] 2.2 Construir `DayFilter` y verificar con tests los escenarios de "Filtro de empleados por día"
- [x] 2.3 Integrar el filtro en `EmployeePanel` y el estado atenuado en `EmployeeItem`, y verificar con tests los escenarios de "Lista filtrada por día"

## 3. Contrato y datos de prueba de la copia

- [x] 3.1 Definir `CopySchedulesBody` y añadir `copySchedules` al cliente HTTP, y verificar con tests la ruta, el método, la normalización de la respuesta y el error tipado ante 422
- [x] 3.2 Implementar el manejador MSW de `POST v2/job-management/schedules/copy` y verificar con tests en `msw/node` los escenarios de "Copiar programaciones", "Empleados y hora de las copias" y "Copiar es atómico"
- [x] 3.3 Actualizar `docs/api.md` con el endpoint de copia (lo redacta Carlos)

## 4. Copiar en la interfaz

- [x] 4.1 Implementar `useCopySchedules`, no optimista, y verificar con tests que las copias entran en la caché de su semana al responder y que ante un error no aparece ninguna
- [x] 4.2 Sustituir `duplicate` por `copy` en las acciones y en el Alt+arrastre, con una sola entrada de deshacer, y verificar con tests los escenarios "Copiar con Alt en otro día" y "Deshacer la copia de un día"
- [x] 4.3 Añadir "Copy to…" al detalle y verificar con tests los escenarios "Copiar al día siguiente desde el detalle" y "Copiar a otra semana"
- [x] 4.4 Construir `CopyDayDialog`, abrirlo desde `DayHeading` en días con programaciones, y verificar con tests los escenarios de "Copiar un día" y "Copiar es una sola operación"

## 5. Publicar días

- [x] 5.1 Añadir a `docs/schema.sql` la tabla `published_days` y verificar con `docs/test/verify-schema.ps1` que el DDL se ejecuta y rechaza dos filas de la misma fecha
- [x] 5.2 Definir `PublishedDay` y añadir al cliente HTTP `getPublishedDays`, `publishDay` y `unpublishDay`, y verificar con tests las rutas, los métodos y los errores tipados
- [x] 5.3 Implementar los manejadores MSW de `published-days`, publicar un día en la semilla, y verificar con tests en `msw/node` los escenarios de días publicados de `schedule-api`
- [x] 5.4 Implementar `usePublishedDays`, `usePublishDay` y `useUnpublishDay`, optimistas, y verificar con tests que ante un error la caché vuelve al estado anterior y se emite el mensaje
- [x] 5.5 Mostrar el checkbox "Published", con su ayuda y el aspecto de borrador, en `DayHeading` en las tres disposiciones, y verificar con tests los escenarios de `schedule-publishing`
- [x] 5.6 Actualizar `docs/api.md` con los endpoints de días publicados (lo redacta Carlos)

## 6. Integración

- [x] 6.1 Recorrer con datos de prueba a 1280, 800 y 390 px los flujos de copiar un job, copiar un día a otra semana y deshacer, los dos filtros, las horas del detalle y publicar, y verificar que se cumplen los escenarios de `specs/`
- [x] 6.2 Actualizar los tests e2e afectados por "Duplicate" y por el orden del día, y añadir e2e del camino feliz de copiar un job, copiar un día y deshacer, "Show done", el filtro por día y publicar un día; verificar que `npx playwright test` pasa
- [x] 6.3 Ejecutar `npm test`, `npm run test:tz`, `tsc --noEmit` y `npm run build` y verificar que terminan sin errores

## Workflow follow-up

- Cuando el backend implemente `schedules/copy` y `published-days`, probar con `VITE_USE_MOCKS=false` copiar un día con un empleado ausente en el destino y publicar un día.
- La aplicación de solo lectura debe filtrar por días publicados. Está fuera de este repositorio.
- Archivar el cambio cuando la revisión esté completa.

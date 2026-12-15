# Design

## Context

- Siguen vigentes los diseños archivados de `schedule-assign` y `employee-absences`: datos del servidor en TanStack Query con una caché por semana (`['schedules', from, to]`), optimismo con reversión (`startOptimistic` y `rollbackAndRefetch` en `src/api/mutations.ts`), pila de operaciones inversas (`src/undo/undoStack.ts`) y mocks MSW con el mismo contrato.
- Hoy duplicar está en `useScheduleActions.duplicate`. Crea con `POST schedules`, usa la hora por defecto (`defaultStartTime`), no copia el comentario y filtra en el frontend a inactivos y ausentes. Lo usan el botón "Duplicate" del detalle y el Alt+arrastre (`ScheduleDndProvider`, acción `duplicate`).
- `putSchedule` (`src/api/scheduleCache.ts`) ya coloca una programación en la caché de la semana que la contiene y la quita de las demás.
- `compareSchedules` (`src/lib/selectors.ts`) ordena por hora y por creación, y `sortJobs` (`src/lib/jobs.ts`) ya compara la parte numérica de `number`.
- Las horas de la semana ya se cargan en `App` (`useHoursSummary`) como `Map<employeesId, totalHrs>`, y `formatHours` les da formato.
- `AuthUser` (`src/types.ts`) tiene `fullName`. `useAuthStore` lo guarda después de `GET auth/me`.
- El backend y la aplicación de solo lectura los implementa Carlos. Los requisitos están en `specs/`; este documento no los repite.

## Goals / Non-Goals

**Goals:**
- Que copiar un día sea atómico y que el servidor aplique las reglas: hora, inactivos y ausentes, incluso para fechas fuera de la semana cargada.
- Reutilizar la caché por semana, la pila de inversas y el manejo de errores existentes.

**Non-Goals:**
- Copiar una semana completa o a varias fechas a la vez.
- Publicar una foto del día. La publicación marca el día y la otra aplicación lee el estado vivo.
- Recordar entre sesiones los filtros del catálogo y del panel.

## Decisions

### 1. Endpoint de copia con las reglas en el servidor

`POST v2/job-management/schedules/copy {jobSchedulesIds, date}` crea en una transacción una copia por id. Recorre las originales por `startTime` ascendente y, por cada una:
- Lee sus empleados.
- Quita los `Terminated` y los ausentes en `date`.
- Calcula la hora: la original, o la regla por defecto si ese `jobsId` ya está en `date`, contando las copias anteriores de la misma petición.
- Inserta la copia.

- **Por qué en el servidor**: la fecha de destino puede estar fuera de la semana cargada, y el frontend no tendría sus programaciones ni sus ausencias. Además, una sola transacción evita copias a medias (decisión de Carlos).
- **La misma petición sirve para una programación y para un día**: un día son todos sus ids.
- **Alternativa descartada**: N `POST schedules` desde el frontend. No es atómico y obliga a cargar la semana de destino para calcular hora y ausentes.

### 2. Copia no optimista

`useCopySchedules` no toca la caché en `onMutate`:
- **En `onSuccess`**: llama a `putSchedule` por cada copia, con `toSchedule(response, job)`. El job sale de la original, porque todas las copias de una original comparten trabajo.
- **En `onSettled`**: invalida `['schedules']`.
- **Por qué**: el servidor decide la hora y los empleados. Una copia optimista podría mostrarse con datos que después cambian.
- **Mientras se copia**: el botón "Copy" del detalle y el del diálogo quedan deshabilitados (`isPending`), y el diálogo se cierra al terminar.

### 3. Deshacer una copia

`actions.copy(schedules, date)` registra una entrada con un `{kind:'delete', id}` por copia:
- **Aviso**: "Job copied", o "N jobs copied to <EEE, MMM d>" si son varias.
- **Copias en otras semanas**: `DELETE` funciona por id, así que deshacer las borra aunque no estén en la caché visible.
- **Lo que se quita**: `duplicate` y su acción de arrastre pasan a `copy`. `defaultStartTime` sigue en uso al programar y al mover.

### 4. Orden dentro del día

`compareSchedules` compara primero `b.job.number` contra `a.job.number` con `localeCompare(…, { numeric: true })`, igual que `sortJobs`. Si el número es igual, aplica la lógica actual: hora, y después creación con los ids temporales al final.

### 5. Filtro "Done" del catálogo

- `filterJobs(jobs, search, showDone)` descarta `status.trim().toLowerCase() === 'done'` cuando `showDone` es falso.
- El estado vive en `JobCatalog`, no se guarda entre sesiones y no cambia ninguna petición.

### 6. Filtro de empleados por día

- Selector `unassignedOn(employees, day, counts, lookup)` → `{ unassigned, absent }`. Recibe los empleados ya filtrados y ordenados por `panelEmployees`, `employeeDayCounts` y `absenceLookup`, que ya calcula `EmployeePanel`.
- Componente nuevo `src/employees/DayFilter`: siete `button` con `aria-pressed`, con el aspecto de `WeekLoad` y el borde del día actual.
- `EmployeePanel` guarda `day`. Se reinicia al cambiar `days[0]` con el mismo patrón que `App` usa para `visible`, comparando en el render.
- `EmployeeItem` recibe `absenceType` opcional: atenuado y "· <tipo>" en la línea del título. Sigue siendo arrastrable, porque puede asignarse en otros días.

### 7. Horas en el detalle

`ScheduleDetail` recibe `hours: Map<number, number> | undefined` desde `App` (`hours.data`):
- Con `hours`, muestra `· formatHours(hours.get(id) ?? 0)` junto al nombre.
- Con `undefined` (cargando o con error), no muestra nada.
- No hace peticiones nuevas.

### 8. Días publicados

```sql
CREATE TABLE published_days (
  published_date DATE         NOT NULL,
  published_at   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  published_by   VARCHAR(255) NOT NULL,
  PRIMARY KEY (published_date)
);
```

- **Sin claves foráneas**: un día se puede publicar aunque no tenga programaciones. La clave primaria por fecha garantiza una fila por día.
- **`publishedAt` en UTC**: `TIMESTAMP` lo guarda así, el contrato lo expone en ISO 8601 UTC y el frontend lo muestra en hora local con `date-fns`.
- **Frontend**:
  - Clave `['publishedDays', from, to]` y `usePublishedDays(from, to)`.
  - `usePublishDay` y `useUnpublishDay` son optimistas sobre esa clave. Publicar añade una fila temporal con `publishedAt` en la hora actual y `publishedBy` igual a `useAuthStore().user?.fullName`; la respuesta la reemplaza. Despublicar la quita.
  - Si falla, se restaura la instantánea y se muestra el error con el mecanismo actual (`showError` de `UndoProvider`).
- **Fuera de la pila de deshacer** (decisión de Carlos): el checkbox ya es reversible.
- **Interfaz**: `DayHeading` recibe `published` y `onTogglePublished`. `DayColumn` y `WeekBoard` los pasan desde `App`. El aspecto de borrador es un tono atenuado en el encabezado, sin tocar el fondo gris de los fines de semana.
- **Alternativa descartada**: guardar una foto del día al publicar. Protegía los cambios posteriores, pero Carlos prefiere la simplicidad del checkbox.

### 9. Mocks

- Manejador de `POST schedules/copy` con las mismas reglas y validaciones. Reutiliza las funciones de validación de fecha, inactivos y ausentes, y la regla de hora del `POST` actual.
- Base en memoria de días publicados con los tres manejadores. `publishedBy` sale del usuario del mock de `auth/me`.
- La semilla publica un día de la semana actual.

## Risks / Trade-offs

- **[Un día publicado muestra los cambios en el acto]** → Es la decisión de Carlos. Para corregir sin que se vea: desmarcar, editar y volver a marcar.
- **[La regla de hora queda en dos sitios]** → El frontend la usa al programar y al mover, y el servidor al copiar. Los escenarios de `schedule-api` y los tests de MSW fijan el mismo comportamiento.
- **[La copia tarda en verse]** → No es optimista. El botón deshabilitado indica que está en curso.
- **[Cambio de orden visible]** → Quien estaba acostumbrado al orden por hora verá las tarjetas reordenadas. Es lo que se pidió.
- **[Tests existentes]** → Los de "Duplicate", Alt+arrastre y orden por hora cambian de expectativa.

## Migration Plan

1. Aplicar el DDL de `published_days`.
2. Desarrollar y probar con `VITE_USE_MOCKS=true`.
3. El backend implementa `schedules/copy` y `published-days`, y la aplicación de solo lectura filtra por días publicados. Después se prueba con `VITE_USE_MOCKS=false`.
4. **Vuelta atrás**: retirar el frontend y, si se desea, ejecutar `DROP TABLE published_days;`. Ninguna tabla existente cambia.

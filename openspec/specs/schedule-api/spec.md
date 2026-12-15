# schedule-api Specification

## Purpose
Contrato HTTP en JSON entre el tablero semanal y el backend: consulta de empleados y del catálogo de trabajos, y gestión de trabajos programados, de sus empleados asignados y de su comentario, respaldado por MySQL sin alterar las tablas existentes. Los nombres de los campos JSON siguen la convención del backend: camelCase, con los ids como `<entidad>Id`.

## Requirements

### Requirement: Rutas relativas a la URL base
Todas las rutas del contrato (`v1/employee`, `v1/drEmployee/hours-summary`, `v1/job`, `v2/job-management/schedules` y sus subrutas) SHALL ser relativas a la URL base del backend, configurada en `VITE_API_URL`. La URL completa de cada petición SHALL ser la URL base seguida de la ruta, con una sola `/` entre ambas.

#### Scenario: URL base con prefijo
- **WHEN** `VITE_API_URL` es `https://api.ejemplo.com/api/` y se pide la programación 101
- **THEN** la petición va a `https://api.ejemplo.com/api/v2/job-management/schedules/101`

#### Scenario: URL base vacía
- **WHEN** `VITE_API_URL` está vacía y se listan los empleados
- **THEN** la petición va a `/v1/employee` en el mismo origen de la página

### Requirement: Formato de fechas y horas
Toda fecha del contrato SHALL viajar como texto `YYYY-MM-DD` y toda hora de inicio como texto `HH:mm` en formato de 24 horas. En las respuestas, el backend MAY devolver la hora como `HH:mm:ss`; el frontend SHALL descartar los segundos y trabajar siempre con `HH:mm`. El backend SHALL NOT aplicar conversiones de zona horaria: la fecha y la hora que se guardan son exactamente las recibidas.

#### Scenario: Hora devuelta con segundos
- **WHEN** una programación se guardó con hora de inicio "08:00" y el backend la devuelve como "08:00:00"
- **THEN** el tablero muestra "08:00"

#### Scenario: Fecha sin desplazamiento
- **WHEN** se crea una programación con fecha "2026-11-02"
- **THEN** al consultarla desde cualquier zona horaria su fecha es "2026-11-02"

### Requirement: Formato de errores
Ante una petición inválida el backend SHALL responder 422 con un cuerpo `{"error": "<mensaje>"}`, y ante un recurso inexistente SHALL responder 404 con el mismo formato.

#### Scenario: Programación inexistente
- **WHEN** se envía `PATCH v2/job-management/schedules/99999` y no existe esa programación
- **THEN** la respuesta es 404 con un cuerpo `{"error": "..."}`

### Requirement: Listar empleados
`GET v1/employee` SHALL devolver una lista de objetos `{employeesId, legalName, employeeNumber, firstName, lastName, status, title, user}`, donde `status` es `Active` o `Terminated`, ordenada por `firstName` y `lastName`. El parámetro opcional `status` SHALL filtrar por ese valor; sin él se devuelven todos. Un empleado es activo si su `status` es `Active` e inactivo si es `Terminated`.

#### Scenario: Solo activos
- **WHEN** se envía `GET v1/employee?status=Active`
- **THEN** la respuesta es 200 con solo los empleados cuyo `status` es `Active`

#### Scenario: Todos
- **WHEN** se envía `GET v1/employee`
- **THEN** la respuesta es 200 con empleados `Active` y `Terminated`

### Requirement: Resumen de horas trabajadas por empleado
`GET v1/drEmployee/hours-summary?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD` SHALL devolver, a partir del reporte de horas trabajadas, una lista de objetos `{employeesId, name, totalHrs}` con el total de horas de cada empleado entre `startDate` y `endDate`, ambos incluidos. `totalHrs` es un número que MAY tener decimales. Un empleado sin horas en el rango MAY no aparecer en la lista. Si falta algún parámetro o no es una fecha válida, SHALL responder 422. Estas horas son solo informativas: SHALL NOT depender de las programaciones ni de sus empleados asignados.

El frontend SHALL mostrar las horas de la semana visible en la fila del título de cada empleado del panel, como `<title> · <horas> h`, con un decimal como máximo. Si un empleado no aparece en la lista, SHALL mostrar `0 h`. Mientras carga, o si la petición falla, SHALL NOT mostrar horas, y el panel SHALL seguir funcionando sin alerta.

#### Scenario: Semana con horas
- **WHEN** se envía `GET v1/drEmployee/hours-summary?startDate=2026-11-01&endDate=2026-11-07` y Marta Gómez trabajó 32.5 horas esa semana
- **THEN** la respuesta es 200 e incluye `{"employeesId": 1, "name": "Marta Gómez", "totalHrs": 32.5}`, y el panel muestra "Supervisor · 32.5 h"

#### Scenario: Empleado sin horas
- **WHEN** un empleado activo no aparece en la respuesta de la semana visible
- **THEN** el panel muestra "0 h" en su fila del título

#### Scenario: Falla al cargar las horas
- **WHEN** la petición de horas responde con error
- **THEN** el panel muestra los empleados sin horas y sin alerta

### Requirement: Listar trabajos
`GET v1/job` SHALL devolver, sin parámetros, la lista completa de objetos `{jobsId, number, type, name, address, contractor, contact, status, user}`. El `status` del trabajo SHALL NOT filtrar la lista: se devuelven todos los trabajos. La búsqueda y el orden del catálogo los aplica el frontend.

#### Scenario: Trabajos terminados incluidos
- **WHEN** existe un trabajo con `status` "Done" y se envía `GET v1/job`
- **THEN** la respuesta incluye ese trabajo

### Requirement: Representación de una programación
Toda respuesta que devuelva una programación SHALL usar la forma `{jobSchedulesId, jobsId, date, startTime, employeesIds, scheduleComment}`, donde `jobsId` es el id del trabajo del catálogo, `employeesIds` es la lista de ids de empleados asignados, sin repetidos, y `scheduleComment` es el comentario de la programación o `null` si no tiene. El frontend SHALL ignorar los campos adicionales que envíe el backend (por ejemplo, `created_at` y `updated_at`).

El frontend SHALL obtener los datos del trabajo cruzando `jobsId` con la lista de `GET v1/job`. Si el `jobsId` no está en esa lista, SHALL mostrar la programación como "Unknown job" con el número `#<jobsId>`.

#### Scenario: Programación con dos empleados
- **WHEN** se consulta una programación del trabajo 7 el 2026-11-02 a las 08:00 con los empleados 3 y 5 y sin comentario
- **THEN** su representación es `{"jobSchedulesId": 101, "jobsId": 7, "date": "2026-11-02", "startTime": "08:00", "employeesIds": [3, 5], "scheduleComment": null}`

#### Scenario: Trabajo fuera del catálogo
- **WHEN** una programación tiene `jobsId` 999 y `GET v1/job` no incluye ese trabajo
- **THEN** el tablero la muestra como "#999 Unknown job"

### Requirement: Listar programaciones de un rango de fechas
`GET v2/job-management/schedules?from=YYYY-MM-DD&to=YYYY-MM-DD` SHALL devolver las programaciones con fecha entre `from` y `to`, ambos incluidos, ordenadas por `date`, `startTime` y `jobSchedulesId`. Si falta algún parámetro, no es una fecha válida o `from` es posterior a `to`, SHALL responder 422.

#### Scenario: Semana completa
- **WHEN** se envía `GET v2/job-management/schedules?from=2026-11-01&to=2026-11-07`
- **THEN** la respuesta es 200 con todas las programaciones del 1 al 7 de noviembre de 2026, incluidas las del día 7

#### Scenario: Rango invertido
- **WHEN** se envía `GET v2/job-management/schedules?from=2026-11-07&to=2026-11-01`
- **THEN** la respuesta es 422

### Requirement: Crear una programación
`POST v2/job-management/schedules` con `{jobsId, date, startTime, employeesIds, scheduleComment}` SHALL crear una programación y responder 201 con su representación. `employeesIds` es opcional y vacío por defecto. `scheduleComment` es opcional y `null` por defecto. SHALL responder 422 si el trabajo no existe, si falta o es inválida la fecha o la hora, o si algún empleado no existe o tiene `status` `Terminated`.

#### Scenario: Creación válida
- **WHEN** se envía `POST v2/job-management/schedules` con `{"jobsId": 7, "date": "2026-11-02", "startTime": "07:00"}`
- **THEN** la respuesta es 201 con la nueva programación, `employeesIds` vacío y `scheduleComment` `null`

#### Scenario: Creación con comentario
- **WHEN** se envía `POST v2/job-management/schedules` con `{"jobsId": 7, "date": "2026-11-02", "startTime": "07:00", "scheduleComment": "Llevar escalera"}`
- **THEN** la respuesta es 201 con `scheduleComment` "Llevar escalera"

#### Scenario: Mismo trabajo y día repetidos
- **WHEN** ya existe una programación del trabajo 7 el 2026-11-02 y se crea otra igual con `startTime` "08:00"
- **THEN** la respuesta es 201 y ese día quedan dos programaciones del trabajo 7

#### Scenario: Empleado inactivo
- **WHEN** se envía `POST v2/job-management/schedules` con un empleado cuyo `status` es `Terminated` en `employeesIds`
- **THEN** la respuesta es 422 y no se crea la programación

### Requirement: Actualizar fecha, hora o comentario de una programación
`PATCH v2/job-management/schedules/{id}` SHALL aceptar cualquier combinación de `date`, `startTime` y `scheduleComment`, actualizar solo los campos enviados y responder 200 con la representación actualizada. SHALL conservar los empleados asignados. Un `scheduleComment` `null`, vacío o compuesto solo por espacios SHALL guardarse como `null`. SHALL responder 404 si no existe y 422 si algún valor es inválido.

#### Scenario: Mover a otro día
- **WHEN** se envía `PATCH v2/job-management/schedules/101` con `{"date": "2026-11-04"}`
- **THEN** la respuesta es 200 con `date` "2026-11-04", la misma `startTime`, los mismos `employeesIds` y el mismo `scheduleComment`

#### Scenario: Cambiar el comentario
- **WHEN** se envía `PATCH v2/job-management/schedules/101` con `{"scheduleComment": "Entrar por la puerta trasera"}`
- **THEN** la respuesta es 200 con ese `scheduleComment` y la misma `date` y `startTime`

#### Scenario: Borrar el comentario
- **WHEN** la programación 101 tiene comentario y se envía `PATCH v2/job-management/schedules/101` con `{"scheduleComment": "  "}`
- **THEN** la respuesta es 200 con `scheduleComment` `null`

### Requirement: Eliminar una programación
`DELETE v2/job-management/schedules/{id}` SHALL eliminar la programación y todas sus asignaciones de empleados y responder 204 sin cuerpo. El trabajo del catálogo SHALL NOT verse afectado. SHALL responder 404 si no existe.

#### Scenario: Eliminación
- **WHEN** se envía `DELETE v2/job-management/schedules/101`
- **THEN** la respuesta es 204 y la programación 101 ya no aparece en `GET v2/job-management/schedules`

### Requirement: Reemplazar los empleados de una programación
`PUT v2/job-management/schedules/{id}/employees` con `{employeesIds}` SHALL reemplazar el conjunto completo de empleados asignados, ignorando ids repetidos, y responder 200 con la representación actualizada. SHALL responder 422 si algún id no existe o si incluye un empleado con `status` `Terminated` que no estaba ya asignado.

#### Scenario: Reemplazo
- **WHEN** la programación 101 tiene los empleados 3 y 5 y se envía `{"employeesIds": [5, 8]}`
- **THEN** la respuesta es 200 con `employeesIds` [5, 8]

#### Scenario: Conservar un inactivo ya asignado
- **WHEN** el empleado 9 está asignado a la programación 101, ahora tiene `status` `Terminated`, y se envía `{"employeesIds": [9, 3]}`
- **THEN** la respuesta es 200 con `employeesIds` [9, 3]

#### Scenario: Agregar un inactivo
- **WHEN** el empleado 9 tiene `status` `Terminated`, no está asignado a la programación 101, y se envía `{"employeesIds": [9]}`
- **THEN** la respuesta es 422 y la asignación no cambia

### Requirement: Tablas existentes sin cambios
La persistencia de programaciones y asignaciones SHALL usar tablas nuevas y SHALL NOT modificar la estructura de las tablas existentes `jobs` y `employees`.

#### Scenario: Instalación del esquema
- **WHEN** se aplica el esquema de este cambio en la base de datos MySQL
- **THEN** las columnas de `jobs` y de `employees` quedan igual que antes

### Requirement: Representación de una ausencia
Toda respuesta que devuelva una ausencia SHALL usar la forma `{employeeAbsencesId, employeesId, date, absenceType, absenceComment}`. `absenceType` es `Off`, `Vacation`, `Sick` u `Other`. `absenceComment` es el comentario, o `null` si no hay. `date` sigue el formato de fechas del contrato. El frontend SHALL ignorar los campos adicionales que envíe el backend.

#### Scenario: Ausencia con comentario
- **WHEN** se consulta la ausencia de vacaciones del empleado 3 el 2026-11-03 con el comentario "Viaje familiar"
- **THEN** su representación es `{"employeeAbsencesId": 41, "employeesId": 3, "date": "2026-11-03", "absenceType": "Vacation", "absenceComment": "Viaje familiar"}`

### Requirement: Listar ausencias de un rango de fechas
`GET v2/job-management/absences?from=YYYY-MM-DD&to=YYYY-MM-DD` SHALL devolver las ausencias con fecha entre `from` y `to`, ambos incluidos, ordenadas por `date` y `employeeAbsencesId`. Si falta algún parámetro, no es una fecha válida o `from` es posterior a `to`, SHALL responder 422.

#### Scenario: Semana completa
- **WHEN** se envía `GET v2/job-management/absences?from=2026-11-01&to=2026-11-07`
- **THEN** la respuesta es 200 con todas las ausencias del 1 al 7 de noviembre de 2026, incluidas las del día 7

#### Scenario: Rango invertido
- **WHEN** se envía `GET v2/job-management/absences?from=2026-11-07&to=2026-11-01`
- **THEN** la respuesta es 422

### Requirement: Crear una ausencia
`POST v2/job-management/absences` con `{employeesId, date, absenceType, absenceComment}` SHALL crear la ausencia y, en la misma transacción, retirar al empleado de todas las programaciones de esa fecha. SHALL responder 201 con `{absence, updatedSchedules}`: la ausencia creada y la representación actualizada de cada programación de la que se retiró al empleado (lista vacía si no había ninguna). `absenceComment` es opcional; si es `null`, vacío o solo espacios, SHALL guardarse como `null`.

#### Scenario: Ausencia de un empleado con dos trabajos ese día
- **WHEN** el empleado 3 está en las programaciones 101 y 102 del 2026-11-02 y se envía `{"employeesId": 3, "date": "2026-11-02", "absenceType": "Off"}`
- **THEN** la respuesta es 201 con la ausencia, `absenceComment` `null` y `updatedSchedules` con las programaciones 101 y 102 sin el empleado 3

#### Scenario: Ausencia sin trabajos ese día
- **WHEN** el empleado 5 no tiene programaciones el 2026-11-04 y se envía `{"employeesId": 5, "date": "2026-11-04", "absenceType": "Sick", "absenceComment": "Gripe"}`
- **THEN** la respuesta es 201 con la ausencia y `updatedSchedules` vacío

### Requirement: Validación al crear una ausencia
`POST v2/job-management/absences` SHALL responder 422 sin crear la ausencia ni cambiar ninguna programación si el empleado no existe o tiene `status` `Terminated`, si falta o es inválida la fecha, si `absenceType` no es uno de los cuatro valores, o si el empleado ya tiene una ausencia en esa fecha.

#### Scenario: Ya ausente ese día
- **WHEN** el empleado 3 ya tiene una ausencia el 2026-11-02 y se envía otra para el empleado 3 el 2026-11-02
- **THEN** la respuesta es 422 y sigue habiendo una sola ausencia del empleado 3 ese día

#### Scenario: Tipo inválido
- **WHEN** se envía `{"employeesId": 3, "date": "2026-11-02", "absenceType": "Holiday"}`
- **THEN** la respuesta es 422 y las asignaciones del empleado 3 no cambian

### Requirement: Eliminar una ausencia
`DELETE v2/job-management/absences/{id}` SHALL eliminar la ausencia y responder 204 sin cuerpo. SHALL NOT cambiar ninguna programación. SHALL responder 404 si no existe.

#### Scenario: Eliminación
- **WHEN** se envía `DELETE v2/job-management/absences/41`
- **THEN** la respuesta es 204 y la ausencia 41 ya no aparece en `GET v2/job-management/absences`

#### Scenario: Ausencia inexistente
- **WHEN** se envía `DELETE v2/job-management/absences/99999` y no existe esa ausencia
- **THEN** la respuesta es 404 con un cuerpo `{"error": "..."}`

### Requirement: Empleados ausentes al crear una programación o reemplazar sus empleados
`POST v2/job-management/schedules` y `PUT v2/job-management/schedules/{id}/employees` SHALL responder 422, sin cambios, si `employeesIds` incluye un empleado con una ausencia en la fecha de la programación.

#### Scenario: Asignar a un ausente
- **WHEN** el empleado 3 tiene una ausencia el 2026-11-02, la programación 101 es del 2026-11-02 y se envía `PUT v2/job-management/schedules/101/employees` con `{"employeesIds": [3]}`
- **THEN** la respuesta es 422 y los empleados de la programación 101 no cambian

#### Scenario: Crear con un ausente
- **WHEN** el empleado 3 tiene una ausencia el 2026-11-02 y se envía `POST v2/job-management/schedules` con `{"jobsId": 7, "date": "2026-11-02", "startTime": "07:00", "employeesIds": [3]}`
- **THEN** la respuesta es 422 y no se crea la programación

### Requirement: Mover una programación a un día con empleados ausentes
`PATCH v2/job-management/schedules/{id}` con un `date` nuevo SHALL responder 422, sin cambios, si algún empleado asignado a la programación tiene una ausencia en esa fecha.

#### Scenario: Mover con un ausente
- **WHEN** la programación 101 del 2026-11-02 tiene al empleado 3, que está ausente el 2026-11-03, y se envía `PATCH v2/job-management/schedules/101` con `{"date": "2026-11-03"}`
- **THEN** la respuesta es 422 y la programación 101 sigue el 2026-11-02 con el empleado 3

### Requirement: Persistencia de ausencias
Las ausencias SHALL guardarse en una tabla nueva que admita como máximo una ausencia por empleado y fecha. SHALL NOT modificarse la estructura de las tablas existentes `jobs`, `employees`, `job_schedules` y `job_schedule_employees`.

#### Scenario: Instalación del esquema
- **WHEN** se aplica el esquema de este cambio en la base de datos MySQL
- **THEN** existe la tabla de ausencias y las columnas de las tablas existentes quedan igual que antes

### Requirement: Copiar programaciones
`POST v2/job-management/schedules/copy` con `{jobSchedulesIds, date}` SHALL copiar a `date` cada programación de la lista y responder 201 con un array de las copias. Las copias van en la representación de una programación y en orden de `startTime` ascendente de las originales. Cada copia SHALL tener el `jobsId`, el `startTime` y el `scheduleComment` de su original.

#### Scenario: Copiar dos programaciones
- **WHEN** las programaciones 101 (J-1024, 07:00, empleados [3, 5], comentario "Llevar escalera") y 102 (J-1031, 06:30, empleados [3]) son del lunes y se envía `{"jobSchedulesIds": [101, 102], "date": "2026-11-03"}`
- **THEN** la respuesta es 201 con dos programaciones nuevas del 2026-11-03: primero J-1031 a las 06:30 con [3], y después J-1024 a las 07:00 con [3, 5] y el comentario "Llevar escalera"

### Requirement: Empleados y hora de las copias
Cada copia SHALL llevar los `employeesIds` de su original, salvo los empleados con `status` `Terminated` y los ausentes en `date`. Si el trabajo ya está programado en `date`, incluso por una copia anterior de la misma petición, el `startTime` de la copia SHALL ser la hora en punto siguiente a la más alta de ese trabajo en `date`, con un máximo de 23:00.

#### Scenario: Ausente en el destino
- **WHEN** la programación 101 tiene los empleados [3, 5], el empleado 5 está ausente el 2026-11-06 y se copia la 101 a esa fecha
- **THEN** la copia tiene `employeesIds` [3]

#### Scenario: Trabajo ya programado en el destino
- **WHEN** el 2026-11-03 ya tiene J-1024 a las 07:00 y se copia a esa fecha una programación de J-1024 de las 07:00
- **THEN** la copia tiene `startTime` "08:00"

### Requirement: Copiar es atómico
`POST v2/job-management/schedules/copy` SHALL crear todas las copias o ninguna. SHALL responder 422 sin crear nada si `jobSchedulesIds` falta o está vacía, si alguna programación no existe, o si falta o es inválida `date`.

#### Scenario: Una programación inexistente
- **WHEN** se envía `{"jobSchedulesIds": [101, 99999], "date": "2026-11-03"}` y la programación 99999 no existe
- **THEN** la respuesta es 422 con un cuerpo `{"error": "..."}` y no se crea ninguna programación

#### Scenario: Lista vacía
- **WHEN** se envía `{"jobSchedulesIds": [], "date": "2026-11-03"}`
- **THEN** la respuesta es 422 y no se crea ninguna programación

### Requirement: Representación de un día publicado
Un día publicado SHALL representarse como `{date, publishedAt, publishedBy}`. `date` es la fecha `YYYY-MM-DD`. `publishedAt` es el momento de la publicación en ISO 8601 UTC (`YYYY-MM-DDTHH:mm:ssZ`). `publishedBy` es el nombre del usuario de la sesión que lo publicó.

#### Scenario: Día publicado
- **WHEN** Demo User publica el 2026-11-02 a las 16:05 UTC
- **THEN** el día se representa como `{"date": "2026-11-02", "publishedAt": "2026-11-02T16:05:00Z", "publishedBy": "Demo User"}`

### Requirement: Listar días publicados de un rango de fechas
`GET v2/job-management/published-days?from=YYYY-MM-DD&to=YYYY-MM-DD` SHALL devolver los días publicados entre `from` y `to`, ambos incluidos, ordenados por `date`. SHALL responder 422 si falta alguna fecha o es inválida.

#### Scenario: Semana con dos días publicados
- **WHEN** el 2026-11-02 y el 2026-11-03 están publicados y se envía `GET v2/job-management/published-days?from=2026-11-01&to=2026-11-07`
- **THEN** la respuesta es 200 con esos dos días

#### Scenario: Fecha inválida
- **WHEN** se envía `GET v2/job-management/published-days?from=2026-13-01&to=2026-11-07`
- **THEN** la respuesta es 422 con un cuerpo `{"error": "..."}`

### Requirement: Publicar un día
`PUT v2/job-management/published-days/{date}` SHALL publicar el día y responder 200 con su representación. `publishedBy` SHALL tomarse del usuario de la sesión, no del cuerpo de la petición. Si el día ya estaba publicado, SHALL responder 200 con la representación guardada, sin cambiarla. SHALL responder 422 si `date` es inválida.

#### Scenario: Publicar
- **WHEN** Demo User envía `PUT v2/job-management/published-days/2026-11-02` y ese día no estaba publicado
- **THEN** la respuesta es 200 con `publishedBy` "Demo User" y el día aparece en `GET v2/job-management/published-days`

#### Scenario: Publicar dos veces
- **WHEN** el 2026-11-02 se publicó a las 16:05 y se vuelve a enviar `PUT v2/job-management/published-days/2026-11-02`
- **THEN** la respuesta es 200 con `publishedAt` "2026-11-02T16:05:00Z"

### Requirement: Despublicar un día
`DELETE v2/job-management/published-days/{date}` SHALL despublicar el día y responder 204 sin cuerpo, también si no estaba publicado. SHALL NOT cambiar ninguna programación. SHALL responder 422 si `date` es inválida.

#### Scenario: Despublicar
- **WHEN** el 2026-11-02 está publicado y se envía `DELETE v2/job-management/published-days/2026-11-02`
- **THEN** la respuesta es 204, el día ya no aparece en `GET v2/job-management/published-days` y sus programaciones no cambian

### Requirement: Persistencia de días publicados
Los días publicados SHALL guardarse en una tabla nueva con una fila como máximo por fecha. SHALL NOT modificarse la estructura de las tablas existentes `jobs`, `employees`, `job_schedules`, `job_schedule_employees` y `employee_absences`.

#### Scenario: Instalación del esquema
- **WHEN** se aplica el esquema de este cambio en la base de datos MySQL
- **THEN** existe la tabla de días publicados y las columnas de las tablas existentes quedan igual que antes

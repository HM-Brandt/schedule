# Spec Delta

## ADDED Requirements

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

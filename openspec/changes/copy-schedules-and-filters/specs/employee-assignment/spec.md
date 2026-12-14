# Spec Delta

## ADDED Requirements

### Requirement: Filtro de empleados por día
El panel de empleados SHALL mostrar, bajo su título, siete recuadros de domingo a sábado de la semana visible. Cada uno lleva la inicial del día y el número de empleados del panel por asignar ese día, es decir, sin programaciones ni ausencia. El del día actual SHALL distinguirse con un borde. Pulsar un recuadro SHALL activar el filtro de ese día y pulsarlo otra vez SHALL quitarlo. Al cambiar de semana, el filtro SHALL quitarse.

#### Scenario: Contador del martes
- **WHEN** el panel tiene diez empleados, el martes seis tienen programaciones y uno está ausente
- **THEN** el recuadro del martes indica 3 y su texto accesible es "Tue: 3 unassigned"

#### Scenario: Quitar el filtro
- **WHEN** el filtro del martes está activo y la persona vuelve a pulsar el martes
- **THEN** el panel muestra a todos los empleados

#### Scenario: Cambio de semana
- **WHEN** el filtro del martes está activo y la persona pasa a la semana siguiente
- **THEN** ningún recuadro está activo y el panel muestra a todos los empleados

### Requirement: Lista filtrada por día
Con el filtro de un día activo, el panel SHALL mostrar solo a los empleados por asignar ese día, en el orden habitual del panel, y después, atenuados, a los ausentes ese día con su tipo de ausencia. Los empleados con al menos una programación ese día SHALL NOT mostrarse. Si no queda nadie por asignar, SHALL mostrarse "Everyone is assigned on <día>". Asignar a un empleado SHALL sacarlo de la lista filtrada.

#### Scenario: Martes con un ausente
- **WHEN** el filtro del martes está activo, Ana y Bruno no tienen programaciones el martes, Carla tiene una y Luis tiene vacaciones el martes
- **THEN** el panel muestra a Ana y a Bruno, y al final a Luis atenuado con "Vacation", y no muestra a Carla

#### Scenario: Asignar desde la lista filtrada
- **WHEN** el filtro del martes está activo y la persona arrastra a Ana a una programación del martes
- **THEN** Ana deja de aparecer en el panel y el recuadro del martes baja en uno

#### Scenario: Todos asignados
- **WHEN** el filtro del martes está activo y todos los empleados del panel tienen programaciones o ausencia el martes
- **THEN** el panel muestra "Everyone is assigned on Tue" y los ausentes atenuados

### Requirement: Horas en el detalle de una programación
El detalle de una programación SHALL mostrar, junto al nombre de cada empleado asignado, sus horas trabajadas en la semana visible, con el mismo dato y formato que el panel (`<horas> h`, con un decimal como máximo). Un empleado sin horas en la respuesta SHALL mostrar `0 h`. Mientras cargan las horas, o si la petición falla, el detalle SHALL NOT mostrar horas.

#### Scenario: Ana con 32.5 horas
- **WHEN** Ana trabajó 32.5 horas en la semana visible y la persona abre el detalle de una programación con Ana
- **THEN** el detalle muestra "Ana López · 32.5 h"

#### Scenario: Falla al cargar las horas
- **WHEN** la petición de horas responde con error y la persona abre el detalle
- **THEN** el detalle muestra a los empleados sin horas y sin alerta

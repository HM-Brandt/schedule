# Spec Delta

## MODIFIED Requirements

### Requirement: Empleados en la tarjeta
Con "Full names" activado, cada tarjeta SHALL mostrar el nombre completo de todos los empleados asignados, sin recortarlos. Con "Full names" desactivado y en teléfono, cada tarjeta SHALL mostrar los empleados asignados con sus iniciales, y el nombre completo al pasar el puntero o en el detalle; si hay más empleados de los que caben, SHALL mostrar los primeros y un indicador "+N" con el resto. Una tarjeta sin empleados SHALL indicarlo visualmente.

#### Scenario: Muchos empleados
- **WHEN** "Full names" está desactivado, una programación tiene seis empleados y la tarjeta tiene espacio para cuatro
- **THEN** la tarjeta muestra cuatro iniciales y el indicador "+2"

#### Scenario: Muchos empleados con nombres completos
- **WHEN** "Full names" está activado y una programación tiene seis empleados
- **THEN** la tarjeta muestra los seis nombres completos y ningún indicador "+N"

#### Scenario: Arrastrar desde un nombre completo
- **WHEN** "Full names" está activado y la persona arrastra el nombre de Ana de una tarjeta a otra
- **THEN** Ana queda retirada de la primera y asignada a la segunda

## ADDED Requirements

### Requirement: Número de empleados en la tarjeta
El encabezado de cada tarjeta con empleados SHALL mostrar cuántos tiene asignados, junto a la hora de inicio y con un texto accesible, por ejemplo "3 employees". El número SHALL contar a todos los asignados, incluidos los inactivos, y SHALL actualizarse al asignar o retirar. SHALL mostrarse en todas las disposiciones. Una tarjeta sin empleados SHALL NOT mostrar el número.

#### Scenario: Seis empleados
- **WHEN** una programación tiene seis empleados
- **THEN** el encabezado de su tarjeta muestra 6

#### Scenario: Asignar un empleado
- **WHEN** una programación tiene dos empleados y la persona le asigna otro
- **THEN** el encabezado de su tarjeta pasa de 2 a 3

#### Scenario: Sin empleados
- **WHEN** una programación no tiene empleados
- **THEN** la tarjeta muestra "No employees" y ningún número

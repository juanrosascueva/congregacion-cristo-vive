# Piloto de Personas, familias y calendario

La aplicación usa la misma base de adolescentes. El directorio y el calendario se muestran a los responsables autorizados cuando se habilita una sede desde Convex.

## Preparar y habilitar

1. Crear un respaldo de Convex con archivos. Comparar los conteos de adolescentes, asistencia, encargados y bitácora antes y después del despliegue.
2. Desplegar las funciones con el esquema compatible. Ejecutar `migration:configureChurch` con el ID de la sede verificada y `enablePilot: false`.
3. Ejecutar `teens:migratePeopleEnrollments`. Mientras `done` sea falso, ejecutar de nuevo con el valor devuelto en `cursor`. La migración reutiliza los IDs existentes y conserva el historial de asistencia. Las fichas sin sede siguen disponibles en su vista anterior.
4. Publicar la aplicación desde `main`. Confirmar la sede y los responsables. Ejecutar de nuevo `migration:configureChurch` con `enablePilot: true` para mostrar el directorio y el calendario. Volver a `false` cierra el acceso a estos módulos y a los enlaces de visitas, conservando los registros.

Las configuraciones y migraciones son funciones internas. Se administran con el acceso de Convex, fuera de la aplicación y MCP. La configuración carga una sola organización hasta que los módulos anteriores a este piloto tengan su propio aislamiento.

## Verificación reproducible

En una copia de trabajo temporal, sin archivos ni variables de entorno de producción, iniciar Convex anónimo con `CONVEX_AGENT_MODE=anonymous`. Desde el repositorio ejecutar `node scripts/check-church-pilot.mjs RUTA_TEMPORAL http://127.0.0.1:3210` con el puerto que indicó Convex. El script requiere una base anónima vacía, crea datos ficticios y comprueba migración, permisos, visitas, familias, recurrencia y asistencia.

## Uso del equipo

- **Personas y familias** reúne fichas, vínculos familiares, etapas, consentimientos y grupos. Los datos de identidad de una ficha vinculada a Adolescentes se editan en el expediente original.
- **Visitas recibidas** permite emitir un enlace con QR y revisarlo antes de crear una ficha. El formulario es para adultos. Los enlaces vencen en siete días y las solicitudes pendientes pierden sus datos personales al vencer su plazo de revisión de 30 días.
- **Calendario** muestra las actividades nuevas y las reuniones de adolescentes. Las series semanales admiten hasta 16 fechas. Las marcas del calendario se registran sobre fichas de Personas y familias.
- **Formación** administra escuelas, cursos, requisitos y ediciones. Crea una edición, asigna un facilitador por su correo e inscribe fichas del directorio. Las clases aparecen en Calendario. El facilitador registra asistencia y evalúa las respuestas antes de cerrar la edición.
- **Mis cursos** muestra solo las inscripciones de la ficha vinculada a la cuenta. Crea una cuenta con rol Miembro en Administración y vincúlala desde la edición usando el mismo correo registrado en la ficha. El certificado se emite después del cierre si la persona asistió a todas las clases requeridas y aprobó las evaluaciones.
- Instala Cristo Vive desde el menú del navegador en equipos compatibles. La aplicación necesita conexión para consultar y guardar datos.
- **Plan y servidores** aparece en los cultos y ensayos del Calendario. Guarda la escaleta y asigna funciones por correo de una cuenta activa. Cada servidor puede confirmar o rechazar desde **Mis turnos**. Los coordinadores pueden cancelar una asignación y dar el turno a otra persona.

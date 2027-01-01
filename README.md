# Tablero compartido

Aplicación privada en español para dos personas. Utiliza React, Cloudflare Workers y D1 para el tablero, y Firebase Authentication para las cuentas. El tablero puede mostrar una copia local de la última consulta autorizada sin conexión; guardar cambios requiere conexión.

La sección **Eventos** ofrece un calendario separado con eventos compartidos o privados, repeticiones y edición de una ocurrencia o de toda la serie. En escritorio presenta el mes con sus eventos; en móvil muestra el mes y la agenda del día seleccionado, siguiendo el [diseño aprobado](specs/011-events-calendar/design.md). La copia autorizada también está disponible sin conexión en modo de solo lectura. Una copia obtenida antes de un cambio de visibilidad puede permanecer en un dispositivo desconectado hasta que vuelva a sincronizarse.

Los recordatorios de eventos se programan 24 horas antes y al inicio. Las notificaciones requieren un dispositivo compatible y con permiso; en iPhone pueden requerir instalar la aplicación en la pantalla de inicio. Su envío es de mejor esfuerzo y no garantiza la recepción; un reintento puede repetir un envío. La recuperación excluye recordatorios con más de 24 horas de retraso. Una prueba local de 25 tareas y 25 eventos simultáneos tardó hasta cuatro minutos simulados en enviar todos los avisos al transporte de prueba. La capacidad real y la viabilidad en el plan gratuito aún no están verificadas: no se debe considerar superado el requisito de publicación hasta completar las mediciones descritas en [validation.md](specs/011-events-calendar/validation.md).

## Desarrollo local

Requisitos: make, `ps`, Node.js 22.12 o superior compatible con las dependencias fijadas, pnpm 12.16.1, OpenSSL en el PATH y las dependencias de Playwright. Las pruebas generan certificados temporales; no se almacenan claves privadas en el repositorio. Todo el siguiente flujo usa el proyecto de demostración `demo-shared-task-board` y D1 local:

```sh
pnpm install --frozen-lockfile
cp .env.example .env.local
cp .dev.vars.example .dev.vars.local
pnpm exec playwright install
make serve
```

El comando prepara D1 local y las cuentas de demostración, inicia el emulador y la aplicación, y detiene los servicios que inició al pulsar Ctrl-C. Requiere libres los puertos 9099, 4000, 8787 y 5173. También se puede iniciar manualmente:

```sh
pnpm exec firebase emulators:start --only auth --project demo-shared-task-board
```

En otra terminal:

```sh
pnpm exec wrangler d1 migrations apply shared-task-board --local --env local
pnpm run seed:local
pnpm run dev
```

Abre `http://127.0.0.1:5173`. Las cuentas de prueba y sus contraseñas locales están en [scripts/README.md](scripts/README.md). El seeder rechaza proyectos que no sean el de demostración, utiliza únicamente D1 local y conserva los identificadores y la revisión al reiniciar el emulador. Los cambios de nombre o de estado de un integrante incrementan la revisión del tablero.

## Pruebas

Ejecuta `make test` con los requisitos y archivos de configuración locales descritos arriba. Comprueba tipos y ejecuta las pruebas unitarias y de integración. Después compila y ejecuta en paralelo los cinco proyectos de navegador, con un proceso de Playwright, un emulador de autenticación, un Worker y una base D1 temporal por proyecto. Los informes JSON y las trazas de cada proyecto quedan en `test-results/<proyecto>/`. El comando requiere libres los puertos 8787–8791, 9099–9103, 9400–9404 y 9500–9504.

Para diagnosticar fallos en una sola ejecución de Playwright, usa `TEST_BROWSER_SERIAL=1 make test`. Este modo usa la configuración de desarrollo y requiere libres los puertos 9099, 4000 y 8787.

También puedes ejecutar las comprobaciones manualmente con el emulador activo y la base local migrada y preparada:

```sh
pnpm run typecheck
pnpm run test:unit
pnpm run test:integration
pnpm run build
pnpm run preview:worker
```

Ejecuta `pnpm run test:browser` en otra terminal con el Worker compilado en `127.0.0.1:8787`. Cierra el Worker de `pnpm run dev` antes de iniciar la vista previa para evitar conflictos de puerto. Los resultados y verificaciones pendientes se registran en [validation.md](specs/001-shared-task-board/validation.md).

## Calidad del código

Con Node ^22.12.0, ^24.0.0 o >=26.0.0 y pnpm 12.16.1, instala primero las dependencias con `pnpm install --frozen-lockfile`. Estas comprobaciones no requieren servicios locales ni credenciales.

- `make lint` comprueba ESLint, formato y tipos sin modificar archivos.
- `make format` aplica correcciones automáticas de ESLint y Prettier, y después ejecuta todas las comprobaciones. Revisa los cambios antes de guardarlos en un commit.
- Para ejecutar etapas individuales están disponibles `pnpm run lint`, `pnpm run lint:fix`, `pnpm run format:check`, `pnpm run format`, `pnpm run typecheck` y `pnpm run quality`. `format` solo ejecuta Prettier; `quality` ejecuta las comprobaciones sin escribir archivos.

ESLint cubre JavaScript y TypeScript mantenidos, con análisis de tipos estricto para TypeScript; JavaScript no recibe análisis de tipos. Prettier cubre archivos compatibles dentro del alcance, incluidos TS/JS, JSON/JSONC, YAML, CSS, HTML, SVG y webmanifest. Excluye todos los archivos Markdown (`*.md`) y todo el contenido de `specs/` y `.specify/`, incluidos sus archivos que no son Markdown. SQL, Makefiles, scripts de shell y archivos binarios tampoco están cubiertos por el formateador.

Se excluyen `.agents/`, dependencias, archivos generados, cachés, resultados de pruebas, estado local, secretos y archivos de bloqueo administrados por el gestor de paquetes. `AGENTS.md` está protegido contra escritura automática. Las excepciones para datos deliberadamente inválidos deben ser específicas y justificadas junto al código; no desactives reglas estrictas para todo el proyecto. Los comandos no instalan dependencias automáticamente.

## Migraciones D1

Escribe y revisa manualmente los archivos SQL numerados en `migrations/`. Con las dependencias instaladas y la configuración D1 local de `wrangler.jsonc`, aplica las migraciones pendientes a la base local con `make migrate` o `make migrate ENV=local`. Repetir el comando cuando no hay migraciones pendientes informa que no hay nada por aplicar.

Para aplicar migraciones a la base remota de desarrollo, un operador autorizado debe revisar el SQL y la configuración `env.dev` de Wrangler, confirmar el identificador de D1 y proporcionar sus credenciales de Cloudflare externamente. Después puede ejecutar `make migrate ENV=dev`. El comando aplica las migraciones pendientes sin una confirmación interactiva adicional; una selección vacía o desconocida falla sin cambiar de destino. Las migraciones remotas son una operación independiente de la publicación.

### Despliegue y reversión de tareas privadas

Antes de habilitar tareas privadas, respalda la base D1 y aplica en orden las migraciones `0004_private_tasks.sql` y `0005_mutation_guard.sql` a la base prevista. Después publica juntos el Worker compatible y su interfaz. Comprueba con ambas cuentas la visibilidad, las revisiones y los destinatarios de notificaciones conforme a [quickstart.md](specs/007-private-tasks/quickstart.md).

Una vez creada una tarea privada, utiliza únicamente una versión del Worker compatible con tareas privadas para una reversión. Si no hay una versión compatible disponible, detén el tráfico de tareas mientras restauras el servicio. Un Worker anterior a esta función puede mostrar tareas privadas a la otra cuenta.

### Despliegue y reversión del tablero simplificado

Antes de desplegar el tablero simplificado, respalda la base D1 y aplica la migración `0007_simplify_task_status.sql` junto con la publicación coordinada del Worker compatible (`PATCH /api/tasks/:id` y validación de dos estados: `todo` / **Pendiente** y `completed` / **Completada**) y su interfaz (**Todas / Compartidas / Privadas**, grupos **Vencidas**, **Esta semana**, **Más adelante** y **Hechas**, control circular de estado, edición desde el título y eliminación con confirmación). La migración convierte los estados anteriores `in_progress` y `blocked` a `todo`, conserva identidades, fechas límite y ciclos de notificación, y exige los dos estados canónicos en escrituras futuras.

No publiques un Worker o cliente anterior al esquema de dos estados contra una base migrada con `0007_simplify_task_status.sql`, ya que las escrituras con estados retirados serán rechazadas por la base de datos. En el cliente, las copias locales sin conexión con estados anteriores se normalizan automáticamente a `todo` (**Pendiente**) al leerse. Comprueba el flujo completo conforme a [quickstart.md](specs/009-simplify-task-board/quickstart.md).

### Calendario de eventos

Para pruebas locales aplica todas las migraciones pendientes, incluidas `0008_events.sql`, `0009_event_reminders.sql` y `0010_event_mutation_tokens.sql`, antes de sembrar las cuentas. Antes de cualquier migración remota, respalda D1 y revisa el destino y el SQL como se indica arriba. El Worker usa el programador por minuto y la configuración de notificaciones del entorno; la vista previa local no ejecuta automáticamente ese programador. El diseño, los escenarios de aceptación y las limitaciones pendientes están en [quickstart.md](specs/011-events-calendar/quickstart.md) y [validation.md](specs/011-events-calendar/validation.md).

## Publicación en desarrollo

`make deploy ENV=dev` compila en modo de producción y publica únicamente en el entorno `dev` de Wrangler. Antes de ejecutarlo, revisa el Worker, la carpeta de activos `dist`, la base D1 y el proyecto Firebase de `env.dev` en `wrangler.jsonc`; proporciona autorización de Cloudflare por los medios habituales de Wrangler. Configura `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN` y `VITE_USE_AUTH_EMULATOR=false` en el entorno o en `.env.dev`. El proyecto del cliente debe coincidir con `FIREBASE_PROJECT_ID` del Worker. Vite también carga `.env.local`; los valores de `.env.dev` tienen prioridad sobre `.env.local`; `.env.dev.local` y las variables del entorno tienen prioridad sobre `.env.dev`, así que comprueba que no queden valores del emulador en la configuración efectiva.

Ejemplo de `.env.dev` (usa los valores de la aplicación web del proyecto Firebase):

```dotenv
VITE_FIREBASE_PROJECT_ID=couple-task-scheduler
VITE_FIREBASE_API_KEY=<clave-web-de-firebase>
VITE_FIREBASE_AUTH_DOMAIN=<dominio-de-autenticacion>
VITE_USE_AUTH_EMULATOR=false
```

Revisa y aplica las migraciones remotas por separado con `make migrate ENV=dev` cuando corresponda. La publicación no las aplica. El comando de publicación requiere una selección explícita, rechaza configuraciones incompletas antes de compilar y muestra el paso fallido sin imprimir su salida; para investigar errores, ejecuta el paso correspondiente de forma controlada.

## Producción

La configuración de producción requiere un proyecto Firebase propio, exactamente dos cuentas creadas de forma privada, sus UID y nombres en las dos filas D1, y un identificador de base real en Wrangler. Configura `FIREBASE_PROJECT_ID` y las variables `VITE_FIREBASE_*`; compila con `pnpm run build:production` sin activar `VITE_USE_AUTH_EMULATOR`. La entrada Worker de producción rechaza el modo de emulador. La entrada `src/worker/local.ts` es solo para el entorno de desarrollo local.

Mantén las migraciones y `board_metadata.revision` al actualizar el servicio. Cambios administrativos a nombres o habilitación de integrantes incrementan la revisión mediante una migración; nunca registres contraseñas, tokens ni contenido de tareas. Antes de publicar, verifica con un token firmado real de una cuenta autorizada y otra no autorizada, revisa cuotas de Workers/D1 y comprueba el consumo real. El almacenamiento del navegador puede estar deshabilitado, lleno o ser eliminado por el sistema; en esos casos la copia sin conexión puede no estar disponible. Los fallos de cuota o red se muestran como errores de sincronización.

### Publicación automática desde `develop`

GitHub Actions ejecuta `make migrate ENV=dev` y después `make deploy ENV=dev` cuando `Checks` termina correctamente en cada push a `develop`, incluidos los merges de pull requests. Si falla la migración, no se publica el Worker. Si falla la publicación, las migraciones ya aplicadas permanecen en la base de datos. Los eventos de pull request solo ejecutan los checks. Los runs de una misma referencia se procesan de uno en uno para que dos publicaciones a `dev` no se solapen. Las migraciones deben ser compatibles con el Worker actualmente publicado hasta que se complete la nueva publicación.

En **Settings → Environments**, crea el entorno `dev` y permite publicaciones desde la rama `develop`. Agrega estos valores al entorno antes del primer push que incluya el workflow:

- **Environment secrets** — `CLOUDFLARE_ACCOUNT_ID` y `CLOUDFLARE_API_TOKEN`. Usa la plantilla **Edit Cloudflare Workers** y limita el token a la cuenta que aloja el Worker de desarrollo.
- **Environment variables** — `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_API_KEY` y `VITE_FIREBASE_AUTH_DOMAIN`, con los valores de la aplicación web Firebase que usa `env.dev`.

El token de Cloudflare del entorno `dev` necesita permisos para aplicar migraciones a D1 además de publicar el Worker. Las migraciones también se pueden ejecutar manualmente por separado con `make migrate ENV=dev`.

### Comprobación controlada antes de publicar

1. Revisa que la compilación de producción no active el emulador y que el Worker use el ID exacto del proyecto Firebase previsto. Aplica las migraciones al D1 correcto y verifica que existan exactamente las dos filas de integrantes con sus UID reales y habilitados.
2. En un cliente privado de confianza, inicia sesión con una cuenta autorizada y obtén su token de Firebase de forma temporal. Usa un cliente HTTP que no registre cabeceras para consultar `GET /api/partners` y `GET /api/tasks` con ese token en `Authorization: Bearer …`. Comprueba las respuestas 200, las dos identidades autorizadas, `Cache-Control: no-store` y el ETag del tablero.
3. Repite la consulta sin token y con un token válido de una cuenta no autorizada; deben devolver 401 y 403 respectivamente, sin contenido de tareas. Comprueba que el mismo token autorizado deja de acceder tras deshabilitar su fila y que un `If-None-Match` coincidente tampoco evita la autorización. Restaura la habilitación solo mediante la operación administrativa prevista, que debe incrementar la revisión.
4. Descarta los tokens, elimina cualquier captura temporal y comprueba que los registros no contienen credenciales ni contenido de tareas. Mide CPU y filas en el entorno real antes de aceptar la capacidad de producción.

La limpieza local utiliza IndexedDB y marcadores de respaldo en el almacenamiento local o una cookie. Si todos estos mecanismos fallan al mismo tiempo durante el cierre de sesión, no se puede conservar una señal de limpieza pendiente después de cerrar todas las pestañas; se ha elegido mantener la reapertura sin conexión y aceptar ese caso excepcional. Revisa [validation.md](specs/001-shared-task-board/validation.md) antes de considerar completa la garantía de privacidad sin conexión.

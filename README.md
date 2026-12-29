# Gestor de reservas

Aplicación web para que un equipo pequeño comparta recursos (laptops, dispositivos, vehículos, salas) y los reserve sin
choques, incluso si dos personas confirman en el mismo instante.

![Tablero con los ítems y sus reservas](docs/tablero.png)

- [ARCHITECTURE.md](ARCHITECTURE.md): decisiones de diseño, modelo de datos y cómo se evita la doble reserva.
- [docs/SPEC.md](docs/SPEC.md): requisitos con sus pruebas, decisiones y etapas del desarrollo.
- [AI_LOG.md](AI_LOG.md): cómo se usó la IA, qué se le corrigió y cómo se verificó.

## Levantar

Solo hace falta Docker con Compose.

```bash
docker compose up --build
```

Abre http://localhost:8080 e ingresa como `admin`, o escribe cualquier usuario nuevo para crearlo. La primera vez se cargan
ítems y reservas de ejemplo. Para empezar de cero: `docker compose down -v`.

Las opciones (puerto, contraseñas, datos de ejemplo) están en [.env.example](.env.example).

## Comprobar que no hay doble reserva

**Con un comando.** Con la aplicación arriba, 50 usuarios piden el mismo ítem y horario a la vez, por HTTP. Falla si no gana
exactamente uno.

```bash
docker compose run --build --rm race
```

**A mano, con dos dispositivos en la misma red.** Abre la aplicación a la red local y entra desde cada uno con un usuario
distinto:

```bash
HOST_BIND=0.0.0.0 docker compose up --build
# http://<IP de tu computador>:8080      macOS: ipconfig getifaddr en0      Linux: hostname -I
```

Quien llega segundo ve quién tomó el horario y puede usar el siguiente espacio libre. El administrador ve ambos intentos en el
registro.

## Pruebas

Usan una base de datos propia, en memoria, y no tocan la de la aplicación.

```bash
docker compose -f compose.test.yaml run --build --rm tests   # reglas, componentes y API contra Postgres
docker compose -f compose.test.yaml run --build --rm e2e     # navegador (Playwright), con varias sesiones a la vez
docker compose -f compose.test.yaml down
```

| Nivel | Qué cubre |
|---|---|
| Unitarias y componentes | Estados, permisos, escala horaria, búsqueda, formularios |
| Integración con Postgres | 100 solicitudes simultáneas, idempotencia, mantención, permisos del rol de base de datos |
| Navegador | Dos personas reservando a la vez, reintento tras perder la conexión, ciclo de vida completo, teléfono |

## Alcance

**Incluido**

- **Tablero** tipo Gantt por día o semana. En el teléfono, una tarjeta por ítem.
- **Ítems** con características libres (patente, número de serie, color), búsqueda tolerante a errores de tipeo y filtro por
  categoría.
- **Reservas** de uso o de mantención, desde ahora o a futuro. Se cancelan antes de empezar y se finalizan antes de tiempo.
- **Mantención sobre reservas existentes:** solo el administrador, que ve cuáles se verán afectadas y confirma con un motivo.
- **Liberación:** una mantención vencida mantiene bloqueado el ítem hasta que un administrador la extiende o la libera.
- **Registro** de acciones y de intentos rechazados por choque de horario.

| Quién | Puede |
|---|---|
| Cualquier usuario | Agregar ítems, reservar, programar mantención en horarios libres, cancelar o finalizar lo suyo |
| Administrador | Además: actuar sobre cualquier reserva, desplazar reservas por mantención, extender, liberar y ver el registro |

**Fuera de alcance, a propósito**

| Qué | Por qué |
|---|---|
| Contraseñas | El usuario identifica a cada persona para probar la concurrencia. **No es seguridad real:** cualquiera puede ingresar como `admin` |
| Editar o borrar ítems | Lo central es la agenda. El modelo lo permite sin cambios |
| Zonas horarias | El equipo comparte una. Los instantes se guardan en UTC y se muestran en la hora del dispositivo |
| Límites de duración o por usuario | No los pide el problema, y cada equipo tendría los suyos |
| Notificaciones | El tablero se actualiza solo cada 5 segundos |

## Estructura

```
prisma/        modelo y migración, con las restricciones de Postgres
src/shared/    reglas, validaciones y códigos de error que comparten la API y la interfaz
src/server/    API en Hono
src/web/       interfaz en React
scripts/       preparación de la base, datos de ejemplo y prueba de carrera
tests/         unit, web, integration, e2e
```

## Derechos

© 2026 Martin Salinas. Desarrollado como prueba técnica. El autor conserva los derechos; se autoriza su uso solo para fines de
evaluación. Las dependencias y los componentes de shadcn/ui mantienen sus propias licencias.

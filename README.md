# Parque Tenis Club · web y torneos

[![CI](https://github.com/ndelorte/parque-tenis-club-liga-invierno/actions/workflows/ci.yml/badge.svg)](https://github.com/ndelorte/parque-tenis-club-liga-invierno/actions/workflows/ci.yml)

Web y sistema de torneos de un club de tenis de Quilmes, **en producción: [parquetenisclub.com.ar](https://www.parquetenisclub.com.ar)**.

| Inicio | Circuito del Parque |
|---|---|
| ![Inicio con las competencias en juego](product/capturas/home-escritorio.png) | ![Calendario anual del circuito](product/capturas/circuito-escritorio.png) |

| Liga de Verano | En el celular |
|---|---|
| ![Tabla de posiciones y próxima fecha](product/capturas/liga-escritorio.png) | <img src="product/capturas/liga-celular.png" alt="Liga de Verano en el celular" width="240"> |

## Qué problema resuelve

El club no tenía web propia. El fixture, los resultados y las posiciones circulaban por grupos de WhatsApp, y la información se perdía. Ahora los jugadores consultan todo desde el celular, y la organización carga los datos en un panel sin depender de un desarrollador.

## Qué hace

- **Liga de Invierno y de Verano:** equipos, fixture, tabla de posiciones, playoffs, inscripción online y planillas en PDF.
- **Circuito del Parque:** torneos mensuales, con cuadros armados según la cantidad de inscriptos, repechaje y ranking anual.
- **Mid Master y Final Master:** zonas, semifinales y final. El Final Master suma el armado de zonas por ranking e imágenes para compartir.
- **Interparque:** partidos y tabla para los alumnos del club.
- **Paneles de administración** separados para la Liga, el Circuito e Interparque.

## Tecnologías

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · Supabase (PostgreSQL, Auth y RLS) · Zod · Vitest · Cypress · GitHub Actions · Vercel

## Decisiones técnicas

- **Las reglas deportivas son funciones puras, separadas de la interfaz y la base.** El armado de cuadros, los desempates y el ranking se prueban sin levantar nada (`lib/circuito`, `lib/tournament` y la mayor parte de `lib/playoffs`).
- **El formato del torneo es un dato, no código repetido.** El motor recibe una especificación que define qué se juega con 4, 5, 6-7 u 8 o más inscriptos ([reglas](product/reglas-circuito-del-parque.md)).
- **Las reglas de cada competencia están separadas.** Liga, Circuito, Mid Master e Interparque tienen sus propias tablas y su propio cálculo de posiciones, para que un cambio de reglas en una no rompa otra. Comparten lo que conviene: la ficha de jugador (salvo Interparque) y algunas utilidades. El Final Master reutiliza el modelo del Mid Master ([ADR-002](product/adr/ADR-002-mid-master-modulo-aislado.md), [ADR-006](product/adr/ADR-006-interparque-modulo-aislado.md)).
- **La escritura tiene una sola puerta.** Las migraciones no dejan políticas RLS de escritura para la clave pública ni para una sesión común: los paneles escriben desde el servidor, después de validar el rol ([migración 017](supabase/migrations/017_rls_solo_service_role.sql)). Un test revisa que ninguna migración nueva lo cambie.
- **Los datos privados van aparte.** El DNI que pide la inscripción nunca va en la tabla `players`, que es de lectura pública: se guarda en tablas sin acceso público (`liga_registration_players` y `player_private`).
- **La mayoría de las páginas públicas usan ISR**, para no consultar la base en cada visita.

Las decisiones de arquitectura están registradas en [`product/adr`](product/adr/README.md).

## Cómo correrlo

Requiere Node 22 o superior (el CI usa la 24) y un proyecto de Supabase propio.

```bash
npm install
cp .env.example .env.local   # completar con los datos de tu proyecto
npm run dev                  # http://localhost:3000
```

Antes del primer uso, aplicar en orden las migraciones de `supabase/migrations/`. **Limitación conocida:** hoy no se puede recrear la base completa solo con las migraciones. Cuatro tablas del Mid Master no tienen migración que las cree, y por eso fallan la `006_mid_master_editions` y las que dependen de ella. Entre ellas está la que cierra la escritura del Circuito (`010`): no uses una base armada a medias con datos reales. Los tests y el build corren sin base.

Para entrar a los paneles hace falta un usuario de Supabase Auth con `app_metadata: {"role": "admin"}`.

**No apuntes `.env.local` a una base real:** los scripts y las pruebas e2e escriben en ella.

### Datos de ejemplo locales

`CIRCUITO_FIXTURES=<escenario> npm run dev` muestra las pantallas del Circuito y los Master con datos inventados, sin base ni credenciales (`lib/fixtures/`). Escenarios: `en-juego`, `inicio`, `inscripcion-abierta`, `varias-inscripciones`, `varios-en-juego`, `tres-en-juego`, `sin-torneo`, `proximo-con-inscripcion`, `proximos-con-inscripcion`, `master-en-juego`, `americanos`, `americanos-abiertos`, `sin-migracion-035`, `perfiles`, `vacio`.

- Solo funciona con `next dev` y sin `VERCEL` ni `VERCEL_ENV` (`lib/fixtures/mode.ts`): nunca en producción, en vistas previas ni en un build. `vercel env pull` agrega `VERCEL_ENV` a `.env.local` y deja el modo apagado.
- Reemplaza la fuente entera en `createPublicClient()`, sin mezclar: Liga e Interparque se ven vacías, salvo en `perfiles`, el único con los perfiles de jugador prendidos. No poner condiciones de fixtures en páginas ni componentes.
- Con el modo activo, `createAdminClient()` y `createClient()` de servidor lanzan: el panel no puede leer ni guardar en la base real.
- Los nombres son inventados (apellidos de árboles). Nunca usar personas de la base ni de los documentos.
- Una columna nueva se agrega también a los datos de ejemplo; hasta entonces el cliente devuelve el mismo error que la base sin la migración (`42703`).
- Las fechas son relativas a hoy. En enero la Carrera solo tiene el torneo en juego (un Grand Slam); el año anterior está completo. Los puntos en vivo se ven desde 2027.
- No dejarla en `.env.local` al correr Cypress: los e2e verían los ejemplos.

## Tests

```bash
npm test            # Vitest
npm run typecheck
npm run lint
```

Hay 1.190 tests unitarios en 114 archivos (diciembre de 2026). Cada PR corre lint, tipos, tests y build. El flujo del Final Master tiene además una prueba de punta a punta con Cypress.

La carga de datos, las pruebas e2e y el deploy están en [`product/operacion.md`](product/operacion.md).

## Estructura

```
app/          páginas públicas, paneles y server actions
components/   componentes de React
lib/          reglas de cada competencia, acceso a datos y utilidades
supabase/     migraciones y seeds
scripts/      importadores y mantenimiento de datos
product/      reglas, modelo de datos y decisiones (ADR)
```

## Qué aprendí

- **Tener sesión no es tener permiso.** Las primeras políticas de la base dejaban escribir a cualquier usuario autenticado, sin pasar por el panel. Las migraciones posteriores las sacan: la escritura queda del lado del servidor, que antes valida el rol.
- **Actualizar cuando algo cambia, no cada tantos segundos.** Las páginas públicas se regeneraban cada 60 segundos con las visitas y consumían CPU en Vercel. Ahora se regeneran cuando el panel guarda un cambio, con una hora de intervalo como respaldo.
- **La validación que cuenta es la del servidor.** Al cargar una serie se podía guardar un ganador que contradecía el resultado. Ahora el servidor lo rechaza y dice en qué cancha está el error.

## Cómo se hizo

Lo desarrolla y mantiene Nicolas Delorte, estudiante de Ingeniería en Sistemas (UTN FRBA) y dueño del club. Se programa con asistencia de IA (Claude Code), como muestran los coautores de los commits.

## Licencia

El código se publica con [licencia MIT](LICENSE). El nombre, los logos y las fotos del club y de los sponsors no están incluidos: ver [NOTICE](NOTICE.md).

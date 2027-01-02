# CLAUDE.md — Parque Tenis Club Web

Guía de referencia rápida para Claude Code. Leer antes de modificar cualquier archivo.

---

## Qué es este proyecto

Web real para **Parque Tenis Club** (Argentina). Secciones:

1. **Landing institucional pública** (`/`) — vitrina del club con CTA a WhatsApp.
2. **Liga Invierno/Verano** (`/ligas-invierno-verano`) — selector de ediciones (Invierno/Verano, pasada/activa/próxima), torneo por equipos con fixture, tabla y resultados.
3. **Circuito del Parque** (`/circuito-del-parque/especiales/[edition]`) — torneos individuales; Mid Master y Final Master son "torneos especiales" (ediciones) dentro de esta sección.
4. **Interparque** (`/interparque`) — modalidad de partidos de single exclusiva para alumnos del club: reglas, tabla de posiciones y partidos jugados.
5. **Paneles admin privados** (`/panel-liga`, `/panel-circuito`, `/panel-interparque`) — solo para organizadores autenticados.

---

## Documentación del producto

**Si no sabés qué archivo leer para una tarea puntual, empezá por
`/product/context-index.md`.**

| Archivo | Contenido |
|---------|-----------|
| `/product/context-index.md` | Mapa "tarea → qué documento leer" |
| `/product/PRD_PARQUE_TENIS_LIGA_INVIERNO.md` | Fuente de verdad. Leer primero. |
| `/product/vision.md` | Objetivos, usuarios, alcance del MVP |
| `/product/reglas-liga-invierno.md` | Reglas deportivas de Liga de Invierno (canónico) |
| `/product/reglas-mid-master.md` | Reglas deportivas de Mid Master (canónico) |
| `/product/reglas-interparque.md` | Reglas deportivas de Interparque (canónico) |
| `/product/reglas-perfil-jugador.md` | Reglas del perfil de jugador: historial, récord, cara a cara, visibilidad (canónico) |
| `/product/reglas-parque-coin.md` | Reglas de Parque Coin, la moneda del club (canónico) |
| `/product/plan-circuito-2027.md` | Plan por etapas de Circuito 2027 |
| `/product/investigacion-circuito-2027.md` | Hallazgos y decisiones D1–D34 de Circuito 2027 |
| `/product/reglas.md` | Principios y restricciones de desarrollo |
| `/product/modelo-datos.md` | Esquema de tablas Supabase |
| `/product/adr/` | Decisiones de arquitectura aceptadas (por qué, no qué) |
| `/product/backlog.md` | Tareas organizadas por sprint |
| `/product/open-questions.md` | Gaps sin resolver — no implementar sin respuesta |

---

## Stack

| Capa | Tecnología |
|------|------------|
| Framework | Next.js 16 (App Router) |
| Lenguaje | TypeScript estricto |
| Estilos | Tailwind CSS + shadcn/ui |
| Base de datos | Supabase Postgres (Sprint 6+) |
| Auth | Supabase Auth (Sprint 7+) |
| Forms | React Hook Form + Zod |
| Tests | Vitest |
| Deploy | Vercel |

---

## Estructura de carpetas

```
/
├── app/                          # Next.js App Router
│   ├── layout.tsx                # Root layout (fuente, colores base)
│   ├── page.tsx                  # Home /
│   ├── ligas-invierno-verano/     # Selector + ediciones de Liga Invierno/Verano
│   │   ├── page.tsx               # Selector de ediciones
│   │   ├── [season]/page.tsx      # Vista de una edición según status
│   │   ├── [season]/categorias/[slug]/page.tsx
│   │   ├── [season]/equipos/[catSlug]/[teamSlug]/page.tsx
│   │   └── reglamento/page.tsx
│   ├── interparque/              # Sección Interparque
│   │   ├── page.tsx              # Selector de ediciones
│   │   └── [edicion]/page.tsx    # Reglas + tabla + partidos jugados de una edición
│   ├── panel-liga/                # Panel admin de Liga (protegido por proxy.ts)
│   │   ├── login/page.tsx
│   │   ├── page.tsx
│   │   └── liga-invierno/
│   ├── panel-circuito/            # Panel admin de Circuito del Parque / Mid Master
│   └── panel-interparque/        # Panel admin Interparque (protegido por proxy.ts)
│       ├── login/page.tsx
│       ├── page.tsx              # Listado de ediciones + alta
│       └── [edicion]/page.tsx    # Partidos, edición y campeones de una edición
├── components/
│   ├── ui/                       # shadcn/ui base
│   ├── layout/                   # Navbar, Footer
│   ├── liga/                     # Componentes del torneo
│   │   └── medals/               # Medallas de podio por equipo (glifo, ficha, popover accesible) + medals.css
│   ├── interparque/               # Tabla de posiciones y partidos jugados (público)
│   └── admin/interparque/         # Formularios del panel admin de Interparque
├── proxy.ts                       # Protección de rutas /panel-liga/*, /panel-circuito/* y /panel-interparque/* (Next.js 16)
├── lib/
│   ├── tournament/               # Lógica pura del torneo (sin UI)
│   │   ├── types.ts
│   │   ├── parseScore.ts
│   │   ├── calculateCourtMatchResult.ts
│   │   ├── calculateSeriesResult.ts
│   │   ├── calculateWalkoverSeriesResult.ts
│   │   ├── calculateStandings.ts
│   │   ├── sortStandings.ts
│   │   └── getTeamSchedule.ts
│   ├── liga/                     # Lógica pura de Liga: editionStage, registration/, medals/ (textos, orden, cruce de nombres)
│   ├── interparque/              # Lógica pura de Interparque (sin UI)
│   │   ├── parseInterparqueScore.ts
│   │   ├── calculateInterparqueMatchResult.ts
│   │   └── calculateInterparqueStandings.ts
│   ├── playoffs/                 # Lógica de bracket de playoffs
│   │   └── generateProvisionalBracket.ts
│   ├── data/                     # Acceso a Supabase (server-only)
│   │   ├── tournaments.ts
│   │   ├── categories.ts
│   │   ├── teams.ts
│   │   ├── series.ts
│   │   ├── standings.ts
│   │   ├── playoffs.ts
│   │   └── interparque/          # Lecturas de interparque_editions / _players / _matches
│   ├── supabase/                 # Clientes Supabase tipados
│   │   ├── client.ts             # Browser (anon key)
│   │   ├── server.ts             # Server components (anon key + RLS)
│   │   └── admin.ts              # Server actions (service role — nunca al cliente)
│   └── auth/
│       └── admin.ts              # isAdminUser() — validación de rol
├── scripts/
│   └── import-fixture.ts
└── product/                      # Documentación del producto
```

---

## Reglas críticas

### No inferir reglas deportivas

Si falta una regla deportiva, **no inventarla**. Agregar a `/product/open-questions.md`.

### La tabla se calcula desde resultados

Nunca editar puntos manualmente en `standings_snapshot`. Siempre recalcular desde `series` y `court_matches`.
Esta regla está reforzada por un test (`lib/data/__tests__/standings-write-boundary.test.ts`): solo `lib/data/standings.ts` puede escribir esa tabla.

### Parque Coin: el saldo se deriva, el libro no se edita

El saldo sale siempre de los movimientos (`coinBalance`, `lib/parque-coin/balance.ts`) y no se guarda. El libro (`parque_coin_movements`, migración 038, a mano) es solo-agregar: un error se corrige con la inversa, nunca con `update` o `delete`. Lo escribe solo `lib/data/parque-coin/index.ts` y un canje entra solo por `redeemCoins`. La acreditación automática es una sola función que concilia todo lo de 2027 con el libro (`creditCoins`, `lib/data/parque-coin/credit.ts`): toda action que cambie un resultado, una publicación o de quién es una ficha llama a `creditCoinsLater()`, que corre después de responder; una página nunca acredita. No hace nada hasta que el organizador toque "Empezar a acreditar" (`parque_coin_start`, migración 039, a mano; si se vuelve a correr la 038, correr de nuevo la 039). Los valores están solo en `parque_coin_rules`: cambiar uno es sumar una fila. Es privado: nada público lo importa ni lo nombra (`lib/data/parque-coin/__tests__/boundary.test.ts`).

### Lógica en `/lib/tournament/`, nunca en componentes

### Admin invisible

`/panel-liga`, `/panel-circuito` y `/panel-interparque` no están linkeados desde ninguna página pública. Nunca en navbar ni footer.

**Interparque es distinto de su panel**: `/interparque` (la sección pública) SÍ va en navbar y footer — la regla de invisibilidad aplica solo a `/panel-interparque`, no a la sección pública del mismo módulo.

### Datos sensibles

No mostrar teléfonos ni DNI en vistas públicas (el DNI vive en `player_private`, nunca en `players`, que es de lectura pública). No commitear `.env`. No exponer `SUPABASE_SERVICE_ROLE_KEY` al cliente.

### Identidad de jugador (migración 024)

`024_jugadores_identidad_estable.sql` (`players.slug`, `player_redirects`, `interparque_players.player_id`) se corre a mano en el SQL Editor. Sin ella el sitio anda igual: la unión de fichas no guarda redirección (el resumen lo informa) y `getPlayerBySlug` devuelve null.

### WO en Mid Master y Final Master (migración 025)

`025_master_walkover.sql` (`mid_master_matches.is_walkover`) se corre a mano en el SQL Editor. Sin ella el sitio anda igual: guardar un WO avisa que falta. Un WO conserva `status = 'played'` (las posiciones no cambian).

### Retiro, súper tie-break e inscripción abierta del Circuito (migraciones 026, 027 y 028)

`026_circuito_retiro.sql` y `027_circuito_super_tiebreak.sql` (`circuito_matches.is_retirement` y `third_set_is_super_tiebreak`) y `028_circuito_inscripcion_abierta.sql` (`circuito_editions.registration_open`) se corren a mano en el SQL Editor. Sin ellas el sitio anda igual: no hay retiros, el tercer set de zona vale como súper tie-break y la inscripción figura cerrada. Todavía nada las escribe: la carga desde el panel tiene que limpiar las dos marcas del partido cuando se borra su resultado (`syncCircuitoBracketSlots`).

### Inscripción online del Circuito (migración 029)

`029_circuito_inscripciones.sql` (`circuito_registrations` y `circuito_registration_categories`) se corre a mano en el SQL Editor. Sin ella el sitio anda igual: no hay inscripciones para leer y el alta contesta que no se pudo enviar. Las dos tablas son privadas (número de contacto): se tocan solo desde `lib/data/circuito/registrations.ts`. `getCircuitoRegistrations` y el mínimo de confirmados (`lib/circuito/registration/minimum.ts`) son solo para el panel; el mínimo no se menciona en nada público. Reforzado por `lib/circuito/registration/__tests__/privacy-boundary.test.ts`.

`030_limite_formularios_publicos.sql` (`public_form_submissions`, privada) también se corre a mano: es el límite de envíos por origen del formulario público. Sin ella el formulario anda igual, sin límite.

`031_circuito_panel_inscripciones.sql` (`circuito_editions.registration_closes_on`, `circuito_registration_categories.participant_id` y `circuito_race_exclusions`) también se corre a mano. Sin ella el panel avisa al guardar la fecha de cierre o sacar a alguien de la Carrera, y confirmar inscribe igual. Confirmar una inscripción pasa siempre por `addCircuitoParticipant`, el mismo camino de la carga a mano. Las páginas que se rearman después de cada cambio están en `lib/data/circuito/revalidate.ts`.

`032_circuito_ranking_del_sorteo.sql` (`circuito_draw_rankings`, privada) también se corre a mano: guarda el Ranking con el que se sorteó cada categoría desde 2027. Sin ella se sortea igual y el panel lo avisa. Los preclasificados de 2027 salen de `prepareDrawSeeding` (`lib/data/circuito/drawSeeding.ts`), que se llama antes de cambiar inscriptos o cuadro: si hay un puesto compartido sin resolver lanza `SeedTieError` y no se escribe nada.

### Compartir links (WhatsApp, redes)

Next combina los metadatos de layout y página de forma superficial: el `openGraph` de una página reemplaza al del layout entero (nombre del sitio, idioma e imagen). Las páginas públicas que ponen su propio título usan `pageMetadata({ title, description })` de `lib/seo/metadata.ts`, que repite todo y agrega la imagen del sitio (`app/opengraph-image.tsx` y `app/twitter-image.tsx`, 1200×630, dibujada con `components/seo/site-og-image.tsx`). No definir `openGraph` a mano sin las imágenes; Especiales (Mid Master y Final Master) también usa `pageMetadata`.

### Server actions validan admin

`proxy.ts` protege las páginas `/panel-*`, no las server actions (son endpoints POST invocables desde cualquier ruta). Toda action exportada en `app/actions/` que escribe tiene que validar el rol admin en su primera línea (`isRequestFromAdmin()` de `lib/auth/requireAdmin.ts`, o `isAdminUser` como en `admin.ts`). Reforzado por `app/actions/__tests__/admin-guard.test.ts`. `requireAdminActor()` (devuelve el email para el historial) cuenta como guardia. Hay dos excepciones, las inscripciones públicas sin login, que se endurecen con Zod en el servidor, honeypot y chequeo de que la inscripción esté abierta: `submitLigaRegistration` (`liga-registration-public.ts`) y `submitCircuitoRegistration` (`circuito-registration-public.ts`), que además limita los envíos por origen.

---

## Rutas públicas

| Ruta | Descripción |
|------|-------------|
| `/` | Home institucional |
| `/ligas-invierno-verano` | Selector de ediciones (Invierno/Verano, pasada/activa/próxima) |
| `/ligas-invierno-verano/[season]` | Vista de una edición según su status y etapa (`lib/liga/editionStage.ts`): inscripción abierta → formulario embebido + resumen del reglamento; cerrada sin series → "estamos armando los cuadros" más la lista de equipos inscriptos por categoría, con link a la página de cada equipo (desde que se destilda la inscripción; la fecha de cierre sola cierra el formulario pero no publica nada); con series → vista activa. Ediciones finalizadas, sin cambios |
| `/ligas-invierno-verano/[season]/categorias/[slug]` | Solo ediciones finalizadas: tabla final y cuadro de la categoría. En una edición en juego redirige al tablero de la edición (`/ligas-invierno-verano/[season]?categoria=[slug]`), que es la única vista del torneo |
| `/ligas-invierno-verano/[season]/equipos/[catSlug]/[teamSlug]` | Página de equipo con historial en esa edición y bloque "Palmarés en la Liga" (fichas de medallas de podios anteriores). En listados, fixture, cuadros, resultados y tabla, el nombre del equipo lleva solo el logo de cada medalla, que abre la ficha al pasar el mouse, tocar o enfocar |
| `/ligas-invierno-verano/[season]/inscripcion` | Acceso directo al mismo formulario de inscripción (si está cerrada, redirige a la página de la edición). La categoría de una edición en curso da 404 hasta cerrar la inscripción y cargar series; la página de equipo se ve desde que se cierra la inscripción |
| `/ligas-invierno-verano/reglamento` | Reglamento resumido |
| `/interparque` | Selector de ediciones de Interparque (estado, fechas, campeones) |
| `/interparque/[edicion]` | Una edición (número: `/interparque/1`): fechas, reglas, tabla y partidos jugados |
| `/circuito-del-parque` | Entrada: con un solo torneo en juego (mensual o Master) redirige a su página; con más de uno, a la de torneos; sin ninguno muestra el próximo y los últimos campeones |
| `/circuito-del-parque/torneos` | Torneos del año con mes y estado, los que están en juego arriba |
| `/circuito-del-parque/torneos/[edition]` | Landing de un torneo mensual: destacados o campeones, cuadros por categoría, ranking y temporada |
| `/circuito-del-parque/torneos/[edition]/[categoria]` | Cuadro principal + repechaje de una categoría |
| `/circuito-del-parque/americanos` | Americanos de la temporada: los que tienen la inscripción abierta, todas las fechas (calendario 2027 más las creadas; se ven aunque falte la migración 035; una que se movió, solo en su fecha nueva) con su estado, salvo las que ya pasaron sin resultados, y la tabla de puntos. Lógica en `lib/circuito/americanoPages.ts` |
| `/circuito-del-parque/americanos/[slug]` | Un americano (`doble-24-marzo-2027`: modalidad y fecha): con la inscripción abierta, categorías y botón, sin inscriptos ni cuántos son; publicado, resultados por categoría. Si no abrió, o cerró y no se publicó, redirige a la lista; el Aniversario no tiene página |
| `/circuito-del-parque/master` | Para elegir entre Mid Master y Final Master (la entrada "Master" del menú en celular; `lib/circuito/masterPage.ts`) |
| `/circuito-del-parque/inscripcion` | Todas las inscripciones abiertas, de torneos y de americanos, para elegir. "Inscribirme" lleva acá solo si hay más de una (`lib/circuito/openRegistrations.ts`) |
| `/circuito-del-parque/inscripcion/[edition]` | Formulario de inscripción de un torneo mensual; si no está abierta, lo dice. No nombra la lista de inscriptos (no se publica) ni el mínimo |
| `/circuito-del-parque/inscripcion/americano/[slug]` | El mismo formulario para un americano, con sus categorías |
| `/circuito-del-parque/ranking` | Dos pestañas por categoría: Ranking (últimos 12 meses) y Carrera (`?tabla=carrera`, desde enero, con el corte de los 8 del Final Master). Cada jugador abre sus puntos por torneo y, debajo, sus americanos. `?anio=` abre la Carrera de un año anterior |
| `/circuito-del-parque/reglamento` | Reglamento resumido. El texto está solo en `lib/circuito/reglamento.ts`, sale de `product/reglas-circuito-del-parque.md` y lo aprueba el dueño. Se enlaza desde el pie del Circuito (`components/circuito/circuito-pie.tsx`), no desde el menú |
| `/circuito-del-parque/final-master` | Clasificación provisoria por categoría (`?categoria=`): los 8 primeros de la Carrera; cuando el Final Master está publicado o finalizado redirige a `/circuito-del-parque/especiales/final-master-YYYY` |
| `/circuito-del-parque/especiales/[edition]` | Torneo especial (Mid Master, Final Master, ...) — zonas + semis + final |
| `/circuito-del-parque/especiales/[edition]/categorias/[slug]` | Zonas, fixture y cuadro final de una categoría de esa edición |
| `/jugadores/[slug]` | Perfil de jugador (récord, títulos y finales, rivales, historial con filtros `?mod=` y `?comp=`). **Apagado: da 404** y ningún nombre lleva a él, hasta revisar los datos (13.1). El único interruptor es `PROFILES_PUBLISHED` (`lib/players/profiles/enabled.ts`): todo lo que lo muestre o enlace pregunta `profilesEnabled()`. Reglas en `product/reglas-perfil-jugador.md` |
| `/jugadores/[slug]/vs/[slug]` | Cara a cara entre dos jugadores, visto desde el primero (`lib/players/profiles/headToHead.ts`). `/jugadores/[slug]/vs?rival=` resuelve el buscador en el servidor: con una sola coincidencia redirige; si no, lista para elegir. **Apagados: dan 404**, con el mismo interruptor |

Las imágenes para compartir de un jugador (`lib/players/profiles/shareStories.ts`, `components/circuito/exportPlayerStory.ts`) no las importa ninguna página: son solo para el jugador con su cuenta (15.x). Reforzado por `shareStories.test.ts`.

Las rutas `/circuito-del-parque/especiales/[edition]` (y sus categorías) dan 404 para cualquier edición especial en `upcoming` (borrador), no solo el Final Master.

Rutas viejas sin `[season]` (`/liga-invierno`, `/liga-invierno/categorias/[slug]`, `/liga-invierno/equipos/[catSlug]/[teamSlug]`) y `/mid-master`, `/mid-master/categorias/[slug]` quedan como redirects 301 (ver `next.config.ts`) — no reintroducirlas como rutas reales.

## Rutas admin (no enlazar públicamente)

| Ruta | Descripción |
|------|-------------|
| `/panel-liga/login` | Login con Supabase Auth |
| `/panel-liga` | Dashboard de Liga |
| `/panel-liga?seccion=inscripciones` | Inscripciones: configuración (abierta, cierre, min/max), solicitudes y validación jugador por jugador antes de crear el equipo. Paso "Podios anteriores": medallas sugeridas por nombre de equipo (se guardan al aprobar; también se agregan/quitan en una inscripción aprobada). Cada solicitud es la **ficha del equipo**: editar datos, categoría y jugadores (pendiente) o plantel, capitán y baja (aprobada), con historial; carga manual (cada jugador se autocompleta con los que ya están en la base: al escribir nombre o apellido, o un DNI completo, ofrece nombre, apellido, DNI y fecha de nacimiento; avisa si el jugador ya está en la inscripción; la búsqueda es la action `liga-player-lookup.ts` con guardia admin, y el formulario público no la importa: el autocompletado entra por la prop `playerInput` solo desde el panel), exportar CSV y WhatsApp al capitán (`liga-registration-team.ts`, migración 016) |
| `/panel-liga/liga-invierno/equipos` | CRUD equipos |
| `/panel-liga/liga-invierno/jugadores` | CRUD jugadores (en ediciones con inscripción online avisa que el plantel se edita desde Inscripciones y no da de baja equipos aprobados) |
| `/panel-liga/liga-invierno/fixture` | Fixture (sección `?seccion=fixture`): en una categoría sin fixture regular, **generador** todos contra todos (solo ida o ida y vuelta, orden sorteable, vista previa con el equipo libre si son impares; crea las fechas y series sin día ni hora; `liga-fixture.ts`, `lib/liga/fixture/`), o borrarlo para rehacerlo si no hay resultados; después se cargan día y hora de cada serie y se reprograman; la barra fija cuenta las series con cambios sin guardar (guardar se habilita solo con pendientes), informa los guardados parciales y cambiar de categoría con pendientes pide confirmación (`lib/liga/fixture/pendingChanges.ts`) |
| `/panel-liga/liga-invierno/resultados` | Cargar y editar resultados |
| `/panel-liga?seccion=playoffs` | Fase final por categoría: **formato elegible** (automático = cuartos con 5 o 6 equipos; final directa; semifinales 1.º-4.º y 2.º-3.º; cuartos con 5, 6, 7 u 8; el de 7: el 1.º pasa directo a semifinales y juegan cuartos 2.º-7.º, 3.º-6.º y 4.º-5.º, con SF1 = 1.º vs ganador 4.º-5.º y SF2 = ganador 2.º-7.º vs ganador 3.º-6.º) y **partidos por puesto** para los equipos que quedan fuera del cuadro (de a dos; si son impares, el último sin partido o triangular entre los últimos tres, sin calcular posiciones del triangular). Se guarda en `categories.playoff_format` / `placement_mode` y las rondas por puesto usan `rounds.phase = 'placement'` (migración 021, se corre a mano; sin ella el selector avisa; el formato `quarterfinal_7` además necesita la migración 023, que suma el valor al CHECK de `playoff_format`, también a mano: sin ella guardar ese formato da un aviso legible y el sitio no se rompe). También permite publicar el **horario del cruce** (día y hora de cuartos, semifinal, final y 3.er puesto) antes de saber los rivales: se guarda en `playoff_slot_schedules` (migración 022, se corre a mano; sin ella la acción avisa y el sitio no se rompe) y manda la fecha de la serie cuando el cruce ya tiene una. En las vistas públicas el cuadro no muestra nombres de equipo hasta que termina la fase regular (o el cruce tiene serie), solo posiciones; el panel sí los muestra y lo avisa (nota bajo el encabezado mientras la fase regular no terminó; aviso si la tabla está incompleta y el orden es alfabético). Un partido de fase final **nuevo** solo se puede crear (decisión 2026-12-03) si terminó la fase regular, la tabla está completa (sus filas son exactamente los equipos activos) y el par es el del cuadro: si no, el panel no muestra "Crear partido con estos equipos" (solo el motivo y el horario del cruce; los equipos no se eligen a mano) y `createQuarterFinalSeries` / `upsertPlayoffSeries` rechazan la creación (`lib/playoffs/matchCreation.ts` y `creationContext.ts`); reprogramar o cargar el resultado de una serie ya creada y el horario del cruce nunca se bloquean. Para destrabar una categoría con series regulares sin jugar, el panel tiene **"Dar por terminada la fase regular"** (solo si hay al menos un resultado cargado y series sin resultado; confirmación en la página): la action `closeRegularPhase` cancela de una esas series (`status = 'cancelled'`, cuenta como terminada, no suma en la tabla) y recalcula la tabla; cargar después el resultado de una serie cancelada desde Resultados la vuelve a `completed` (`lib/playoffs/closeRegularPhase.ts`). Un formato nuevo que pide más equipos de los que tiene la categoría no se puede guardar cuando la categoría ya tiene fixture de fase regular (deshabilitado en el panel y rechazado en `setCategoryPlayoffFormat`; sin fixture regular se puede elegir cualquiera, y guardar solo el modo por puesto nunca se bloquea; `formatNeedsMoreTeams` en `lib/playoffs/adminBracket.ts`). Cambiar de categoría o cerrar la pestaña con el formato, un horario de cruce, un día u hora de partido o un resultado a medio cargar sin guardar pide confirmación. Lógica en `lib/playoffs/` |
| `/panel-liga/liga-invierno/reprogramaciones` | Reprogramar series |
| `/panel-circuito/login` | Login con Supabase Auth (Circuito del Parque / Mid Master) |
| `/panel-circuito` | Dashboard de Mid Master. Desde 2027 permite crear la edición y manejarla igual que el Final Master (mismos componentes, `components/admin/final-master/`). Muestra cuántos partidos hay en cada sede y permite descargar la "Historia del día" (ver la edición mensual) |
| `/panel-circuito/categorias/[slug]` | Una categoría del Mid Master: carga de resultados, de día, hora y sede de cada partido (migración 034, se corre a mano; sin ella se cargan día y hora y avisa que falta para elegir la sede) y, desde 2027, lo mismo que la del Final Master |
| `/panel-circuito/final-master` | Final Master: crear la edición (borrador; en 2026 con sus 10 categorías, desde 2027 con las que tengan algún resultado en el año, y se pueden sumar después las que falten), estado de cada categoría y ciclo de la edición: "Publicar torneo" (borrador → publicado), "Finalizar torneo" (publicado → finalizado) o "Despublicar", y "Reabrir torneo" (finalizado → publicado); cada cambio se confirma dentro de la página. Finalizar advierte qué categorías no tienen la final jugada pero lo permite. Finalizado: sigue visible en la web con sus resultados y se pueden corregir resultados y fechas, pero deja de figurar "en juego" en la home y el Circuito, y se rechazan agregar o quitar inscriptos, completar una pareja pendiente, sortear o deshacer cuadros y despublicar (migraciones 018, 019 y 020: índices únicos de integridad del sorteo y del compañero). Muestra cuántos partidos hay en cada sede y permite descargar la "Historia del día" (ver la edición mensual) |
| `/panel-circuito/final-master/[slug]` | Categoría del Final Master: cargar hasta 8 jugadores (orden por ranking anual; desde 2027 por la Carrera, con la lista de a quiénes convocar: en dobles, el siguiente si los dos de una pareja están entre los 8), en dobles el compañero puede quedar "A confirmar" y elegirse después (se pueden armar los cuadros con pendientes, ordenadas por los puntos del jugador cargado; con cuadros armados solo se completa la pareja pendiente (aunque haya partidos jugados), sin re-sortear: puesto y zona no cambian), elegir quién pasa en un empate de zona de tres o más (desde 2027, migración 033), armar cuadros (serpentina), resultados, día, hora y sede de cada partido (migración 034, se corre a mano; sin ella se cargan día y hora y avisa que falta para elegir la sede), exportar el cuadro como JPEG para Instagram (zonas, semis y final con la estética de Especiales; sale también con parejas "A confirmar", que nunca se recortan), deshacer cuadros (si hay partidos ya programados, avisa antes de borrarlos) |
| `/panel-circuito/mensual` | Circuito mensual: listado de ediciones + alta de edición nueva |
| `/panel-circuito/mensual/[editionSlug]` | Una edición mensual: abrir y cerrar la inscripción online, fecha de cierre (solo informa), inscripciones pendientes, confirmadas y rechazadas por categoría (elegir la ficha de cada persona, confirmar una o todo el envío, rechazar, "pagó"), avisos de repetidos, ascenso y menos de 4 inscriptos, que no bloquean, las categorías, cuántos partidos hay en cada sede (`getVenueCounts`) y la "Historia del día": se elige un día con algún partido confirmado (con los dos jugadores, o las dos parejas completas) y se descarga la imagen para Instagram, o varias con más de 8 partidos (`components/admin/circuito/DayStorySection.tsx`, `lib/circuito/dayStory.ts`; nunca se publica sola) |
| `/panel-circuito/mensual/[editionSlug]/[categorySlug]` | Inscripción a mano de participantes, generar cuadro, carga de resultados, día, hora y sede de cada partido, de muchos juntos y también sin rivales todavía (migración 034, se corre a mano; sin ella se cargan día y hora y avisa que falta para elegir la sede) (`ScheduleEditor`, con barra de cambios sin guardar; lo que borraría partidos ya programados avisa antes, `LostScheduleError`) y, desde 2027, elegir quién pasa en un empate de zona de tres o más (migración 033, se corre a mano; sin ella avisa) y quiénes clasifican al Master por la Carrera, con sacar o devolver a uno (ascenso) |
| `/panel-circuito/americanos` | Americanos (torneos de un día): lista del año con las fechas del calendario 2027 y el estado de cada una (sin crear, próximo, inscripción abierta, finalizado), que se crean con un botón, más alta a mano con fecha y modalidad (migración 035, se corre a mano; sin ella avisa). Uno que cambia de fecha conserva su lugar del calendario (migración 037, se corre a mano; sin ella la fecha original vuelve a figurar sin crear) |
| `/panel-circuito/americanos/[id]` | Un americano: corregir la fecha, categorías (las que tienen inscripciones o resultados no se sacan; a uno publicado no se le agregan), inscripciones con las mismas piezas que la edición mensual (confirmar guarda las fichas en la inscripción y no crea inscriptos; una confirmada tiene "Volver a pendiente", que borra esas fichas; migración 036, se corre a mano; sin ella avisa), escalón de cada jugador o pareja con sus puntos, y publicar o volver atrás la publicación. El Aniversario lleva solo la fecha y el equipo ganador. Lógica en `lib/circuito/americanos.ts` y `americanoPanel.ts`; datos de ejemplo en `lib/fixtures/americanoPanel.ts` |
| `/panel-circuito/parque-coin` | Parque Coin (privado, no se nombra en ninguna página pública): "Empezar a acreditar" con cuántas monedas y a cuántos jugadores (una sola vez, no se deshace); después, aviso de lo que quedó sin acreditar con "Volver a acreditar", jugadores de Interparque sin ficha, saldos con buscador y reporte por mes (emitidas, canjeadas, vencidas, descontadas y disponibles) |
| `/panel-circuito/parque-coin/[jugador]` | Saldo en monedas y pesos, vencimientos y movimientos de un jugador; canje, anulación de un canje y ajuste a mano, con confirmación. Repetir el mismo pedido no lo guarda dos veces |
| `/panel-interparque/login` | Login con Supabase Auth (mismo rol admin) |
| `/panel-interparque` | Listado de ediciones + alta de edición nueva |
| `/panel-interparque/[edicion]` | Alta de jugadores, carga y edición de partidos/resultados (con la marca de W.O., migración 039: no cambia los puntos), fechas de la edición, campeones y la ficha del club de cada jugador (se elige a mano; sin ficha no cobra Parque Coin) |

Rutas viejas `/panel-parque/*` y `/panel-master/*` quedan como redirects 301 (ver `proxy.ts`) — no reintroducirlas.

---

## Reglas deportivas resumidas

Ver `/product/reglas-liga-invierno.md` para el detalle completo.

| Regla | Valor |
|-------|-------|
| Canchas por serie | 3 dobles |
| Gana la serie | Quien gana 2 de 3 canchas |
| Serie ganada | 2 puntos |
| Serie perdida | 1 punto |
| WO general (ausente) | 0 puntos; rival +2pts, +3c, +6s, +36g (las 3 canchas quedan 6-0 6-0) |
| WO de cancha | Siempre la cancha 3: 6-0 6-0, se juegan 1 y 2 |
| Tercer set | Siempre registrado como 7-6 |
| Desempate | Pts → Δcanchas → Δsets → Δgames → mini-tabla H2H → sorteo |
| Mixto B | 5 equipos (resto tienen 6) |

Ver `/product/reglas-interparque.md` para el detalle de Interparque.

| Regla (Interparque) | Valor |
|-------|-------|
| Formato de partido | Single, mejor de 3 sets |
| Puntos | 1 por game ganado (sets 1-2) |
| Bonus por ganar el partido | +3 puntos |
| Super tie-break (3er set) | Score variable (10+, 2 de diferencia); ganador +1 punto bonus |
| Jugadores | Tabla propia (`interparque_players`), no se comparte con Liga Invierno |
| Tabla de posiciones | Calculada en vivo, sin snapshot |
| Desempate (Interparque) | Pts → menos partidos jugados |
| WO (Interparque) | 6-0 6-0 para el presente |

---

## Tests obligatorios (Sprint 5)

- Serie 3-0 / Serie 2-1 / Tercer set 7-6
- WO de cancha individual / WO general
- Desempate: Δcanchas, Δsets, Δgames, H2H
- Historial de equipo / Edición recalcula tabla / Reprogramación

---

## Checklist antes de cerrar cada sprint

```
[ ] lint pasa
[ ] build pasa sin errores TypeScript
[ ] tests pasan
[ ] informar archivos modificados
[ ] informar qué queda pendiente
```

---

## Modelo según el tipo de tarea

| Rol | Modelo | Tareas |
|-----|--------|--------|
| Orquestador principal | **Opus** | Mantiene el contexto global del proyecto, planifica y toma las decisiones críticas; modela maquetas o artefactos visuales para comparar alternativas |
| Trabajador de bajo impacto (mecánicas/Git/APIs) | **Sonnet** | git add/commit/push, abrir el PR (`gh`), extraer datos, dar formato, búsquedas de archivos de solo lectura (relevar, ubicar, listar) |
| Trabajador técnico | **Sonnet** | Implementación y código: escribir, editar, lint, tests, build, refactor; auditorías de diseño/UX sobre código ya implementado (compliance contra una maqueta aprobada) y code review técnico |
| Auditor especializado | **Opus** | Validación crítica de seguridad/criptografía antes de pasar a producción — solo lo invoca Opus cuando la tarea lo requiere |

- La sesión principal no puede cambiar su propio `/model`: la tarea se delega a un subagente con el modelo de la tabla, o el usuario cambia `/model` a mano.
- La mecánica de git (`add`/`commit`/`push`, abrir el PR) se delega a un subagente Sonnet; qué se commitea y la redacción del mensaje/PR las decide la sesión principal.
- Las correcciones de código que salen de una auditoría las implementa Sonnet.
- **Opus se reserva para modelar** (armar maquetas/artefactos visuales nuevos desde cero) **y para la auditoría de seguridad**. Auditar diseño ya implementado no es "modelar": eso lo hace Sonnet.
- Todo subagente usa Opus o Sonnet; no se usa Haiku ni otro modelo (regla del dueño, 2026-12-23).
- Si no está claro qué modelo corresponde, **preguntar al usuario antes de arrancar**.

---

## Flujo antes de modificar código

1. Leer el PRD: `/product/PRD_PARQUE_TENIS_LIGA_INVIERNO.md`
2. Leer `/product/reglas-liga-invierno.md`
3. Leer este archivo
4. Identificar gaps → `/product/open-questions.md`
5. No inferir reglas deportivas
6. Trabajar por sprint

**Si una decisión cambia: primero PRD, luego código.**

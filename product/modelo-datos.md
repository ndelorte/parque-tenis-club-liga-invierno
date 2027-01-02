# Modelo de datos — Parque Tenis Club Web

> Fuente: PRD sección 12.
> Base de datos: Supabase Postgres.

---

## Diagrama de relaciones

```
tournaments
  └── categories (tournament_id)
        └── teams (category_id)
        │     └── team_players (team_id) ──► players
        └── rounds (category_id)
              └── series (round_id, category_id, home_team_id, away_team_id)
                    └── court_matches (series_id)
        └── standings_snapshot (category_id, team_id)
```

---

## tournaments

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | uuid PK | |
| name | text | Ej: "Liga de Invierno" |
| slug | text unique | Ej: "liga-invierno-2026" |
| season | integer | Ej: 2026 |
| status | text | `active`, `finished`, `upcoming` (Sprint L1 — selector multi-temporada) |
| description | text nullable | |
| start_date | date nullable | |
| end_date | date nullable | |
| registration_open | boolean | Default false. Inscripción online abierta (migración 013) |
| registration_deadline | date nullable | Último día para inscribirse, inclusive (hora Argentina) |
| registration_min_players | integer nullable | Mínimo de jugadores por equipo en la inscripción (sin valor: 2) |
| registration_max_players | integer nullable | Máximo (sin valor: 12) |
| created_at | timestamptz | |
| updated_at | timestamptz | |

---

## categories

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | uuid PK | |
| tournament_id | uuid FK → tournaments | |
| name | text | Ej: "Caballeros A" |
| slug | text | Ej: "caballeros-a". Único por torneo — `unique (tournament_id, slug)` (Sprint L1: el mismo slug puede repetirse en 2 ediciones distintas) |
| phase_format | text | Ej: "round_robin" |
| regular_phase_type | text | Ej: "home_away" (ida y vuelta) |
| teams_count | integer | 5 o 6 según categoría |
| direct_semifinalists_count | integer nullable | Para playoffs futuros |
| quarterfinals_enabled | boolean | Para playoffs futuros |
| sort_order | integer | Orden de visualización |
| manual_champion_name | text nullable | Podio cargado a mano (Sprint L7). Fallback de `getPodiumForCategory` cuando no hay serie "final" digitalizada — ediciones históricas sin fixture completo |
| manual_runner_up_name | text nullable | Ídem, subcampeón |
| manual_third_place_name | text nullable | Ídem, tercer puesto (serie "third_place") |
| created_at | timestamptz | |
| updated_at | timestamptz | |

Valores definidos:

| slug | name |
|------|------|
| caballeros-a | Caballeros A |
| caballeros-b | Caballeros B |
| damas-a | Damas A |
| damas-b | Damas B |
| mixto-a | Mixto A |
| mixto-b | Mixto B |

---

## teams

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | uuid PK | |
| category_id | uuid FK → categories | |
| name | text | Nombre del equipo |
| slug | text | URL-friendly |
| captain_name | text nullable | Nombre visible públicamente |
| notes | text nullable | Uso interno |
| active | boolean | Default true |
| created_at | timestamptz | |
| updated_at | timestamptz | |

**No guardar teléfono en esta tabla.**

---

## players

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | uuid PK | |
| first_name | text | |
| last_name | text | |
| display_name | text | Nombre a mostrar públicamente |
| slug | text unique not null | Identificador para la URL (migración 024). Sale de `display_name`; los homónimos llevan `-2`, `-3`... No cambia al editar el nombre |
| active | boolean | Default true |
| created_at | timestamptz | |
| updated_at | timestamptz | |

**No guardar teléfono. No guardar datos de contacto.**

`slug` lo completa un trigger `before insert` cuando viene nulo (`slugify_player_name` en SQL;
mismas reglas en `lib/players/slug.ts`). La migración `024_jugadores_identidad_estable.sql` se
corre a mano.

## player_redirects (migración 024)

Una ficha unida (`lib/players/mergePlayers.ts`) sigue llevando a la que quedó. Sin cadenas.

| Campo | Tipo | Descripción |
|-------|------|-------------|
| old_player_id | uuid PK FK → players (cascade) | Ficha que se unió |
| new_player_id | uuid FK → players (cascade) | Ficha vigente; distinta de la anterior (check) |
| old_slug | text unique nullable | Slug de la ficha que se unió |
| created_at | timestamptz | |

RLS: lectura pública (hace falta para redirigir URLs), sin policies de escritura (solo service role).
Lectura: `getPlayerBySlug` (`lib/data/players/`), que usa el perfil de jugador. Las uniones hechas
antes de correr la 024 no tienen redirección.

---

## player_profile_visibility (migración 040, a mano)

Qué muestra el perfil público de un jugador (D9). Sin fila, o sin la migración, todo es visible. Hoy la carga el club a
pedido (`operacion.md`); con las cuentas, la elige cada jugador. Al unir dos fichas, lo oculto en cualquiera queda oculto.

| Campo | Tipo | Descripción |
|-------|------|-------------|
| player_id | uuid PK FK → players (cascade) | |
| show_record | boolean | Récord. `true` por defecto |
| show_titles | boolean | Títulos, finales y mejor resultado. `true` por defecto |
| updated_at | timestamptz | |

RLS: lectura pública, sin policies de escritura (solo service role).

---

## team_players

Tabla de unión que permite que un jugador pertenezca a distintos equipos (en categorías diferentes).

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | uuid PK | |
| team_id | uuid FK → teams | |
| player_id | uuid FK → players | |
| is_captain | boolean | Default false |
| active | boolean | Default true |
| created_at | timestamptz | |
| updated_at | timestamptz | |

Restricción: un jugador no puede estar activo en dos equipos de la misma categoría. Esta restricción se valida desde la lógica de aplicación o mediante trigger, porque category_id se obtiene desde teams.

---

## rounds

Representa una fecha del torneo dentro de una categoría.

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | uuid PK | |
| category_id | uuid FK → categories | |
| phase | text | `regular`, `quarterfinal`, `semifinal`, `final`, `third_place`, `placement` (partidos por puesto, migración 021) |
| round_number | integer | Número de fecha (1, 2, 3...) |
| name | text | Ej: "Fecha 1" |
| scheduled_date | date nullable | Fecha planificada de la ronda |
| status | text | `scheduled`, `completed`, `cancelled` |
| created_at | timestamptz | |
| updated_at | timestamptz | |

---

## series

Representa el enfrentamiento entre dos equipos en una fecha.

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | uuid PK | |
| round_id | uuid FK → rounds | |
| category_id | uuid FK → categories | Desnormalizado para queries directas |
| home_team_id | uuid FK → teams | |
| away_team_id | uuid FK → teams | |
| scheduled_date | date nullable | Fecha de juego (puede ser reprogramada) |
| scheduled_time | time nullable | Hora de juego |
| original_scheduled_date | date nullable | Fecha original si fue reprogramada |
| original_scheduled_time | time nullable | Hora original si fue reprogramada |
| rescheduled_reason | text nullable | Ej: "Reprogramado por lluvia" |
| status | text | Ver estados posibles abajo |
| is_general_walkover | boolean | Default false |
| walkover_winner_team_id | uuid FK → teams nullable | Equipo ganador del WO general |
| winner_team_id | uuid FK → teams nullable | Ganador de la serie |
| home_courts_won | integer nullable | Canchas ganadas por local |
| away_courts_won | integer nullable | Canchas ganadas por visitante |
| notes | text nullable | |
| created_at | timestamptz | |
| updated_at | timestamptz | |

### Estados posibles de series.status

| Status | Descripción |
|--------|-------------|
| `scheduled` | Programada, sin jugar |
| `rescheduled` | Reprogramada (nueva fecha asignada) |
| `in_progress` | En curso (uso futuro) |
| `completed` | Jugada con resultado cargado |
| `walkover` | WO general |
| `cancelled` | Cancelada |

---

## court_matches

Representa el resultado de una cancha individual dentro de una serie.

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | uuid PK | |
| series_id unique| uuid FK → series | |
| court_number unique| integer | 1, 2 o 3 |
| home_player_1_id | uuid FK → players nullable | |
| home_player_2_id | uuid FK → players nullable | |
| away_player_1_id | uuid FK → players nullable | |
| away_player_2_id | uuid FK → players nullable | |
| score | text nullable | Ej: "6-4 3-6 7-6" |
| winner_team_id | uuid FK → teams nullable | |
| is_court_walkover | boolean | Default false |
| home_sets_won | integer nullable | |
| away_sets_won | integer nullable | |
| home_games_won | integer nullable | |
| away_games_won | integer nullable | |
| created_at | timestamptz | |
| updated_at | timestamptz | |

### Formato del campo `score`

- Sets separados por espacio.
- Cada set como `games_local-games_visitante`.
- Ejemplo 2 sets: `"6-4 6-2"`
- Ejemplo 3 sets: `"6-4 3-6 7-6"`
- WO de cancha: `"6-0 6-0"` con `is_court_walkover = true`
- El tercer set (supertiebreak) siempre se registra como `7-6`.

---

## standings_snapshot

Tabla de posiciones calculada y guardada como snapshot para consulta rápida.

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | uuid PK | |
| category_id | uuid FK → categories | |
| team_id | uuid FK → teams | |
| played | integer | Series jugadas |
| won | integer | Series ganadas |
| lost | integer | Series perdidas |
| points | integer | Puntos acumulados |
| courts_won | integer | Total canchas ganadas |
| courts_lost | integer | Total canchas perdidas |
| courts_diff | integer | Diferencia de canchas |
| sets_won | integer | Total sets ganados |
| sets_lost | integer | Total sets perdidos |
| sets_diff | integer | Diferencia de sets |
| games_won | integer | Total games ganados |
| games_lost | integer | Total games perdidos |
| games_diff | integer | Diferencia de games |
| position | integer | Posición en la tabla |
| updated_at | timestamptz | |

La tabla puede calcularse en vivo desde los resultados, pero este snapshot permite consultas rápidas.

**Regla de negocio**: cada vez que se carga o edita un resultado, recalcular los standings completos de esa categoría y actualizar este snapshot.

**No se permite edición manual de puntos.**

---

## Notas sobre el modelo

- `category_id` está desnormalizado en `series` para facilitar queries directas sin join a `rounds`.
- Los campos `_diff` en `standings_snapshot` son calculados (`courts_won - courts_lost`, etc.) y pueden mantenerse como columnas computadas o actualizarse en cada recálculo.
- `standings_snapshot` tiene una entrada por equipo por categoría (no por ronda).
- El cálculo de desempate por enfrentamiento directo requiere acceder a la tabla `series` en el momento del sort, no se persiste en el snapshot.

---

## Inscripción online a la Liga (migración 013)

Plan: `plan-liga-verano-inscripcion.md`. Las tres tablas tienen RLS activada **sin
policies** para anon/authenticated: solo la service role (server actions) las lee y
escribe. Teléfono y DNI nunca llegan a un cliente público.

### liga_registrations

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | uuid PK | |
| tournament_id | uuid FK → tournaments | |
| category_id | uuid FK → categories | |
| team_name | text | Máx. 80 |
| captain_phone | text | Solo para el organizador |
| notes | text nullable | Restricciones de horario / sugerencias (máx. 1000) |
| status | text | `pending` (default), `approved`, `rejected`, `withdrawn` (equipo dado de baja, migración 016) |
| rejection_reason | text nullable | Motivo interno del rechazo, máx. 500 (migración 016) |
| team_id | uuid FK → teams nullable | Lo completa la aprobación |
| reviewed_at | timestamptz nullable | |
| created_at / updated_at | timestamptz | |

### liga_registration_players

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | uuid PK | |
| registration_id | uuid FK → liga_registrations (cascade) | |
| first_name / last_name | text | Como los escribió el capitán |
| dni | text | Solo dígitos, 7 u 8 |
| birth_date | date nullable | Fecha de nacimiento opcional y privada (migración 014) |
| is_captain | boolean | Índice único parcial: a lo sumo uno por inscripción |
| sort_order | integer | |
| resolved_player_id | uuid FK → players nullable | Jugador elegido en la validación |
| resolution | text | `pending` (default), `existing`, `new` |

### player_private

DNI de los jugadores, aparte de `players` porque esa tabla tiene lectura pública.

| Campo | Tipo | Descripción |
|-------|------|-------------|
| player_id | uuid PK FK → players (cascade) | |
| dni | text unique | Solo dígitos, 7 u 8 |
| birth_date | date nullable | Opcional y privada (migración 014). Las RPC la completan si está vacía y nunca la pisan, salvo la corrección explícita del admin (`correct_liga_team_player`) |
| created_at / updated_at | timestamptz | |

### approve_liga_registration(p_registration_id uuid, p_medals jsonb default '[]') → uuid

Función `security definer`, ejecutable solo por `service_role` (migración 015 reemplaza la
de 1 parámetro de la 013). En una transacción:
crea el equipo (slug único por categoría), los `players` nuevos (`display_name` =
"Apellido Nombre"), guarda los DNI en `player_private` (no pisa uno existente),
crea los `team_players`, setea `teams.captain_name`, guarda las medallas de `p_medals`
(arreglo de `{source_category_id, place}`) en `team_medals` y marca la solicitud `approved`.
Falla (y revierte todo) si faltan jugadores por resolver, si un DNI ya es de otro
jugador, si alguien ya está activo en otro equipo de la categoría o si una medalla es inválida.

## Gestión de inscripciones y equipos (migración 016, Fase V3)

La ficha del equipo en el panel (`/panel-liga?seccion=inscripciones`) edita la solicitud antes y
después de aprobar. Los cambios de varios pasos pasan por funciones `security definer`
(`set search_path = public`, solo `service_role`) que hacen el cambio **y** escriben el historial
en la misma transacción. Reciben `p_actor` (email del admin) y `p_events` (`[{kind, summary}]`,
el texto legible lo arma la app en `lib/liga/registration/history.ts`).

### liga_registration_events

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | uuid PK | |
| registration_id | uuid FK → liga_registrations (cascade) | |
| at | timestamptz | `clock_timestamp()`, para ordenar eventos de una misma transacción |
| actor | text | Email del admin (o "Formulario público" al crearse) |
| kind | text | `created`, `approved`, `rejected`, `reopened`, `info`, `category`, `captain`, `player_added`, `player_removed`, `player_corrected`, `withdrawn` |
| summary | text | Texto legible: "Se agregó a Pérez Juan", "Capitán: Gómez Ana → Pérez Juan", "Categoría: Damas B → Damas A" |

RLS activada sin policies (solo service role). Se muestra en la ficha, del más nuevo al más viejo.

### Funciones

| Función | Qué hace |
|---------|----------|
| `update_liga_registration_info` | Equipo, teléfono y observaciones (pendiente o aprobada). Renombrar no cambia el slug |
| `change_liga_registration_category` | Cambia la categoría; con series en la categoría (cuadro sorteado) falla. Mueve el equipo aprobado y verifica que nadie del plantel juegue en otro equipo de destino |
| `save_liga_registration_players` | Pendiente: recibe la lista completa; un jugador corregido vuelve a `resolution = 'pending'` |
| `approve_liga_registration_logged` | `approve_liga_registration` + historial |
| `reject_liga_registration` / `reopen_liga_registration` | Rechazar con motivo / volver a pendiente |
| `add_liga_team_player` | Aprobada: alta de un jugador (existente o nuevo + `player_private`), sin pisar DNI |
| `remove_liga_team_player` | `team_players.active = false`; no permite quitar al capitán |
| `set_liga_team_captain` | Un solo `team_players.is_captain` y `teams.captain_name` |
| `correct_liga_team_player` | Nombre/apellido/DNI del jugador (ficha compartida con Circuito); un DNI ajeno no se pisa |
| `withdraw_liga_team` | `teams.active = false`, plantel inactivo e inscripción `withdrawn`. No toca series ni tabla |

Reglas: "cuadro sorteado" = la categoría tiene series (`roundsHaveSeries`). Con el cuadro sorteado
solo se bloquea el cambio de categoría (en la app y en la función SQL).

## team_medals (migración 015, Fase V2)

Medallas de podio que lleva un equipo por ediciones anteriores (Verano e Invierno).

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | uuid PK | |
| team_id | uuid FK → teams (cascade) | Equipo que lleva la medalla |
| source_category_id | uuid FK → categories | Categoría donde salió el podio (de ahí se saca la edición) |
| place | smallint | 1, 2 o 3 (check) |
| created_at | timestamptz | |

- Unique `(team_id, source_category_id)`: una medalla por equipo y categoría de origen.
- **No se guarda el texto.** "Subcampeonas Verano 2025/26" se calcula al leer con la categoría
  (Damas → femenino) y su torneo (`lib/liga/medals/label.ts`), así las reglas de redacción
  viven en un solo lugar.
- RLS: `select` público (no hay datos sensibles); sin policies de escritura → solo `service_role`.
- Fuente de los podios: `getPodiumForCategory` (series reales; `manual_*` como respaldo) sobre
  todas las categorías de torneos `finished` (`lib/data/podium-history.ts`).
- Lectura: `getMedalsForTeams(ids)` (`lib/data/team-medals.ts`), una consulta para muchos equipos,
  de la más reciente a la más vieja. Orden: Invierno 2026 > Verano 2025/26 > Invierno 2025 >
  Verano 2024/25 (`lib/liga/medals/sort.ts`).

---

## Interparque

Módulo aislado (ver ADR-006) — jugadores y partidos propios, sin relación
con `players`/`teams` de Liga Invierno (salvo el vínculo opcional
`interparque_players.player_id`, migración 024). Standings calculados en vivo desde
`interparque_matches`, sin snapshot.

### interparque_editions

Una fila por edición (migración `012_interparque_ediciones.sql`). El estado
(próxima / en juego / finalizada) no se guarda: se deriva de las fechas
(`lib/interparque/editions.ts`). Lectura pública; escritura solo por service
role desde `app/actions/interparque.ts`.

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | uuid PK | |
| number | integer unique | > 0. La etiqueta sale del número (1ra edición, 2da edición...) |
| start_date | date | Primer domingo (check: tiene que ser domingo) |
| sundays_count | integer | 1 a 52 domingos |
| created_at | timestamptz | |
| updated_at | timestamptz | |

### interparque_players

Cada edición arranca de cero: una persona que juega dos ediciones tiene una
fila por edición.

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | uuid PK | |
| edition_id | uuid FK → interparque_editions | not null, on delete cascade |
| is_champion | boolean | Default false. Puede haber varios campeones por edición |
| first_name | text | |
| last_name | text | |
| active | boolean | Default true |
| player_id | uuid FK → players nullable | Misma persona en `players` (migración 024, `on delete set null`). Se elige en el panel de la edición |
| created_at | timestamptz | |
| updated_at | timestamptz | |

### interparque_matches

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | uuid PK | |
| edition_id | uuid FK → interparque_editions | not null, on delete cascade |
| player_a_id | uuid FK → interparque_players | |
| player_b_id | uuid FK → interparque_players | |
| match_date | date nullable | |
| score | text nullable | Ej: `"6-2 6-7 10-8"` — 2 sets + super tie-break opcional de score variable |
| status | text | `scheduled`, `completed` |
| winner_player_id | uuid FK → interparque_players nullable | |
| is_walkover | boolean | Se ganó por W.O. (migración 039, `false` por defecto). La marca el panel; no cambia los puntos |
| games_a | integer | Games de jugador A en sets 1-2 (sin contar el super TB) |
| games_b | integer | Games de jugador B en sets 1-2 |
| points_a | integer | Puntos calculados de jugador A (ver `reglas-interparque.md`) |
| points_b | integer | Puntos calculados de jugador B |
| notes | text nullable | |
| created_at | timestamptz | |
| updated_at | timestamptz | |

`games_*`/`points_*`/`winner_player_id` se calculan una única vez al cargar
el score (`lib/interparque/calculateInterparqueMatchResult.ts`) y se
guardan en la fila — nunca se editan a mano. La tabla de posiciones pública
se arma sumando estas columnas en vivo sobre los partidos `completed`
(`lib/interparque/calculateInterparqueStandings.ts`), sin tabla de
snapshot.

---

## Scripts de mantenimiento: vínculo de jugadores y WO

Los cuatro **simulan por defecto** (clave pública, solo lectura). Solo `--apply` escribe, y necesita
`SUPABASE_SERVICE_ROLE_KEY`. `--out <archivo>` guarda el detalle fuera del repo (lleva nombres de personas).

| Comando | Simulación | Con `--apply` |
|---------|------------|---------------|
| `npm run link:mid-master -- --out <informe.md>` | Qué `player_id` / `player_2_id` se completarían y qué queda a revisar | Completa solo los nulos |
| `npm run link:interparque -- --out <informe.md>` | Ídem para `interparque_players.player_id` (requiere la migración 024 para aplicar) | Completa solo los nulos |
| `npm run mark:wo -- --file <csv> --out <informe.md>` | Cuántos partidos se marcarían, cuáles se saltean y el impacto en el ranking | Pone `is_walkover = true` y `status = 'walkover'`; `--out` es obligatorio y recibe el archivo de reversión |
| `npm run mark:wo-master -- --file <csv> --out <informe.md>` | Ídem para Mid y Final Master, con la validación de cada fila y la comparación de tablas de zona antes y después (sin la migración 025 lo informa y termina bien) | Pone `is_walkover = true`, sin tocar `status`; requiere la 025 y `--out` recibe el archivo de reversión |

- Se vincula solo con una única ficha activa de mismo nombre (sin importar orden, tildes ni mayúsculas).
  Lo demás se decide a mano con `--decisions <csv>`: `participant_id,player_id,player_2_id` (Mid Master)
  o `interparque_player_id,player_id` (Interparque). Ningún script crea, une ni desactiva fichas.
- El CSV de WO tiene las columnas `match_id,es_wo` (S/N); solo se procesan las filas con `S`, con
  marcador `6-0 6-0` o `0-6 0-6` y ganador coherente. No cambia score, ganador ni puntos: en el sitio
  el partido pasa a mostrarse como "W.O.".

### Qué cambia cuando un partido del Circuito pasa a WO (relevado en el PR 1.2)

Los números de línea son los del momento del relevamiento.

- **Carga desde el panel**: guarda `score`, `winner_id`, `is_walkover = true` y `status = 'walkover'`
  (`lib/data/circuito/matches.ts:128-136`). Un WO solo admite `6-0 6-0` o `0-6 0-6`
  (`lib/circuito/calculateCircuitoMatchResult.ts:22-23` y `:35-39`). El script deja el mismo estado.
- **Ranking y puntos**: en los torneos de 2026 no cambian (desde 2027 sí intervienen: `pointsUnder2027Rules`, en
  `lib/circuito/tournamentLivePoints.ts`). El recálculo no le pasa `is_walkover` ni `status` al cálculo
  (`lib/data/circuito/ranking.ts:68-77`), la regla de esos torneos no mira esos campos
  (`lib/circuito/calculateRankingPoints.ts:6-15`) y la regla da al ganador por WO los mismos puntos
  (`product/reglas-circuito-del-parque.md:123-124`). No hay conflicto con puntos ya publicados.
- **Cuadro público y del panel**: en lugar del marcador dice "W.O." (`lib/circuito/bracketTree.ts`,
  `lib/circuito/drawView.ts`, `components/admin/circuito/AdminBracketTree.tsx`),
  y el texto para lectores de pantalla dice "por walkover" (`matchStory` en `lib/circuito/drawView.ts`).
- **Vista por zonas**: mira `is_walkover`, como el cuadro (`lib/circuito/zoneView.ts`). La anterior miraba `status`;
  por eso el script cambia los dos.
- **Imagen exportada y export de zonas**: también usan `is_walkover`
  (`components/admin/circuito/exportBracketImage.ts:297`, `:396`, `:561`;
  `components/admin/circuito/groupStageExport.ts:73`).
- **Sin cambio**: donde `walkover` cuenta igual que `played`
  (`app/circuito-del-parque/especiales/[edition]/categorias/[slug]/page.tsx:74`,
  `components/admin/circuito/MatchesList.tsx:191`).
- **Tarjeta de campeón**: si el WO es la final, sigue mostrando "Final: 6-0 6-0" y no "W.O."
  (`lib/circuito/bracketTree.ts:147-151`, `components/circuito/champion-card.tsx:46`). Este PR no lo cambia.

### Marca de WO en Mid Master y Final Master (migración 025, D37)

`mid_master_matches.is_walkover` (`boolean not null default false`; la migración se corre a mano). Un WO se guarda con
`score` `6-0 6-0` o `0-6 0-6` (participante 1 – participante 2), `winner_participant_id`, **`status = 'played'`** y
`is_walkover = true`. No se usa `status = 'walkover'` porque las posiciones solo cuentan `played`
(`lib/mid-master/calculateZoneStandings.ts`). Sin la columna, las lecturas y la carga de resultados normales siguen
andando y guardar un WO avisa que falta la 025.

#### Relevamiento de posiciones y clasificación (PR 1.5, 2026-12-26)

Los números de línea son los del momento del relevamiento. Mid Master y Final Master comparten tablas y cálculo.
Ninguna de estas partes lee `is_walkover` para decidir posiciones o clasificados.

| Qué decide | Dónde | De qué depende |
|------------|-------|----------------|
| Partidos que cuentan en la tabla de zona | `lib/mid-master/calculateZoneStandings.ts:45-51` | `status = 'played'`, los dos participantes y ganador |
| Sets y games | `lib/mid-master/calculateZoneStandings.ts:65-84` | `score` y `winner_participant_id` |
| Orden, desempates y quién pasa | `lib/mid-master/calculateZoneStandings.ts:105-129` | ganados, dif. de sets, dif. de games, H2H; `advances` = dos primeros |
| Tabla pública | `lib/data/mid-master/index.ts:174-190` | la función anterior |
| Tabla del panel | `components/admin/mid-master/ZoneAdmin.tsx:17` | la función anterior |
| Imagen exportable del Final Master | `lib/final-master/exportImage.ts:211` (llaves en `:181-188`, campeón en `:245-246`) | la función anterior y `status` |
| Cruces de semifinal | `app/actions/mid-master.ts:346-398` | la función anterior |
| Pase de ganadores de semifinal a la final | `app/actions/mid-master.ts:159-197` | `winner_participant_id`; `isPlayedMatch` protege la final jugada |
| Campeón en el sitio | `app/circuito-del-parque/especiales/[edition]/categorias/[slug]/page.tsx:73-82`, `components/mid-master/CategoryGrid.tsx:45-53` | `status` `played` o `walkover` y ganador |
| Campeón en el panel | `components/admin/mid-master/KnockoutAdmin.tsx:14` | `status = 'played'` y ganador |
| Partido jugado (bloquea rehacer cuadros) | `lib/final-master/draw.ts:86-101`, `app/actions/final-master.ts:332-342` | `status`, ganador o `score` |
| Categoría sin final jugada (aviso al finalizar) | `lib/final-master/finish.ts:35-49`, `lib/data/final-master/index.ts:143-144` | ganador o `status` |

Como el WO conserva `status = 'played'`, marcador y ganador, ninguna cambia su resultado al marcarlo. Con
`status = 'walkover'` sí cambiarían la tabla de zona y el campeón del panel. **No se encontró ninguna regla que trate
distinto un WO**, ni en el código de posiciones y clasificación ni en `reglas-mid-master.md`.

---

## Playoffs (Sprint 12)

Los cruces reutilizan el modelo existente; el horario del cruce usa una tabla aparte (ver `playoff_slot_schedules` más abajo):

| Tabla | Uso en playoffs |
|-------|----------------|
| `rounds` | `phase = "quarterfinal" \| "semifinal" \| "final"`. Los cuartos usan `round_number = 100`. |
| `series` | Igual que fase regular. `home_team_id` y `away_team_id` son los equipos del cruce. |
| `court_matches` | Igual que fase regular. 3 canchas por partido. |
| `standings_snapshot` | **No se modifica** por resultados de playoffs. Solo refleja fase regular. |

### Convenciones para rounds de playoffs

| phase | round_number | name |
|-------|-------------|------|
| `quarterfinal` | 100 | "Cuartos de Final" |
| `semifinal` | 101 | "Semifinal" |
| `final` | 102 | "Final" |

### categories.playoff_format (migraciones 021 y 023)

Formato elegido de la fase final: `final`, `semifinal`, `quarterfinal_5`, `quarterfinal_6`, `quarterfinal_7`, `quarterfinal_8` o null (automático). La migración 021 crea la columna con un CHECK y la **023** (`023_liga_formato_cuartos_7.sql`, idempotente, se corre a mano) lo reemplaza para sumar `quarterfinal_7` (cuartos con 7 equipos). Sin la 023, guardar ese formato da `check_violation` (23514) y `setCategoryPlayoffFormat` devuelve un aviso legible. En `quarterfinal_7` el `match_number` de cuartos es 1 = 2.º-7.º, 2 = 3.º-6.º, 3 = 4.º-5.º; el de semifinal, 1 = 1.º vs ganador del cuarto 3 y 2 = ganador del cuarto 1 vs ganador del cuarto 2.

### Bracket provisorio

Se calcula en runtime desde `standings_snapshot` (no se persiste). La lógica está en `lib/playoffs/generateProvisionalBracket.ts`.

En las vistas públicas los nombres de equipo del cuadro se muestran solo con la fase regular completa o en los cruces que ya tienen serie (`lib/playoffs/regularPhase.ts`; decisión del club, 2026-12-03). No hay columna ni tabla para eso: se deriva de `series` regulares (completa = hay series y todas están `completed`, `walkover` o `cancelled`; OQ-V3-03).

### playoff_slot_schedules (migración 022)

Día y hora de un cruce de la fase final antes de que se conozcan los rivales. Se corre a mano en el SQL editor de Supabase.

| Campo | Tipo | Notas |
|-------|------|-------|
| id | uuid PK | |
| category_id | uuid FK → categories | `on delete cascade` |
| phase | text | `quarterfinal \| semifinal \| final \| third_place` (los partidos por puesto quedan fuera) |
| match_number | integer | 1 a 4 |
| scheduled_date | date nullable | |
| scheduled_time | time nullable | |
| created_at / updated_at | timestamptz | |

`unique (category_id, phase, match_number)`. **Clave del cruce**: cuartos usa el `matchNumber` de `bracket.quarterfinals` (1 a 4), semifinal el de `bracket.semifinals` (1 o 2), final y 3.er puesto siempre 1 (`lib/playoffs/slotSchedule.ts`).

- Cuando el cruce ya tiene una **serie** cargada, **manda la fecha de la serie** y este horario se ignora (`resolveDisplayedSchedule`). Al crear la serie desde el panel se precarga la fecha y la hora del cruce.
- **Por qué no se hicieron nullable `series.home_team_id` / `away_team_id`**: toda la lógica de resultados, tabla y semifinales (emparejado por equipos) asume que una serie tiene los dos equipos; relajar el NOT NULL obligaría a revisar todo eso por un dato que es solo de calendario. Una tabla aparte no toca `series` ni la tabla de posiciones.
- **Cambio de formato**: `match_number` significa otro cruce según el formato elegido, así que cuando `categories.playoff_format` cambia de verdad (se compara con el valor guardado; cambiar solo `placement_mode` no cuenta) `setCategoryPlayoffFormat` borra todos los horarios de cruce de la categoría (tolera que la tabla no exista) y devuelve cuántos borró. El panel avisa antes de guardar si hay horarios cargados y muestra cuántos se borraron. Las series ya creadas no se tocan.
- RLS: lectura pública (`public_select_playoff_slot_schedules`), sin policies de escritura; escribe solo el service role desde `setPlayoffSlotSchedule` (guardia admin). Sin la migración, el sitio sigue andando (la lectura devuelve vacío) y el panel avisa al guardar.

---

## tournament_photos (Sprint L6)

Galería pública de fotos de premiación por edición/categoría. Storage: bucket `premiaciones` en
Supabase Storage, **público de solo lectura** (fotos promocionales, no es dato sensible según
CLAUDE.md — esa regla aplica a teléfonos/contacto).

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | uuid PK | |
| tournament_id | uuid FK → tournaments | |
| category_id | uuid FK → categories, nullable | `null` = foto general de la edición |
| storage_path | text | Path dentro del bucket `premiaciones` (`{tournament_id}/{uuid}.{ext}`) |
| caption | text nullable | |
| sort_order | int | Orden dentro del grupo (mismo `tournament_id` + `category_id`) |
| created_at | timestamptz | |

**Único escritor**: `lib/data/tournament-photos.ts` (`addPhoto`, `deletePhoto`, `reorderPhotos`),
llamado desde las server actions de `app/actions/admin.ts` (verifican `isAdminUser`). Las subidas
usan el admin client (service role) para el insert y para `storage.from("premiaciones").upload(...)`.

---

## tournament_sponsors (Liga por edición)

Sponsors visibles en el carrusel de la **edición activa** de Liga. Cada registro pertenece a un
`tournament`; no se replica automáticamente a otras ediciones. El panel permite cargar, editar,
reemplazar el logo, ordenar y eliminar sponsors de cualquier edición.

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | uuid PK | |
| tournament_id | uuid FK → tournaments | Edición de Liga; borrado en cascada |
| name | text | Nombre de marca, entre 1 y 100 caracteres |
| storage_path | text | Path generado `{tournament_id}/{uuid}.{ext}` |
| sort_order | integer | Orden del carrusel dentro de la edición |
| created_at | timestamptz | |

Storage usa el bucket público `liga-sponsors`; la lectura es pública y las escrituras se hacen
solo desde server actions con rol admin verificado y cliente service role. Se aceptan logos PNG,
JPG y WebP de hasta 5 MB, con tipo y firma comprobados en el servidor. La tabla tiene RLS con
política pública solo de lectura. La vista pública consulta exclusivamente los sponsors del
`tournament_id` activo y oculta el bloque si no hay sponsors cargados.

---

## Circuito del Parque (Sprint C3)

Módulo aislado (ver ADR-002/ADR-005) — torneos mensuales del circuito, prefijo `circuito_`,
tipado en `lib/supabase/types.ts` desde el día 1 (no repetir el patrón `any` de `mid_master_*`).
Reglas deportivas: `reglas-circuito-del-parque.md`. `players` es el único dato compartido con
Liga/Mid Master (ADR-002).

El esquema nace en la migración 008 y suma `position` y `zone` en la 009. El módulo está en uso:
motor de cuadros y cálculos puros en `lib/circuito/`, acceso a datos en `lib/data/circuito/`, panel
en `/panel-circuito/mensual` y vistas públicas bajo `/circuito-del-parque` (torneos y ranking).

RLS (migraciones 008 y 010): lectura pública y sin policies de escritura; escribe solo el service
role desde las server actions.

### circuito_editions

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | uuid PK | |
| slug | text, único | |
| name | text | Ej: "Roland Garros" |
| month | int | 1-12. Enero/Mayo/Julio/Septiembre son "Grand Slam" (ver reglas) |
| year | int | |
| status | text | `upcoming`, `active`, `finished` |
| registration_open | boolean | Default `false`. Inscripción abierta: la web lo anuncia (migración 028, a mano; sin ella se toma como cerrada) |
| registration_closes_on | date nullable | Fecha de cierre, solo informativa: no cierra nada (migración 031, a mano; sin ella no se muestra) |
| created_at | timestamptz | |

### circuito_categories

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | uuid PK | |
| edition_id | uuid FK → circuito_editions | |
| name | text | Una de las categorías fijas de la temporada (13 en 2026, 18 desde 2027; ver reglas) o una agregada a mano |
| slug | text | Único por `edition_id` |
| type | text | `single`, `dobles` |
| draw_size | int nullable | Cantidad de inscriptos ese mes — **no es fijo**, varía mes a mes; `null` hasta que cierran inscripciones. En los torneos importados de 2024 y 2025 también queda en `null` si la categoría está a medias o si se jugó en dos zonas con 8 inscriptos (hoy 8 es eliminación): esas dos zonas se reconocen por sus partidos (`lib/circuito/drawFormat.ts`) |
| sort_order | int | |
| created_at / updated_at | timestamptz | |

### circuito_participants

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | uuid PK | |
| category_id | uuid FK → circuito_categories | |
| player_id | uuid FK → players, nullable | `null` en participantes importados de Challonge sin reconciliar todavía (Sprint C7) y en los lugares "A confirmar" (sin jugadores y `display_name = 'A confirmar'`, ver `lib/circuito/toConfirm.ts`) |
| player_2_id | uuid FK → players, nullable | Pareja, solo en categorías `dobles` |
| display_name | text | Nombre a mostrar; guarda el nombre crudo del import cuando `player_id` es `null` |
| seed | int nullable | Cabeza de serie (ver reglas: ranking vigente / manual en el primer torneo 2026; desde 2027, Ranking de 12 meses y elección del organizador) |
| created_at / updated_at | timestamptz | |

### circuito_matches

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | uuid PK | |
| category_id | uuid FK → circuito_categories | |
| bracket | text | `main`, `repechaje` — el repechaje es un cuadro aparte, solo existe con 8+ inscriptos |
| round_number | int | Ronda dentro de su `bracket` |
| position | int | Índice 0-based dentro de `(category_id, bracket, round_number)` — sin esto no hay forma determinística de saber a qué partido de la ronda siguiente avanza el ganador (Sprint C5, migración 009) |
| zone | text nullable | `A` / `B` — solo en los partidos de zona del formato 6-7 inscriptos (`groups_then_knockout`) |
| participant_a_id / participant_b_id | uuid FK → circuito_participants, nullable | `null` hasta que el motor de cuadros (C4) o un resultado previo define quién juega |
| score | text nullable | Tercer set `7-6` fijo salvo en la final (score real); WO se registra `6-0 6-0` |
| winner_id | uuid FK → circuito_participants, nullable | |
| is_walkover | boolean | Default `false` |
| is_retirement | boolean | Default `false`. Terminó por retiro: se retiró el que perdió y `score` guarda lo jugado (`6-4 2-2`). Excluyente con `is_walkover` (migración 026, a mano) |
| third_set_is_super_tiebreak | boolean nullable | El tercer set fue súper tie-break (`true`) o set normal (`false`); `null` = no se sabe o no hubo. No se deduce del puntaje (migración 027, a mano) |
| status | text | `pending`, `scheduled`, `played`, `walkover` |
| scheduled_date / scheduled_time | date / time, nullable | Día y hora de Argentina, tal como se cargan en el panel |
| venue_id | text FK → circuito_venues, nullable | Sede. `null` = Parque Tenis (migración 034, a mano) |
| created_at / updated_at | timestamptz | |

Un bye (participante único, `participant_b_id = null` con `participant_a_id` definido) no
necesita carga de resultado — `lib/data/circuito/bracket.ts` lo avanza solo a la ronda
siguiente al generar el cuadro.

### circuito_ranking_points

Snapshot recalculado — **nunca se edita a mano** (mismo criterio que `standings_snapshot`).
Único punto de escritura real: `lib/data/circuito/ranking.ts`
(`upsertCircuitoRankingPoints`/`recalculateAndPersistCircuitRanking`), reforzado por
`lib/data/__tests__/circuito-ranking-write-boundary.test.ts` (Sprint C5). Un participante de
dobles acredita los mismos puntos a sus 2 jugadores (el ranking es por `player_id`, no por pareja).
El import histórico 2026 (Sprint C7, `scripts/import-circuito-ranking-sheet.ts`) también pasa por
`upsertCircuitoRankingPoints`, calculando los puntos desde una planilla externa en vez de
`circuito_matches` — ver `reglas-circuito-del-parque.md`.

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | uuid PK | |
| player_id | uuid FK → players | |
| category_id | uuid FK → circuito_categories | |
| edition_id | uuid FK → circuito_editions | |
| points | int | Ver escala Grand Slam / normal en `reglas-circuito-del-parque.md` |
| computed_at | timestamptz | |

Unicidad: `(player_id, category_id, edition_id)` — un jugador tiene un único puntaje por
categoría y edición.

### Inscripción online (migración 029, a mano)

Un envío del formulario es una fila de `circuito_registrations` y una de `circuito_registration_categories` por cada
categoría elegida. Las dos tienen RLS activada **sin policies** y sin permisos para anon/authenticated: solo la service
role las lee y escribe (`lib/data/circuito/registrations.ts`), también en el alta pública. El número de contacto vive
solo acá: nunca en `circuito_participants` ni en `players`, que son de lectura pública. Sin la migración, la lectura
devuelve vacío y el alta contesta que no se pudo enviar.

La lógica pura está en `lib/circuito/registration/`: validación (`schema.ts`), parejas anotadas dos veces
(`duplicatePairs.ts`), persona repetida en single (`duplicateSingles.ts`), fichas sugeridas (`suggestPlayers.ts`), mínimo
de inscriptos, solo para el panel (`minimum.ts`), aviso de ascenso (`promotion.ts`) y lo que muestra el panel (`panel.ts`).

**circuito_registrations**

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | uuid PK | |
| edition_id | uuid FK → circuito_editions (cascade), nullable | Torneo mensual. Va esta o la siguiente, exactamente una (migración 035) |
| americano_id | uuid FK → circuito_americanos (cascade), nullable | Americano (migración 035) |
| player_name | text | Nombre y apellido como los escribió. Máx. 80 |
| contact_phone | text | **Privado.** 8 a 30 caracteres |
| created_at | timestamptz | |

**circuito_registration_categories**

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | uuid PK | |
| registration_id | uuid FK → circuito_registrations (cascade) | |
| category_id | uuid FK → circuito_categories (cascade), nullable | Única por envío. Que sea de la misma edición lo valida el servidor. Va esta o la siguiente, exactamente una (migración 035) |
| americano_category_id | uuid FK → circuito_americano_categories, nullable | Única por envío (migración 035). Que sea del mismo americano que el envío lo valida el servidor |
| partner_name | text nullable | Compañero, obligatorio en `dobles` (lo valida el servidor); `null` en `single`. Máx. 80 |
| status | text | `pending` (default), `confirmed`, `rejected` |
| paid | boolean | Default `false`. "Pagó", en el club. No es público ni condiciona nada |
| participant_id | uuid FK → circuito_participants (set null) | El inscripto que quedó al confirmar (migración 031). `null` en una confirmada: se lo quitó de la categoría, se confirmó antes de la 031 o no se pudo guardar. En un americano, siempre `null` |
| player_id / player_2_id | uuid FK → players, nullable | Las fichas de una inscripción confirmada a un americano; la segunda, en doble y mixto (migración 036). `null` en las mensuales. Una ficha con inscripciones no se puede borrar; al unificar dos fichas pasan a la que queda (`lib/players/mergePlayers.ts`) |
| created_at / updated_at | timestamptz | |

### Fuera de la Carrera (migración 031, a mano)

**circuito_race_exclusions**: jugadores que el organizador sacó de la Carrera de una categoría en un año, por un ascenso.
Lectura pública (la usa la página de la Carrera) y escritura solo con la service role. No toca los puntos; borrar la fila lo
devuelve. Sin la migración, nadie está afuera (`lib/data/circuito/raceExclusions.ts`).

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | uuid PK | |
| player_id | uuid FK → players (cascade) | |
| category_slug | text | La categoría en el Ranking (`rankingCategorySlug`). Única por año y jugador |
| year | int | |
| created_at | timestamptz | |

### Ranking de cada sorteo (migración 032, a mano)

**circuito_draw_rankings**: con qué Ranking se sorteó cada categoría desde 2027, para que rehacer el sorteo dé el mismo
orden (`lib/data/circuito/drawSeeding.ts`). RLS activada sin policies: solo la service role. Sin la migración se sortea
igual: al rehacer se usan el Ranking de ese momento y el orden de los preclasificados que había, y el panel lo avisa.

| Campo | Tipo | Descripción |
|-------|------|-------------|
| category_id | uuid PK, FK → circuito_categories (cascade) | |
| positions | jsonb | Puesto de cada jugador justo antes del sorteo: `{player_id: puesto}` |
| choices | jsonb | Lo que eligió el organizador, en orden: `[{picked, among}]`, con `player_id` del primer jugador de cada inscripto |
| created_at / updated_at | timestamptz | |

### Empates de zona que define el organizador (migración 033, a mano)

**circuito_zone_tie_choices**: quién pasa en una zona donde tres o más empataron en el primero o el segundo puesto, en los
torneos mensuales y en los Master desde 2027 (`lib/data/circuito/zoneTies.ts`). Lectura pública y escritura solo con la
service role. Una fila por zona. La elección vale mientras los empatados sean los mismos. Sin la migración, esos empates
quedan "a definir" y el panel avisa que no se puede guardar.

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | uuid PK | |
| category_id | uuid FK → circuito_categories (cascade) | Torneo mensual. Va esta o la siguiente, nunca las dos |
| master_category_id | uuid FK → mid_master_categories (cascade) | Mid Master o Final Master |
| zone | text | `A`, `B` o `unica` (4 y 5 inscriptos). Única por categoría |
| tied_ids | uuid[] | Los inscriptos empatados cuando se eligió (3 o más) |
| picked_ids | uuid[] | Quiénes ocupan los puestos en juego, en orden (1 o 2) |
| created_at / updated_at | timestamptz | |

### Sedes del Circuito (migración 034, a mano)

**circuito_venues**: dónde se juegan los partidos del Circuito y de los Master. Lectura pública y escritura solo con la
service role; no hay pantalla para agregarlas (`operacion.md`). La migración carga `parque-tenis` y `ducilo`. El nombre, la
dirección y el mapa de Parque Tenis salen del código (`DEFAULT_VENUE`, `lib/circuito/venues.ts`), no de su fila.

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | text PK | Nombre corto, en minúsculas y con guiones. No se cambia: es lo que guardan los partidos |
| name | text | |
| address | text | |
| map_url | text | Link al mapa (`https://`) |
| display_order | integer | Orden en el panel; Parque Tenis va siempre primera |
| created_at | timestamptz | |

`circuito_matches.venue_id` y `mid_master_matches.venue_id` guardan la sede; `null` es Parque Tenis, y así quedan todos los
partidos anteriores. Sin la migración se cargan día y hora, y el panel avisa que falta para elegir la sede. Lecturas:
`getVenues` y `getVenueCounts` (`lib/data/circuito/venues.ts`), `readSchedule` (`lib/circuito/matchSchedule.ts`) y `venueOf`.
Para mostrar un partido mensual (web, imagen, cronograma) se usa `shownSchedule` (`lib/circuito/scheduleEditor.ts`), que da
`null` en un pase libre aunque su fila tenga algo cargado. En las páginas públicas, `categoryWhen` (`lib/circuito/matchWhen.ts`) ya lo
aplica, con las sedes de `getPublicVenues`.
Escritura: `saveMatchSchedules` (`lib/data/circuito/matchSchedule.ts`).

### Americanos del Circuito (migración 035, a mano)

Tres tablas de lectura pública y escritura solo con la service role (`lib/data/circuito/americanos.ts`). Los **resultados** se
pueden leer con la clave pública recién con el americano terminado. Los puntos no se guardan: salen del escalón
(`lib/circuito/americanos.ts`) y se suman al armar cada tabla (`lib/circuito/americanoPoints.ts`), nunca en
`circuito_ranking_points`, que es de los torneos mensuales. Sin la migración no hay americanos y los rankings salen igual.

**circuito_americanos**

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | uuid PK | |
| date | date | Desde 2027. Única junto con `kind` |
| kind | text | `single`, `doble`, `mixto` o `aniversario` (por equipos) |
| awards_points | boolean | Si suma puntos. El Aniversario no puede |
| status | text | `upcoming` (default) o `finished`: terminado, con los resultados publicados |
| registration_open | boolean | Inscripción abierta. Se abre y se cierra a mano |
| registration_closes_on | date nullable | Fecha de cierre. Solo informa |
| winner_team | text nullable | Equipo ganador del Aniversario, escrito por el organizador (migración 036). Máx. 80; `null` en los demás |
| calendar_date | date nullable | Su fecha original en el calendario 2027, que no cambia al moverlo (migración 037). Única junto con `kind`; `null` si no es del calendario |
| created_at | timestamptz | |

**circuito_americano_categories**

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | uuid PK | |
| americano_id | uuid FK → circuito_americanos (cascade) | |
| category_slug | text | La categoría en el Ranking. Única por americano. Con resultados o inscripciones no se puede borrar |
| created_at | timestamptz | |

**circuito_americano_results**: una fila por jugador.

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | uuid PK | |
| category_id | uuid FK → circuito_americano_categories | |
| player_id | uuid FK → players | Único por categoría |
| step | text | `champion`, `runner_up`, `semifinal`, `quarterfinal`, `round_of_16` o `participant`. Se puede compartir |
| pair_id | uuid nullable | El mismo en las dos filas de una pareja; `null` en single |
| pair_order | smallint nullable | 1 o 2: a quién se nombra primero |
| created_at | timestamptz | |

Todo lo que suma en una categoría se lee con `getCategoryScores` (`lib/data/circuito/ranking12Months.ts`): lo usan el Ranking,
la Carrera, el sorteo, los Master y el panel.

### Límite de envíos de formularios públicos (migración 030, a mano)

**public_form_submissions**: una fila por envío, para frenar abusos (`lib/data/circuito/submissionLimit.ts`). RLS activada
sin policies: solo la service role. No guarda la dirección IP ni datos del formulario. Las filas vencidas se borran con los
envíos siguientes. Sin la migración el formulario anda igual, sin límite.

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | uuid PK | |
| form | text | Qué formulario: `circuito-inscripcion` |
| origin_hash | text | 64 caracteres. Huella (HMAC-SHA256) de la dirección de quien envía |
| created_at | timestamptz | |

### Final Master (migraciones 018, 019 y 020)

El Final Master reutiliza las tablas del Mid Master (`mid_master_editions`, `_categories`,
`_groups`, `_participants`, `_matches`); se distingue por el slug de la edición
(`final-master-YYYY`). Desde 2027 el panel arma igual el Mid Master (`mid-master-YYYY`), y los dos llevan las categorías
jugadas en el año, con el slug del Circuito. `status`: `upcoming` = borrador (la web pública no lo muestra), `active` =
publicado, `finished` = terminado.

- **018**: `mid_master_participants` suma `player_id` y `player_2_id` (uuid FK → `players`,
  nullable; en dobles se usan los dos) y `group_name` pasa a admitir null (inscriptos todavía sin
  zona).
- **019** (índices únicos, también aplican al Mid Master): zona `(category_id, name)`; cuadro final
  `(category_id, phase, match_order)` con `group_id` null; partidos de zona
  `(group_id, participant_1_id, participant_2_id)`; inscriptos `(category_id, player_id)` con
  `player_id` cargado.
- **020**: índice único `(category_id, player_2_id)` con `player_2_id` cargado.

Las migraciones 019 y 020 omiten (con `NOTICE`) un índice si hay duplicados que lo impidan.

### Parque Coin (migraciones 038 y 039, a mano)

Reglas en `reglas-parque-coin.md`, decisión en ADR-010. Las tablas son **solo-agregar**: un disparador rechaza editar,
borrar y vaciar, también con la service role. RLS activada sin ninguna policy y sin permisos para `anon` ni `authenticated`.
Las toca solo `lib/data/parque-coin/index.ts`. **El saldo no se guarda**: sale de recorrer los movimientos en orden de `id`
(`coinBalance`, `lib/parque-coin/balance.ts`).

**parque_coin_rules**: cuántas monedas da cada cosa. Los valores están solo acá: cambiar uno es sumar una fila.

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | bigint PK | |
| concept | text | Qué premia (`monthly_play`, `streak_2`, `master_champion`...). `streak_N` es lo que se suma a `monthly_play` en el N.º mes seguido |
| coins | integer | 0 o más |
| valid_from | date | Desde qué día vale. Única con `concept` |
| created_at | timestamptz | |

**parque_coin_movements**: el libro. Única por (`player_id`, `reason`, `reference`, `revision`).

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | bigint PK | El orden del libro |
| player_id | uuid FK → players | La ficha con la que se anotó. Si después se unió a otra, cuenta para la vigente por `player_redirects` |
| amount | integer | Con signo, distinto de 0 |
| reason | text | `play`, `streak`, `podium`, `repechage`, `interparque_win`, `interparque_champion`, `adjustment`, `redemption` (canje) o `correction` |
| reference | text | El hecho: `circuito-categoria:<id>`, `circuito-mes:AAAA-MM`, `master-categoria:<id>`, `americano-categoria:<id>`, `interparque-partido:<id>` o `interparque-edicion:<id>`. En una corrección, el id que revierte |
| revision | integer | 1; sube cuando el mismo hecho se corrigió y se vuelve a acreditar |
| rule_id | bigint FK → parque_coin_rules | La regla aplicada. Solo en lo ganado |
| reverses_id | bigint FK → parque_coin_movements | Único. Solo en una corrección, que es la inversa exacta y va en la misma ficha (`player_id`) que ese movimiento |
| credited_at | timestamptz | |
| expires_on | date | Último día en que valen, inclusive. Solo en los ingresos |
| detail | text | Obligatorio en un ajuste |
| created_by | text | Quién lo hizo. Obligatorio en un ajuste y en un canje |

**parque_coin_redeem** (función, solo service role): la única entrada de un canje. Bloquea al jugador y rechaza si el libro no
es el que se leyó para calcular el saldo o si el canje lo supera. Desde la 039, repetir un pedido ya anulado da el error `PC003` y
repetirlo por otra cantidad, `PC004`.

La 039 suma además el índice único parcial `interparque_players_edition_player_uidx` (`edition_id`, `player_id`) con
`player_id` cargado: una ficha es la de un solo jugador por edición. Si ya hay repetidas lo omite con un `NOTICE`.

**parque_coin_start** (migración 039): si Parque Coin empezó. Una sola fila posible; vacía, no se acredita nada.

| Campo | Tipo | Descripción |
|-------|------|-------------|
| only_row | boolean PK | Siempre `true`: impide una segunda fila |
| started_at | timestamptz | Cuándo se tocó "Empezar a acreditar" |
| started_by | text | Quién |

---

## Previsto (no implementado)

**Plan, no esquema actual.** Nada de esta sección existe en la base. Los nombres de tablas y
columnas que faltan se definen en la migración de cada etapa (`plan-circuito-2027.md`).

| Cambio | Detalle | ADR |
|--------|---------|-----|
| `players.slug` | Nueva columna única para la dirección pública del jugador | ADR-008 |
| Redirección de fichas unidas | Tabla nueva | ADR-008 |
| `interparque_players.player_id` | Nueva columna, vínculo con `players` | ADR-008 |
| `mid_master_participants.player_id` / `player_2_id` | Ya existen (migración 018); falta completarlas para el Mid Master | ADR-008 |
| Vínculo cuenta ↔ jugador | Tabla nueva, con aprobación del club | ADR-009 |

El plan suma además la migración de creación de las tablas `mid_master_*`
(`plan-circuito-2027.md`, PR 1.1). El catálogo y los pedidos de canje ya no van (D51, D56).

La capa de lectura `lib/players/history` (ADR-007) no agrega tablas.

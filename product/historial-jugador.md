# Historial por jugador

Capa de solo lectura que junta los partidos de un jugador (`players.id`) en todas las competencias y calcula récord,
cara a cara, rachas y palmarés. La usa el perfil de jugador (`/jugadores/[slug]`, apagado: `operacion.md`). Revisión a ojo contra el sitio:

```
npm run preview:historial -- --player <id o nombre> [--vs <id o nombre>]
```

## Código

| Archivo | Qué hace |
|---------|----------|
| `lib/players/history/types.ts` | Partido normalizado, logro (título o final) y ronda alcanzada |
| `lib/players/history/adapters/` | Un adaptador puro por competencia: filas ya leídas → historial |
| `lib/players/history/stats.ts`, `order.ts` | Filtros, récord, cara a cara, rivales, rachas, palmarés y orden |
| `lib/data/players/history.ts` | Lectura con el cliente público (server-only) |

## Partido normalizado

Identificador `<competencia>:<id de la fila>`, competencia, modalidad (single / dobles), torneo, categoría
(Interparque no tiene), cuadro (principal / repechaje), instancia, fecha con precisión, lado propio y lado rival (cada
jugador con `playerId` si tiene ficha y siempre el nombre), `marcador`, `posicionEnMarcador`, `secuencia`, resultado
desde el jugador, `esWO`, `marcadorIncompleto` y `conRetiro` (solo el Circuito mensual guarda la marca de retiro).

**Marcador**: va siempre como lo muestra el sitio, y el sitio no usa el mismo criterio en todas las competencias.
`posicionEnMarcador` (1 o 2) dice cuál número de cada set es del jugador del historial (y su compañero).

| Competencia | Cómo lo muestra el sitio |
|---|---|
| Circuito, Interparque | desde el lado del ganador |
| Liga | local – visitante |
| Mid / Final Master | participante 1 – participante 2 |

La fecha es `dia` o `mes` (Circuito: mes de la edición). Un partido de Mid o Final Master sin `scheduled_date` queda
como `mes`, tomado de los partidos fechados de su categoría (o de la edición): el último día jugado hasta su instancia.
Ese día se guarda en `fecha.orden`, solo para ordenar. En Liga e Interparque, o sin ningún partido fechado, un partido
sin fecha queda `anio`.

Orden: año, mes y día, lo más reciente primero (lo que no tiene ese dato va al final del año o del mes); dentro de la
misma fecha y torneo, los partidos van agrupados por categoría y, en cada una, el repechaje antes que el cuadro
principal (se juega después de la derrota) y después la instancia más avanzada primero.

Con la misma instancia (partidos de zona o fecha, o "sin determinar") decide `secuencia`: el número de ronda de la
fuente (Circuito `round_number`, Liga `rounds.round_number`; mayor = más reciente) y después la posición (Circuito
`position`, cancha en la Liga, `match_order` en Mid y Final Master). La posición no es cronológica: solo fija un orden.
El id desempata lo que queda. **La racha actual es aproximada** cuando la ronda no se conoce (Mid y Final Master dentro
de una fase sin fechas distintas, Interparque el mismo día) o no es fiable (categorías importadas de Challonge con
partidos "sin determinar"), y en general entre partidos del Circuito de un mismo mes en torneos o categorías distintas,
que no tienen un orden conocido.

## Reglas (decididas por el dueño)

- R1. Entran Liga, Circuito mensual, Mid Master, Final Master e Interparque.
- R2. En dobles todo es por persona. Cara a cara: partidos en lados opuestos, single o dobles. Compañeros: aparte.
- R3. Récord en single, dobles y total.
- R4. El repechaje cuenta igual y va etiquetado.
- R5. Los WO no figuran ni cuentan.
- R6. Solo desde 2024.
- R7. El Circuito se ordena y muestra por mes y año de la edición.
- R8. Palmarés: títulos y finales; si no hay ninguno, la mejor ronda (del cuadro principal).
- R9. Una final ganada por WO es título aunque el partido no figure.
- R10. Nada de datos privados ni de inscripciones.

Un partido sin ganador o sin rival no es un partido jugado. La mejor ronda cuenta también las instancias a las que se
llegó con un partido por WO.

## De dónde sale cada competencia

| Competencia | Tablas | Instancia | Campeón / finalista | Marca de WO |
|---|---|---|---|---|
| Circuito | `circuito_*` | `bracketTree.ts`, `bracketDisplay.ts` | árbol del cuadro; en zonas, `categoryStatus.ts` | `is_walkover` |
| Mid / Final Master | `mid_master_*` (sin ediciones en borrador) | `phase` | partido `final` | `is_walkover` (migración 025) |
| Liga | `court_matches`, `series`, `rounds` | `rounds.phase` | serie `final` + `team_players` activos | `is_court_walkover`, `is_general_walkover`, serie `walkover` |
| Interparque | `interparque_*` | todos contra todos | `is_champion` (no hay finalista) | `is_walkover` (migración 039; los de antes, sin marcar: OQ-56) |

- **WO en Mid Master y Final Master** (D37): se excluyen los partidos con `is_walkover = true`. Hasta correr la migración
  025 y aplicar el marcado (`npm run mark:wo-master -- --file <csv revisado> --apply --out <reversión.csv>`), los 6-0 6-0
  cargados cuentan como jugados en historial, récord, cara a cara y palmarés. De los 55 revisados por el dueño, 47 fueron
  WO y 8 se jugaron.
- **WO del Circuito todavía sin marcar**: en producción casi ningún 6-0 6-0 está marcado como WO (3 de 1080 partidos
  tienen `is_walkover = true`). Hay 176 candidatos sin marcar, de los cuales el dueño ya revisó y confirmó 166 como WO.
  Hasta correr `npm run mark:wo -- --file <csv revisado> --apply --out <reversión.csv>`, el historial y el récord cuentan
  esos partidos como jugados.
- Mid Master e Interparque solo aparecen para jugadores vinculados (`player_id`; `npm run link:mid-master`,
  `npm run link:interparque`). Sin la migración 024, Interparque devuelve vacío.
- La Liga es por equipos: el título es del equipo (`porEquipo`). No se usa el podio cargado a mano (Nico, 2026-12-30).
- En el Circuito, el jugador sin ficha se muestra con el nombre del participante.

## Qué queda "sin determinar"

Nunca se adivina una ronda ni un campeón.

- **Categoría de zona importada de Challonge en la que el par de la final ya se había cruzado**: el orden guardado no
  dice cuál de los dos partidos fue la final (puede estar mezclada con la primera ronda). Los dos quedan sin
  determinar. El campeón y el finalista se informan solo si los dos partidos los ganó el mismo.
- **Cuadro de eliminación que no arma árbol** y cuyos resultados no cierran como eliminación directa (falta la final,
  hay más de un invicto o alguien perdió dos veces): típico de repechajes importados incompletos.
- **Cuadro a medio cargar** (menos rondas que las que pide la cantidad de inscriptos) y zonas que no se pueden
  reconstruir.

## Abierto

- OQ-56 (WO de Interparque anteriores a la marca), OQ-58 (finales perdidas que se listan) y OQ-91 (perfil).

Resuelto el 2026-12-30: ganar el repechaje no es título y se lista aparte; los abandonados cuentan; los campeones de la Liga
cargados como texto no dan título; el 2.º de un todos contra todos de 5 es `subcampeon` y figura entre las finales.
Ese 2.º sale de la misma tabla que el campeón: hasta 2026 `calculateZoneStandings`, desde 2027 `buildZoneTable`.

## Informe de implementación (medido en producción el 2026-12-23)

Rutas relativas a `lib/`; las líneas son las de esta versión.

| Competencia | Ronda | Campeón / finalista | WO |
|---|---|---|---|
| Circuito | `players/history/adapters/circuito.ts:96` (eliminación), `:137` (zonas), `:226`; usa `circuito/bracketTree.ts:317` y `:88`, `circuito/bracketDisplay.ts:318` | mismas funciones y `circuito/categoryStatus.ts:190` | `circuito.ts:300` |
| Mid / Final Master | `players/history/adapters/master.ts:63` | `master.ts:116` | `master.ts`: `is_walkover` (D37; ver arriba) |
| Liga | `players/history/adapters/liga.ts:47` | `liga.ts:128` (criterio de `data/playoffs.ts:110`) | `liga.ts:110` |
| Interparque | `players/history/adapters/interparque.ts:64` | `interparque.ts:52` | no tiene (OQ-56) |

Sin determinar o sin dato:

- Circuito: 47 de 1080 partidos sin instancia (36 jugados y sin WO), en 11 de 63 categorías. Cuadro principal sin
  campeón: 10 de 63, todos con cruces sin ganador. Repechaje sin campeón: 15 de 44 (8 con cruces sin ganador y 7 con
  todos cargados). Con campeón y sin finalista: 1.
- Mid / Final Master: ninguna instancia sin determinar. Con ganador y sin `scheduled_date`: 10 en cada edición; en los
  historiales aparecen los 10 del Final Master, con precisión `mes`. El Mid Master no aparece: 0 de sus 64
  participantes están vinculados.
- Liga: 356 partidos, todos con día e instancia. 21 de 27 categorías no tienen serie `final` y las 6 series `final`
  no tienen ganador: hoy no sale ningún título de Liga.
- Interparque: en producción falta `interparque_players.player_id` (migración 024), así que devuelve vacío. Tiene 49
  partidos completados, todos fechados, y 1 de 2 ediciones sin campeón.

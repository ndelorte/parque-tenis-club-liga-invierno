# Reglas deportivas — Liga de Invierno

> Fuente: PRD secciones 9, 10, 11.
> No inferir reglas no documentadas. Todo gap va a `/product/open-questions.md`.

---

## Categorías

El torneo tiene 6 categorías:

| Slug | Nombre |
|------|--------|
| `caballeros-a` | Caballeros A |
| `caballeros-b` | Caballeros B |
| `damas-a` | Damas A |
| `damas-b` | Damas B |
| `mixto-a` | Mixto A |
| `mixto-b` | Mixto B |

A y B cuentan como categorías diferentes a todos los efectos.

---

## Cantidad de equipos

- La mayoría de las categorías tienen **6 equipos**.
- **Mixto B** tiene **5 equipos**.
- El sistema no debe asumir que todas las categorías tienen la misma cantidad de equipos.

---

## Formato de fase regular

- Todos contra todos, **ida y vuelta**.
- Cada equipo juega **dos veces** contra cada rival (ambas en Parque Tenis Club).
- Todos los partidos se juegan en Parque Tenis Club.

---

## Serie


Una serie es el enfrentamiento entre dos equipos en una fecha.

Cada serie se compone de **3 canchas de dobles**:

```
Cancha 1
Cancha 2
Cancha 3
```

**Gana la serie** el equipo que gane **2 de las 3 canchas**.

Ejemplo:
```
Equipo A vs Equipo B

Cancha 1: gana Equipo A
Cancha 2: gana Equipo B
Cancha 3: gana Equipo A

Resultado: Equipo A gana la serie 2-1
```

---

## Sistema de puntos

| Resultado | Puntos |
|-----------|--------|
| Serie ganada | 2 puntos |
| Serie perdida | 1 punto |
| WO general (equipo ausente) | 0 puntos |

Los puntos se aplican a la **serie**, no a cada cancha individual.

El equipo ganador en un WO general recibe 2 puntos (ver sección WO general).

---

## Resultados de canchas

Los scores se cargan con **sets completos**.

El tercer set, aunque en la realidad se juegue como supertiebreak, se registra siempre como:

```
7-6
```

Ejemplo de score completo:
```
6-4 3-6 7-6
```

---

## WO general

Ocurre cuando un equipo **no se presenta a la serie completa**.

Las **3 canchas** de la serie se registran como **6-0 6-0** a favor del equipo presente. Si la
serie ya tenía resultados cargados y se convierte en WO general, esos resultados se reemplazan
todos por 6-0 6-0 (respuesta a OQ-08, 2026-09-27). Así el detalle de canchas coincide con lo
que computa la tabla (3 canchas, 6 sets y 36 games).

### Computa para el equipo ganador:

| Estadística | Valor |
|-------------|-------|
| Puntos | +2 |
| Canchas ganadas | +3 |
| Canchas perdidas | +0 |
| Sets ganados | +6 |
| Sets perdidos | +0 |
| Games ganados | +36 |
| Games perdidos | +0 |

### Computa para el equipo perdedor (ausente):

| Estadística | Valor |
|-------------|-------|
| Puntos | +0 |
| Canchas ganadas | +0 |
| Canchas perdidas | +3 |
| Sets ganados | +0 |
| Sets perdidos | +6 |
| Games ganados | +0 |
| Games perdidos | +36 |

En la base de datos: `series.is_general_walkover = true`.

---

## WO de cancha individual

Ocurre cuando un equipo **no presenta pareja para exactamente una cancha**, pero sí se presenta con jugadores en las otras dos.

- **Es siempre la cancha 3** (decisión del organizador, 06/11/2026). Se juegan las canchas 1 y 2.
- **No cuenta como WO general.**
- La cancha 3 se carga como: `6-0 6-0` con `is_court_walkover = true`, a favor del rival del equipo que da el WO.
- El panel y el servidor rechazan un WO de cancha en las canchas 1 y 2 (`lib/tournament/courtWalkoverRule.ts`). Los datos históricos no se modifican.
- Si el WO de cancha se avisa con **menos de 24 hs** de anticipación al partido, el equipo debe abonar la totalidad del valor de la fecha.

### Regla de presentación mínima

Un equipo **debe presentar pareja para al menos 2 canchas**. No puede presentar jugadores en solo 1 cancha.

| Canchas con jugadores | Canchas en WO | Clasificación |
|-----------------------|---------------|---------------|
| 3 | 0 | Serie normal |
| 2 | 1 | WO de cancha individual (siempre la cancha 3) |
| 1 | 2 | WO general |
| 0 | 3 | WO general |

En la base de datos: `court_matches.is_court_walkover = true` (solo para esa cancha).

---

## Ausencia, valores y fechas (decisión del organizador, 06/11/2026)

- **Equipo que no se presenta:** si avisa con menos de 24 hs de anticipación al horario del partido, además de perder el partido debe abonar la totalidad del valor de la fecha (también aplica al WO general).
- **Inscripción por equipo:** $150.000, a pagar antes del inicio del torneo.
- **Cada fecha:** $108.000 por equipo, a pagar el total el mismo día del partido y antes del comienzo.
- **Calendario:** la Liga de Verano se disputa de diciembre a febrero y la Liga de Invierno de julio a septiembre.
- **Liga de Verano 26/27:** sorteo el 2 de diciembre de 2026; se juega del 9 de diciembre de 2026 al 28 de febrero de 2027.
- **Programación:** se publica principalmente en la web, la semana previa al inicio; para Ronda Campeonato y Repechajes, desde el miércoles anterior de cada semana.
- El reglamento completo (PDF) se genera desde `content/reglamento/reglamento-liga.html` con `scripts/build-reglamento-pdf.sh`.

---

## Desempate en tabla de posiciones

Orden estricto de desempate:

```
1. Puntos
2. Diferencia de canchas ganadas (canchas_ganadas - canchas_perdidas)
3. Diferencia de sets (sets_ganados - sets_perdidos)
4. Diferencia de games (games_ganados - games_perdidos)
5. Enfrentamiento directo (ver detalle abajo)
```

### Detalle del desempate por enfrentamiento directo

Si dos o más equipos quedan igualados después de los criterios 1–4, se arma una **mini-tabla solo con los equipos empatados**, considerando únicamente los resultados de los partidos entre ellos.

Dentro de esa mini-tabla se aplica el mismo orden de criterios:

```
5a. Diferencia de canchas en enfrentamientos directos
5b. Diferencia de sets en enfrentamientos directos
5c. Diferencia de games en enfrentamientos directos
```

Si al aplicar 5a–5c sigue el empate, se define por **sorteo** (respuesta a OQ-03b, 2026-09-27).

**Para 2 equipos empatados**: se comparan solo las 2 series jugadas entre ellos (ida y vuelta).

**Para 3 o más equipos empatados**: se arma la mini-tabla con todos los partidos entre ese subconjunto de equipos, y se aplican los criterios 5a–5c.

---

## Jugadores

- Cada equipo tiene una **lista de buena fe** con entre 12 y 15 jugadores.
- Cada fecha los jugadores pueden formar **parejas distintas** (no hay parejas fijas).
- Un jugador puede estar en **más de un equipo** siempre que sean categorías diferentes.
- Un jugador **no puede estar** en dos equipos de la misma categoría.

### Datos visibles públicamente:
```
nombre del jugador
nombre del capitán
```

### Datos NO visibles públicamente:
```
teléfono
cualquier dato de contacto personal
```

---

## Reprogramaciones

Cuando se reprograma una serie (ej: por lluvia):

```
status = "rescheduled"
rescheduled_reason = "Reprogramado por lluvia"
scheduled_date = nueva fecha
scheduled_time = nuevo horario
original_scheduled_date = fecha original
original_scheduled_time = horario original
```

La vista pública muestra la **fecha actualizada** con una etiqueta:
```
Reprogramado por lluvia
```

---

## Playoffs (Sprint 12)

### Formato del cuadro con 6 equipos

El cuadro base es de 8 lugares. Con 6 equipos reales:

- **1.º** → bye directo a semifinal
- **2.º** → bye directo a semifinal
- **CF1**: 3.º vs 6.º → el ganador juega semifinal contra el **2.º**
- **CF2**: 4.º vs 5.º → el ganador juega semifinal contra el **1.º**

```
1.º — BYE ── Semifinal 1 ──┐
              ↑            │
CF2: 4.º vs 5.º            ├── Final
                           │
CF1: 3.º vs 6.º            │
              ↓            │
2.º — BYE ── Semifinal 2 ──┘
```

Este es el cruce de la fase final automática y del formato "cuartos con 6 equipos" (decidido por el club). Con más de 6 equipos, el automático arma el mismo cuadro con los 6 primeros.

### Formato del cuadro con 5 equipos (Mixto B)

Con 5 equipos reales:

- **1.º**, **2.º** y **3.º** → bye directo a semifinal
- **CF**: 4.º vs 5.º → el ganador juega semifinal contra el **1.º**
- La otra semifinal es **2.º vs 3.º**

```
1.º — BYE ───────┐
                 Semifinal 1
CF: 4.º vs 5.º ──┘

2.º — BYE ────┐
              Semifinal 2
3.º — BYE ────┘
```

Este es el cruce de la fase final automática y del formato "cuartos con 5 equipos" (decidido por el club).

### Formatos elegibles de la fase final

Cada categoría puede elegir el formato en el panel (`/panel-liga?seccion=playoffs`). Sin elegir, vale el automático (cuartos con 5 o 6 equipos, según cuántos haya). Los formatos son:

| Formato | Entran al cuadro | Cruces |
|---------|------------------|--------|
| Final directa | 2 | 1.º vs 2.º |
| Semifinales | 4 | 1.º vs 4.º y 2.º vs 3.º |
| Cuartos con 5 equipos | 5 | Como el cuadro de 5 equipos de arriba |
| Cuartos con 6 equipos | 6 | Como el cuadro de 6 equipos de arriba |
| Cuartos con 7 equipos | 7 | El 1.º pasa directo a semifinales. Cuartos 2.º-7.º, 3.º-6.º y 4.º-5.º. Semifinal 1: 1.º vs ganador de 4.º-5.º; semifinal 2: ganador de 2.º-7.º vs ganador de 3.º-6.º. Decidido por el club, 2026-12-03 |
| Cuartos con 8 equipos | 8 | Cuartos 1.º-8.º, 4.º-5.º, 3.º-6.º y 2.º-7.º; los ganadores de 1-8 y 4-5 juegan una semifinal, y los de 3-6 y 2-7 la otra |

### Partidos por puesto

> **Vista pública (decisión del club, 2026-12-04):** los partidos por puesto no se van a jugar en las categorías con semifinales, así que las vistas públicas no los anuncian. Solo se muestra un partido por puesto que ya tenga una serie jugada (historial). El panel admin los sigue mostrando.

- Con semifinales o cuartos, los perdedores de semifinal juegan por el 3.º y 4.º puesto.
- Con **final directa**, el 3.º y el 4.º de la tabla juegan por el tercer puesto.
- Los equipos que quedan **fuera del cuadro** juegan por puesto **de a dos**, en el orden de la tabla (5.º-6.º, 7.º-8.º, etc.; con cuartos de 7, desde el 8.º: 8.º-9.º, etc.).
- Si quedan equipos **impares** fuera del cuadro, el club elige: el último queda **sin partido**, o los últimos tres juegan un **triangular** (todos contra todos). En el triangular no se calculan posiciones finales: no hay regla de desempate.

### Reglas de playoffs

- Los partidos de cuartos, semifinal y final siguen la misma lógica que la fase regular: **3 canchas, gana 2 de 3**.
- **Los perdedores de semifinal juegan por el 3.º y 4.º puesto**, con el mismo formato (3 canchas, gana 2 de 3). Confirmado por el club, 2026-09-28.
- Los resultados de playoffs **no modifican** la tabla de posiciones de fase regular.
- Los playoffs usan las mismas tablas `rounds` (phase ≠ "regular"), `series` y `court_matches`.
- El bracket provisorio se calcula desde los standings actuales de la fase regular.
- La visualización pública es siempre "provisoria" hasta que la fase regular esté completa.
- **Los equipos no se muestran hasta terminar la fase regular.** Decisión del club, 2026-12-03. En las vistas públicas, un lugar del cuadro muestra el nombre del equipo solo si la fase regular de la categoría está completa (hay series regulares y todas están jugadas, con WO o canceladas; una serie cancelada cuenta como terminada, OQ-V3-03). Que el cruce ya tenga una serie cargada no alcanza (hotfix 2026-12-03: antes sí mostraba los equipos). Si no, se muestra solo la posición (`4.º vs 5.º`, `1.º`, `Ganador 4.º vs 5.º`, `Ganador semifinal 1`). El panel admin sigue mostrando los equipos proyectados, porque los necesita para cargar series.
- El organizador puede cargar el **día y la hora de un cruce antes de saber los rivales** (cuartos, semifinales, final y 3.er puesto; no los partidos por puesto). Cuando el cruce tiene serie cargada, manda la fecha de la serie.

### Vista pública

- Se muestra en cada página de categoría, debajo de la tabla de posiciones.
- Título: **"Fase Final"**. Subtítulo: con la fase regular en juego, *"Los equipos se confirman al terminar la fase regular"*; con la fase regular completa, *"Con las posiciones actuales provisorias"*. En ediciones finalizadas no cambia: cuadro final con los equipos.
- Con la fase regular en juego solo se ven posiciones, sin nombres de equipo, medallas ni links de equipo, salvo en los cruces que ya tienen serie.
- Los lugares sin definir se nombran distinto según la vista: la página de categoría dice "Ganador semifinal 1" / "Perdedor semifinal 1"; el tablero de la edición, por espacio, "Ganador SF 1" / "Perdedor SF 1" (y "Ganador CF n" para los cuartos).
- La página de categoría muestra el partido por el 3.º y 4.º puesto cuando el cuadro tiene semifinales, cuando hay 3.º y 4.º directo de la tabla (final directa) o cuando el partido ya está cargado, con su horario de cruce si lo hay.
- Si hay fecha cargada por admin (en la serie o, si todavía no hay serie, en el horario del cruce) → se muestra.
- Si no hay fecha → se muestra *"Fecha a confirmar"*.

### Administración

- Desde el panel admin → tab **"Playoffs"**.
- Por cada categoría con ≥ 6 equipos se puede:
  - Ver el bracket provisorio.
  - Crear partidos de cuartos (crea round + series en la DB), solo cuando corresponde (ver abajo).
  - Cargar o editar fecha y hora.
  - Cargar resultado con detalle de 3 canchas (igual que fase regular).
- La semifinal se crea cuando se conozcan los ganadores de cuartos (si un lado viene de un cuarto, ese cuarto tiene que tener ganador); la final, cuando estén jugadas las dos semifinales.
- El partido por el 3.º y 4.º puesto se crea cuando se conozcan los perdedores de semifinal.
- **Un partido de fase final nuevo solo se puede crear si se cumplen las tres.** Decisión del club, 2026-12-03 (antes el panel solo avisaba): (1) la fase regular de la categoría terminó (hay series regulares y todas están jugadas, con WO o canceladas); (2) la tabla de posiciones está completa (las filas de la tabla son exactamente los equipos activos, ni de más ni de menos; si no, el cuadro sale en orden alfabético y no sirve para crear: se arregla recalculando la tabla desde Resultados); (3) los dos equipos del cruce ya se conocen y son exactamente los que da el cuadro (cuartos: el par del cuadro; semifinal: los dos lados resueltos; final y 3.er puesto: ganadores y perdedores de las dos semifinales jugadas, o 1.º vs 2.º y 3.º vs 4.º en final directa; partido por puesto: un par de los grupos). Si no se cumplen, el panel no muestra la opción de crear (solo el motivo y el horario del cruce) y el servidor rechaza la creación. Los equipos del par no se eligen a mano: salen del cuadro.
- **Dar por terminada la fase regular.** Decisión del club, 2026-12-03. Un botón por categoría en Playoffs cancela de una todas las series regulares que quedaron sin resultado (no hay forma de cancelar una por una desde el panel). Solo aparece si la categoría tiene fixture regular, la fase regular no terminó y hay al menos un resultado cargado (sin ningún resultado el torneo no empezó). Una serie cancelada cuenta como terminada (OQ-V3-03) y no suma puntos; si después se carga su resultado desde Resultados, vuelve a contar. Pide confirmación e informa cuántas series se cancelan; avisa que, si ya hay partidos de fase final creados, cargar tarde un resultado cancelado puede cambiar la tabla y los cruces.
- Reprogramar (cambiar día y hora) o cargar el resultado de una serie que ya existe nunca se bloquea, aunque no cumpla la regla. El horario del cruce tampoco se bloquea: es la alternativa mientras no se puede crear el partido.
- Cada tarjeta de cuartos, semifinal, final y 3.er puesto sin serie tiene un control "Día y hora del cruce (rivales a confirmar)" para publicar el horario antes de conocer los equipos (migración 022, se corre a mano). Al crear la serie del cruce se precargan la fecha y la hora.

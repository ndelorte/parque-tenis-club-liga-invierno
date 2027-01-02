# Reglas — Perfil de jugador (historial, récord, cara a cara, palmarés y visibilidad)

> Documento canónico del perfil de jugador (Circuito 2027). Fuente: decisiones D1–D13 (2026-12-23), D47 y
> D50 (2026-12-29) de `investigacion-circuito-2027.md`, y las respuestas de Nico del 2026-12-30 y 2026-12-31.
>
> **Estado**: el perfil (corrida 14.1), el cara a cara con su buscador (14.2) y los perfiles en el sitemap (14.3) están hechos y
> **apagados**: todo lo que está en `/jugadores` da 404 y ningún nombre lleva ahí. Se prenden juntos cuando Nico haya revisado los
> datos (13.1). Cómo: `operacion.md`, "Perfil de jugador". Las imágenes para compartir (14.3) están hechas, pero nada las muestra
> hasta que existan las cuentas (15.x).
>
> Cada regla cita su decisión. Lo que no está decidido vive en `open-questions.md`, no acá.
> Las reglas deportivas de cada competencia siguen en sus propios documentos (`reglas-*.md`).

---

## Quién tiene perfil

- **Todos los jugadores**, también quienes solo jugaron la Liga o Interparque (Nico, 2026-12-30).
- Una ficha unida con otra lleva al perfil de la vigente.

## Qué entra al historial

- Entran **Liga, Circuito e Interparque** (D1).
- También entran los torneos especiales **Mid Master y Final Master** (D2).
- Cada partido del historial se identifica y se puede filtrar por **modalidad** (single o dobles) y por **competencia** (D1).
- Liga es siempre dobles, Interparque siempre single y el Circuito tiene las dos modalidades (D1).
- El historial arranca en **2024**: la historia 2024–2025 del Circuito se importa de Challonge antes de lanzar (D7).
- Los puntos de ranking de 2024–2025 no se recalculan por ese import, salvo decisión aparte (D7).

## Repechaje y WO

- El **repechaje cuenta igual** que cualquier partido en el récord y en el cara a cara (D5).
- En el historial se aclara el torneo y que el partido fue de repechaje (D5).
- Los **WO no figuran** en el historial ni cuentan en el récord (D6). En Interparque, los marcados en el panel (migración 039).
- Un partido con **retiro cuenta** como jugado y se muestra "Ret." (Nico, 2026-12-30).
- Los WO importados de Challonge (guardados como partido jugado "6-0 6-0" sin marca) hay que identificarlos y marcarlos antes de publicar (D6).

## Fechas y orden

- En el Circuito, **cada partido lleva día, hora y sede**, que carga el admin en el panel (D47). Reemplaza a D11, que
  mostraba solo el mes y el año del torneo y ordenaba por ronda.
- Los partidos viejos sin día cargado muestran el **mes y el año** del torneo (H10, 2026-12-30).
- Liga e Interparque muestran el día del partido.

## Cara a cara

- El cara a cara es **por persona**: cuenta cada vez que dos jugadores estuvieron en lados opuestos, con cualquier compañero (D3).
- En dobles, cada cruce muestra quién fue el compañero de cada uno (D3).
- Los partidos que jugaron como compañeros no son cara a cara (D3).
- Página `/jugadores/[slug]/vs/[slug]`, vista desde el primero: total, single, dobles, último cruce y todos los cruces, del más
  nuevo al más viejo. Si nunca se enfrentaron, "Primer cruce" (J3). Cada rival del perfil lleva ahí (J1).
- Es **público siempre**: que alguien oculte su récord o sus títulos no lo cambia (D9). Ahí no se muestra el récord general de
  ninguno de los dos.
- Sin simulador de probabilidad por ahora (Nico, 2026-12-30).

## Récord

- Contra cada rival hay un **récord de single** y otro **de dobles**, con un **total** arriba (D4).

## Palmarés y mejores resultados

- El bloque de mejores resultados muestra **títulos y finales**, con año, torneo y categoría (D10).
- Si el jugador no tiene ni títulos ni finales, se muestra su **mejor ronda alcanzada** (D10). Si tampoco la tiene, la sección no va.
- Ganar el **repechaje no es un título**: va aparte, como "Ganador del repechaje" (Nico, 2026-12-30).
- En un todos contra todos de 5, sin final, el segundo figura como **subcampeón** (Nico, 2026-12-30).
- Los campeones de la Liga cargados como texto no dan título a nadie, por ahora (Nico, 2026-12-30).
- Una **final ganada por WO cuenta como título** en el palmarés, aunque el partido no figure en el historial (D35, D6).

## Visibilidad

El perfil tiene una parte pública y una parte privada (D8). En la parte pública, el jugador puede elegir mostrar sus logros y un palmarés (D8). El reparto es (D9):

| Dato | Visibilidad |
|------|-------------|
| Nombre, categorías en las que juega | Público siempre (D9) |
| Historial de partidos y cara a cara | Público siempre (D9) |
| Posición en el ranking del año | Público siempre (D9) |
| Logros y palmarés (títulos, finales, medallas de Liga) | Público si el jugador lo elige (D9) |
| Foto | Público si el jugador la sube (D9) |
| Récord general y rachas | Público si el jugador lo elige (D9) |
| Saldo y movimientos de Parque Coin | Privado (D9) |
| Mail, teléfono, DNI, fecha de nacimiento | Privado, nunca se muestra (D9) |
| Pagos | Privado (D9) |

- Hasta que existan las cuentas de jugador, lo opcional arranca visible y el club puede ocultarlo a pedido (D9): hoy, con la
  tabla `player_profile_visibility` (migración 040). Lo oculto no llega ni al HTML.
- No juegan menores, así que no hace falta un tratamiento especial (D12).

## Compartir a Instagram

- Se puede compartir el resultado de un partido, un título o una final, el resumen del perfil y el cara a cara (D50).
- **Solo puede hacerlo el jugador, con su cuenta** (D50). Hasta que existan no hay botón, ni página, ni dirección que devuelva
  una imagen (J6), con los perfiles apagados o prendidos.
- El nombre del rival aparece (D50). Nunca teléfono, mail, DNI, nacimiento ni Parque Coin (X1).
- Son historias de 1080 × 1920, sin nada importante en los 250 px de arriba ni en los 300 de abajo. Por ahora, tres (Nico,
  2026-12-30); "Resultado de un partido" queda para más adelante:
  - **Resumen**: la temporada en curso, con la categoría y el puesto en el Ranking, ganados y perdidos, títulos y hasta tres
    torneos con la instancia alcanzada, el título destacado. El dato que no hay no va. Si no hay ninguno, no hay imagen.
  - **Cara a cara**: el marcador y hasta tres cruces, los más nuevos, con mes y año, torneo y resultado visto desde el primero.
    Sin cruces no hay imagen.
  - **Título**: torneo y año, "Campeón" o "Campeona", categoría y la final con el rival (en dobles, los dos). Si la ganó por
    W.O. o no hubo final, sin rival ni marcador.
- Valen los mismos criterios que en el perfil: los W.O. no cuentan en el récord y ganar el repechaje no es un título.
- Qué dicen: `lib/players/profiles/shareStories.ts`. El dibujo: `components/circuito/exportPlayerStory.ts`.

## En los buscadores

- Con los perfiles prendidos, el sitemap lleva todos los perfiles vigentes, sin las fichas unidas con otra (J4).
- Un cara a cara con cruces se puede indexar, con su dirección principal. Un "Primer cruce" y el buscador, no. Ninguno de los
  tres va en el sitemap.

## Datos antes de publicar

- Los huecos de datos se **completan antes de lanzar** (D13).
- Primero una auditoría mide qué falta; después se reimporta o se carga a mano (D13).
- **Los perfiles no se prenden hasta que Nico haya revisado esos datos** (J7, J8, 2026-12-31).
- "+50 Halle" (dos torneos mezclados) se separa con ayuda del dueño (D13).

## Documentos relacionados

- Arquitectura: `adr/ADR-007-lectura-transversal-de-partidos.md`, `adr/ADR-008-identidad-unica-de-jugador.md`, `adr/ADR-009-cuentas-de-jugador.md`.
- Monedas: `reglas-parque-coin.md`.

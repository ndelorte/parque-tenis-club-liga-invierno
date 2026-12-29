# Reglas — Perfil de jugador (historial, récord, cara a cara, palmarés y visibilidad)

> Documento canónico del perfil de jugador (Circuito 2027). Fuente: decisiones D1–D13 (2026-12-23), D47 y
> D50 (2026-12-29) de `investigacion-circuito-2027.md`. **Todavía no está implementado**: el plan está en
> `plan-circuito-2027.md`.
>
> Cada regla cita su decisión. Lo que no está decidido vive en `open-questions.md`, no acá.
> Las reglas deportivas de cada competencia siguen en sus propios documentos (`reglas-*.md`).

---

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
- Los **WO no figuran** en el historial ni cuentan en el récord (D6).
- Los WO importados de Challonge (guardados como partido jugado "6-0 6-0" sin marca) hay que identificarlos y marcarlos antes de publicar (D6).

## Fechas y orden

- En el Circuito, **cada partido lleva día, hora y sede**, que carga el admin en el panel (D47). Reemplaza a D11, que
  mostraba solo el mes y el año del torneo y ordenaba por ronda. Mientras D47 no esté implementada, el código sigue
  aplicando D11. Qué se muestra en los partidos viejos, que no tienen día cargado, está abierto (OQ-67).
- Liga e Interparque muestran el día del partido.

## Cara a cara

- El cara a cara es **por persona**: cuenta cada vez que dos jugadores estuvieron en lados opuestos, con cualquier compañero (D3).
- En dobles, cada cruce muestra quién fue el compañero de cada uno (D3).

## Récord

- Contra cada rival hay un **récord de single** y otro **de dobles**, con un **total** arriba (D4).

## Palmarés y mejores resultados

- El bloque de mejores resultados muestra **títulos y finales**, con año, torneo y categoría (D10).
- Si el jugador no tiene ni títulos ni finales, se muestra su **mejor ronda alcanzada** (D10).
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

- Hasta que existan las cuentas de jugador, lo opcional arranca visible y el club puede ocultarlo a pedido (D9).
- No juegan menores, así que no hace falta un tratamiento especial (D12).

## Compartir a Instagram

- Se puede compartir el resultado de un partido, un título o una final, el resumen del perfil y el cara a cara (D50).
- **Solo puede hacerlo el jugador, con su cuenta** (D50).
- El nombre del rival aparece (D50).

## Datos antes de publicar

- Los huecos de datos se **completan antes de lanzar** (D13).
- Primero una auditoría mide qué falta; después se reimporta o se carga a mano (D13).
- "+50 Halle" (dos torneos mezclados) se separa con ayuda del dueño (D13).

## Documentos relacionados

- Arquitectura: `adr/ADR-007-lectura-transversal-de-partidos.md`, `adr/ADR-008-identidad-unica-de-jugador.md`, `adr/ADR-009-cuentas-de-jugador.md`.
- Monedas: `reglas-parque-coin.md`.

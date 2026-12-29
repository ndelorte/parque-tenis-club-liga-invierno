# Context Index — Parque Tenis Club Web

Mapa rápido de "si la tarea toca X, leé Y". No reemplaza los documentos — evita
tener que abrirlos todos para saber cuál corresponde antes de tocar código.

---

## Reglas deportivas (canónico — nunca inferir)

| Si la tarea toca... | Leer |
|---|---|
| Liga de Invierno: puntos, WO, desempate, formato de serie | `reglas-liga-invierno.md` |
| Mid Master: zonas, semifinales, desempate, formato de partido | `reglas-mid-master.md` |
| Circuito del Parque: torneos mensuales (formato según inscriptos, seeding, repechaje, puntaje/ranking) | `reglas-circuito-del-parque.md` |
| Interparque: puntaje de partido, super tie-break, tabla de posiciones | `reglas-interparque.md` |
| Una regla deportiva que no aparece en ninguno de los cuatro | No inventarla — agregarla a `open-questions.md` |

## Producto / alcance

| Si la tarea toca... | Leer |
|---|---|
| Qué construir, features, prioridad | `PRD_PARQUE_TENIS_LIGA_INVIERNO.md` |
| Objetivos, usuarios, alcance del MVP | `vision.md` |
| Qué falta, próximos sprints | `backlog.md` |
| Rediseño del Circuito 2027 "Noche de finales": identidad, pantallas y comportamiento (canónico) | `circuito-2027-diseno.md` |
| Circuito 2027: categorías, calendario, Ranking y Carrera, inscripción, ascensos, sede y americanos | `reglas-circuito-del-parque.md`, "Temporada 2027" |
| Refactor visual del sitio (sistema visual, fases, relevamiento de pantallas) | `plan-refactor-visual.md` |
| Un gap o una duda sobre una regla existente | `open-questions.md` |
| Perfil de jugador: historial, récord, cara a cara, palmarés y visibilidad (canónico) | `reglas-perfil-jugador.md` |
| Parque Coin: qué acredita, racha, podios, W.O., canje y vencimiento (canónico) | `reglas-parque-coin.md` |
| Etapas y PRs de Circuito 2027 | `plan-circuito-2027.md` |
| Hallazgos y decisiones D1–D56 de Circuito 2027 | `investigacion-circuito-2027.md` |
| Inscripción online a la Liga (formulario público, validación en el panel, DNI privado) y medallas de podio | `plan-liga-verano-inscripcion.md` |

## Arquitectura y decisiones

| Si la tarea toca... | Leer |
|---|---|
| Esquema de tablas Supabase (Liga de Invierno + Mid Master + Interparque + Circuito del Parque) | `modelo-datos.md` |
| Por qué se tomó una decisión estructural (rename de rutas, aislamiento de un módulo, etc.) | `adr/README.md` y el ADR correspondiente |
| Ver las pantallas en local sin base ni credenciales | `README.md` (raíz), "Datos de ejemplo locales" |
| Principios generales de desarrollo (no reglas deportivas) | `reglas.md` |
| Estado de los datos de jugadores (duplicados, sin vincular, partidos calculables) | `npm run audit:jugadores` (`scripts/audit-player-data.ts`): solo lectura con la clave pública; informe en `auditoria/`, no versionado |

## Historial de sprints

Los archivos `sprintN.md` (`sprint3.md` … `sprint14.md`, `SPRINT7.md`) son el
pedido original de cada sprint tal como lo dio el usuario. Sirven para
entender **por qué** algo se implementó de una forma, no como fuente de
verdad del estado actual. Si un sprint viejo contradice `reglas-liga-invierno.md`,
`reglas-mid-master.md` o el código actual, gana el código/reglas actuales.

---

## Jerarquía de autoridad

```
reglas-liga-invierno.md / reglas-mid-master.md  → reglas deportivas (canónico)
PRD                                              → alcance y features
modelo-datos.md                                  → esquema pretendido
adr/                                              → decisiones estructurales aceptadas
código actual                                     → comportamiento implementado
tests                                             → comportamiento verificado
sprintN.md                                        → contexto histórico, no autoritativo
```

Si un doc viejo contradice el código actual: confiar en el código, señalarlo
al usuario, y no "arreglar" el código para que la documentación vieja tenga
razón.

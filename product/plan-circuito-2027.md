# Plan — Circuito 2027: perfil de jugador, cara a cara, cuentas y Parque Coin

> **Estado:** propuesta para revisar (2026-12-23). **Nada de esto está implementado.** Se ejecuta solo con aprobación explícita, etapa por etapa.
> **Base:** `investigacion-circuito-2027.md` (hallazgos y decisiones D1–D34) y los bocetos `refactor-visual/maquetas/2027/A2-T1-archivo.html`.
> **Regla del repo:** primero PRD y documentos, después código. No se infieren reglas: lo no decidido va a `open-questions.md`.

---

## 1. Qué se construye

| Bloque | Resultado |
|---|---|
| Datos | Una ficha por persona con dirección propia; Mid Master e Interparque vinculados; historia 2024–2025 importada; WO marcados; torneos 2026 completos |
| Historial | Una única lectura de "partidos de un jugador" que cruza Circuito, Mid/Final Master, Liga e Interparque |
| Visual | Área Circuito con la dirección A2 y tipografía Archivo + Chivo Mono |
| Perfil | Página pública de jugador: récord single / dobles, palmarés, rivales, historial con filtros por modalidad y competencia |
| Cara a cara | Comparación entre dos jugadores, por persona, con el compañero de cada cruce en dobles |
| Cuentas | Login con Google o enlace por mail; el jugador elige su ficha y el club aprueba |
| Parque Coin | Acreditación automática por jugar y por podio; saldo y movimientos; catálogo; pedido de canje con aprobación; vencimiento a 12 meses sin actividad |

Fuera de alcance: pagos, cuotas, alquiler y buffet como fuente de monedas (D18); cualquier cambio en `organizador-turnos`; recalcular puntos de ranking de 2024–2025.

---

## 2. Etapas y PRs

Cada PR sale de `main`, es chico, pasa lint + typecheck + test + build, y se puede llevar a producción solo. Las migraciones se entregan como archivo numerado para correr a mano (práctica actual), con el código tolerando que todavía no estén aplicadas.

### Etapa 0 — Documentos y medición (sin código de producto)
| PR | Contenido |
|---|---|
| 0.1 | PRD: se revierte "sin página de jugador" (MM-05) y se suman perfil, cuentas y Parque Coin. ADR nuevos: lectura transversal de partidos; vínculo de Interparque y Mid Master con `players` (reemplaza en parte ADR-006 y ADR-002); cuentas de jugador; libro de monedas. Documento canónico `reglas-parque-coin.md` con D14–D32. Actualización de `modelo-datos.md`, `context-index.md` y `CLAUDE.md` |
| 0.2 | `scripts/audit-player-data.ts`: informe de solo lectura sobre producción (participantes sin jugador, posibles duplicados, torneos sin partidos, partidos sin ganador, "6-0 6-0" candidatos a WO). No escribe nada. **Su resultado puede cambiar el tamaño de la Etapa 1** |

### Etapa 1 — Datos
| PR | Contenido |
|---|---|
| 1.1 | Migración: `players.slug` único; tabla de redirección para fichas unidas; `interparque_players.player_id`; `create table` versionado de las cuatro `mid_master_*`. `mergePlayers` pasa a mover también el DNI y el vínculo de inscripción de Liga, y deja la redirección |
| 1.2 | Scripts de vinculación con modo simulación por defecto y `--apply` (patrón ya usado en el repo): participantes de Mid Master → `players`; jugadores de Interparque → `players`; marcado de WO importados. Los casos dudosos salen a una lista para que el dueño resuelva |
| 1.3 | Completar los torneos 2026 sin partidos y separar "+50 Halle" (D13). Requiere al dueño para los casos que Challonge no resuelve |
| 1.4 | Import de Challonge 2024–2025 (D7): ediciones y partidos, sin tocar `circuito_ranking_points` ni el ranking anual |

### Etapa 2 — Lectura unificada (lógica pura, sin pantallas)
| PR | Contenido |
|---|---|
| 2.1 | `lib/players/history/`: tipo único de partido (competencia, modalidad, torneo, categoría, ronda, fecha o mes, lados con uno o dos jugadores, marcador, ganador, repechaje). Un adaptador por origen: circuito mensual, especiales, Liga, Interparque. Los WO se excluyen acá (D6) |
| 2.2 | Cálculos puros con tests: récord single / dobles / total (D4), cara a cara por persona (D3), rivales frecuentes, palmarés de títulos y finales con mejor ronda de respaldo (D10), repechaje contado y etiquetado (D5) |

### Etapa 3 — Sistema visual del Circuito
| PR | Contenido |
|---|---|
| 3.1 | Tokens tipográficos Archivo + Chivo Mono dentro de la identidad del Circuito; piezas base: tablero de sets, chip Ganó / Perdió, ficha de título, franja de Grand Slam, cancha en perspectiva |
| 3.2 | Landing nueva del Circuito (portada, próximo torneo, calendario en lista, campeones, líderes, accesos, bloque Parque Coin cuando exista) |
| 3.3 | Ranking, edición y categoría con el sistema nuevo; nombres de jugadores enlazados al perfil; correcciones de texto ("US Open", "ganó el repechaje", formato de nombres) |

### Etapa 4 — Perfil y cara a cara
| PR | Contenido |
|---|---|
| 4.1 | `/jugadores/[slug]`: perfil público según el reparto D9, con filtros por modalidad y competencia en la URL |
| 4.2 | `/jugadores/[slug]/vs/[slug]`: cara a cara, buscador de rival, estado "primer cruce" |
| 4.3 | Imagen para compartir por jugador y por cruce; perfiles en el sitemap |

### Etapa 5 — Cuentas de jugador
| PR | Contenido |
|---|---|
| 5.1 | Login con Google y enlace por mail; tabla de vínculo cuenta ↔ jugador; guardia propia para acciones de jugador; `proxy.ts` con el área `/mi-cuenta`; `signOut` con alcance local. **Requiere verificar antes en producción las políticas de escritura (migraciones 010 y 017)** |
| 5.2 | Pedido de vinculación (el jugador elige su ficha) y aprobación en el panel (D31); preferencias de visibilidad de logros, foto y récord (D9) |

### Etapa 6 — Parque Coin
| PR | Contenido |
|---|---|
| 6.1 | Migración: reglas con fecha de vigencia, libro de movimientos solo-agregar, catálogo, pedidos de canje. Escritura solo por funciones del servidor; cada jugador lee lo suyo. Lógica pura de acreditación con tests: por jugar (single 12, doble 8, Interparque 4 una vez por edición; excluye a quien perdió todo por WO), por podio (Circuito 50 / 25, Liga 25 / 10 por jugador). Una clave única por jugador + motivo + referencia impide acreditar dos veces |
| 6.2 | Acreditación automática al terminar una categoría o edición; panel: saldos, movimientos, ajuste manual con motivo, reporte de emitidas / canjeadas / vencidas |
| 6.3 | `/mi-cuenta/parque-coin`: saldo, movimientos, catálogo y "Pedir canje"; panel para aprobar o rechazar; vencimiento a 12 meses sin actividad; página de bases y condiciones |

### Etapa M — Mejoras fuera de las features (independientes, se pueden intercalar)
| PR | Contenido |
|---|---|
| M.1 | Sacar la escritura del render público de categoría (`refreshRepechajeStructure`) |
| M.2 | No cachear errores de lectura como "sin datos" |
| M.3 | Límite de envíos en la inscripción pública de Liga |
| M.4 | Limpieza: PNG de la raíz, `fondo3.png`, `revalidatePath` muerto, backlog y documentos desactualizados |
| M.5 | Staging y registro de migraciones (requiere que el dueño cree un segundo proyecto de Supabase) |

### Orden y dependencias
```
0.1 ─► 0.2 ─► 1.1 ─► 1.2 ─► 1.3 ─► 1.4 ─► 2.1 ─► 2.2 ─► 4.1 ─► 4.2 ─► 4.3
                │                                      ▲
                └──────────► 3.1 ─► 3.2 ─► 3.3 ────────┘
4.1 ─► 5.1 ─► 5.2 ─► 6.1 ─► 6.2 ─► 6.3          M.1–M.4 en cualquier momento
```
La Etapa 3 no depende de los datos y avanza en paralelo con las Etapas 1 y 2. Las monedas se empiezan a acreditar en 6.2, antes de que el jugador pueda canjear (6.3).

---

## 3. Orquestación multiagente determinista

Cada PR se ejecuta con el mismo guion fijo, escrito como script de workflow: los pasos, su orden y las condiciones de corte están en el script, no a criterio de un agente. Los modelos siguen la tabla de `CLAUDE.md`.

| # | Paso | Quién | Corte |
|---|---|---|---|
| 1 | **Especificación**: alcance del PR, archivos previstos, decisiones D aplicables, criterios de aceptación verificables | Sesión principal | El dueño aprueba la especificación antes de seguir |
| 2 | **Relevamiento**: ubicar archivos, patrones y tests a imitar | Sonnet (solo lectura) | — |
| 3 | **Implementación** en rama propia, con tests | Sonnet | — |
| 4 | **Compuertas**: `npm run lint`, `typecheck`, `test`, `build` | Comandos, sin modelo | Si falla, vuelve al paso 3 con el error; máximo 3 vueltas, después se detiene y se informa |
| 5 | **Revisión de código** por un agente que no vio la implementación: recibe el diff y la especificación, no el razonamiento | Sonnet | Hallazgos confirmados vuelven al paso 3 |
| 6 | **Verificación contra criterios**: cada criterio de aceptación se comprueba y se marca cumplido / no cumplido con evidencia | Sonnet | Un "no cumplido" detiene el PR |
| 7 | **Revisión visual** (PRs de Etapas 3 y 4): capturas en celular y escritorio comparadas contra el boceto aprobado | Sonnet | Diferencias vuelven al paso 3 |
| 8 | **Auditoría de seguridad** (PRs 1.1, 5.x y 6.x: identidad, login, RLS, monedas) | Opus | Bloqueante |
| 9 | **Git y PR**: commit, push y apertura del PR con resumen, migraciones a correr a mano y pasos de prueba | Sonnet (mecánica); el texto lo define la sesión principal | — |
| 10 | **Cierre**: el dueño revisa y hace el merge. Ningún agente hace merge ni corre migraciones en producción |  |  |

Reglas del guion:
- **Un PR por corrida.** El script recibe el identificador del PR (por ejemplo `2.1`) y su especificación; no decide qué PR sigue.
- **Paralelismo solo donde no hay dependencia**: la Etapa 3 junto a las Etapas 1 y 2, y los PRs M entre sí. Nunca dos PRs que toquen las mismas migraciones.
- **Escrituras sobre datos reales** (scripts de la Etapa 1) corren siempre en simulación dentro del guion; el `--apply` lo ejecuta el dueño o se ejecuta con su aprobación explícita, después de leer el informe.
- **Reintentos acotados**: ningún ciclo supera las 3 vueltas; al cortar, el guion entrega el estado y el motivo.
- **Trazabilidad**: cada corrida deja en el PR la especificación, el resultado de las compuertas y la lista de criterios con su evidencia.

---

## 4. Lo que necesito del dueño

| Cuándo | Qué |
|---|---|
| Antes de 0.2 | Habilitar el host de Supabase en la red de la sesión (lectura con la clave pública) |
| Etapa 1 | Resolver los nombres dudosos de vinculación y el caso "+50 Halle"; acceso a los torneos 2024–2025 de Challonge |
| Antes de 5.1 | Correr las consultas de verificación de la migración 017 en producción; crear las credenciales de Google para el login; configurar el envío de mails en Supabase |
| Antes de 6.3 | Texto de bases y condiciones (propongo borrador) y consulta al contador sobre cómo se refleja un canje |
| Cada PR | Correr a mano las migraciones que traiga y hacer el merge |

## 5. Puntos abiertos

1. **Alcance de la tipografía Archivo**: solo el Circuito y las pantallas nuevas (perfil, cuenta), o todo el sitio. El plan asume lo primero; llevarla a home, Liga e Interparque sería una etapa aparte.
2. **Monedas por lo ya jugado**: si se acreditan por los torneos de 2026 (y 2024–2025) o Parque Coin arranca en cero con la temporada 2027.
3. **Precios vigentes** de inscripción y cancha, para confirmar el catálogo (los usados son los valores por defecto de `organizador-turnos`).
4. **Indumentaria**: qué prendas entran y a cuántas monedas.
5. **Perfil de jugadores que solo jugaron Liga o Interparque**: si también tienen página pública (el plan asume que sí, D1).

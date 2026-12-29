# Plan — Circuito 2027: perfil de jugador, cara a cara, cuentas y Parque Coin

> **Estado:** propuesta para revisar (2026-12-23). **Nada de esto está implementado.** Se ejecuta solo con aprobación explícita, etapa por etapa.
> **Base:** `investigacion-circuito-2027.md` (hallazgos y decisiones D1–D56) y `circuito-2027-diseno.md`.
> **Actualizado el 2026-12-29:** "Noche de finales" reemplaza la Etapa 3 (D38, D40); se suman las funcionalidades de la sección 1.1; cambian los valores y el canje de Parque Coin (D51–D56). Los PRs apuntan a la rama `2027`, no a `main` (D41).
> **Regla del repo:** primero PRD y documentos, después código. No se infieren reglas: lo no decidido va a `open-questions.md`.

---

## 1. Qué se construye

| Bloque | Resultado |
|---|---|
| Datos | Una ficha por persona con dirección propia; Mid Master e Interparque vinculados; historia 2024–2025 importada; WO marcados; torneos 2026 completos |
| Historial | Una única lectura de "partidos de un jugador" que cruza Circuito, Mid/Final Master, Liga e Interparque |
| Visual | Área Circuito con la identidad "Noche de finales" (`circuito-2027-diseno.md`) |
| Perfil | Página pública de jugador: récord single / dobles, palmarés, rivales, historial con filtros por modalidad y competencia |
| Cara a cara | Comparación entre dos jugadores, por persona, con el compañero de cada cruce en dobles |
| Cuentas | Login con Google o enlace por mail; el jugador elige su ficha y el club aprueba |
| Parque Coin | Acreditación por jugar y por podio; saldo y movimientos; canje por su valor en pesos, descontado a mano en el panel; cada moneda vence a los 12 meses (`reglas-parque-coin.md`) |

Fuera de alcance: pagos, cuotas, alquiler y buffet como fuente de monedas (D18); recalcular puntos de ranking de 2024–2025; cualquier cambio en `organizador-turnos` (el segundo paso del canje, D56, es un proyecto aparte).

### 1.1 Orden desde el 2026-12-29 (D40)

En fila, no en paralelo: primero el rediseño y después las funcionalidades. Objetivo: todo antes de febrero de 2027.

1. Rediseño del Circuito (reemplaza la Etapa 3).
2. Inscripción online y aviso de ascenso (D45, D46).
3. Día, hora y sede por partido (D47) y cronograma diario (D48).
4. Americanos (D49).
5. Perfil, cara a cara y compartir (Etapa 4, D50).
6. Cuentas de jugador (Etapa 5).
7. Parque Coin (Etapa 6, con las reglas nuevas).

Las reglas de los puntos 2 a 4 están en `reglas-circuito-del-parque.md`, "Temporada 2027".

---

## 2. Etapas y PRs

Cada PR sale de `2027` y apunta a `2027` (D41), es chico, pasa lint + typecheck + test + build, y se puede llevar a producción solo. Las migraciones se entregan como archivo numerado para correr a mano (práctica actual), con el código tolerando que todavía no estén aplicadas.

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

### Etapa 3 — Sistema visual del Circuito (reemplazada)

**Reemplazada por el rediseño "Noche de finales" (D38, D40).** La tabla queda como historia; lo vigente está en `circuito-2027-diseno.md`.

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

Valores, W.O., vencimiento y canje actualizados con D51–D56; no hay catálogo ni pedido de canje.

| PR | Contenido |
|---|---|
| 6.1 | Migración: reglas con fecha de vigencia, libro de movimientos solo-agregar. Escritura solo por funciones del servidor; cada jugador lee lo suyo. Lógica pura de acreditación con tests: por jugar, racha, podio y W.O. según `reglas-parque-coin.md`. Una clave única por jugador + motivo + referencia impide acreditar dos veces |
| 6.2 | Acreditación automática al terminar una categoría o edición; panel: saldos, movimientos, descuento manual por canje (D56), ajuste manual con motivo, reporte de emitidas / canjeadas / vencidas |
| 6.3 | `/mi-cuenta/parque-coin`: saldo y movimientos; vencimiento de cada moneda a los 12 meses de ganada; página de bases y condiciones |

### Etapa M — Mejoras fuera de las features (independientes, se pueden intercalar)
| PR | Contenido |
|---|---|
| M.1 | Sacar la escritura del render público de categoría (`refreshRepechajeStructure`) |
| M.2 | No cachear errores de lectura como "sin datos" |
| M.3 | Límite de envíos en la inscripción pública de Liga |
| M.4 | Limpieza: PNG de la raíz, `fondo3.png`, `revalidatePath` muerto, backlog y documentos desactualizados |
| M.5 | Staging y registro de migraciones (requiere que el dueño cree un segundo proyecto de Supabase) |

### Orden y dependencias

El orden es el de la sección 1.1, en fila y sin paralelismo (D40):

```
Rediseño ─► inscripción y aviso de ascenso ─► día, hora y sede + cronograma ─► americanos
         ─► perfil, cara a cara y compartir (4.1 ─► 4.2 ─► 4.3)
         ─► cuentas (5.1 ─► 5.2) ─► Parque Coin (6.1 ─► 6.2 ─► 6.3)
```

La Etapa 4 necesita antes los datos y la lectura unificada (Etapas 1 y 2: 1.1 ─► 1.2 ─► 1.3 ─► 1.4 ─► 2.1 ─► 2.2). Los PRs M.1–M.4 no dependen de los demás.

Las monedas se acreditan desde enero de 2027, aunque el saldo no se vea hasta que existan las cuentas (D52). El jugador no pide el canje en la web: el admin lo descuenta a mano en el panel (D56).

---

## 3. Orquestación multiagente determinista

Cada PR se ejecuta con el mismo guion fijo, escrito como script de workflow: los pasos, su orden y las condiciones de corte están en el script, no a criterio de un agente. Los modelos son los decididos para el Circuito 2027 (2026-12-29): Opus implementa, audita y hace la revisión visual; Sonnet hace el relevamiento, la preauditoría, las compuertas y git. En estas corridas reemplazan a la tabla de `CLAUDE.md`.

| # | Paso | Quién | Corte |
|---|---|---|---|
| 1 | **Especificación**: alcance del PR, archivos previstos, decisiones D aplicables, criterios de aceptación verificables | Sesión principal | El dueño aprueba la especificación antes de seguir |
| 2 | **Relevamiento**: ubicar archivos, patrones y tests a imitar | Sonnet (solo lectura) | — |
| 3 | **Implementación** en rama propia, con tests | Opus | — |
| 4 | **Compuertas**: `npm run lint`, `typecheck`, `test`, `build` | Comandos, los corre Sonnet | Si falla, vuelve al paso 3 con el error; máximo 3 vueltas, después se detiene y se informa |
| 5 | **Preauditoría** (pase mecánico sobre el diff) y **auditoría** por un agente que no vio la implementación: recibe el diff y la especificación, no el razonamiento | Preauditoría: Sonnet. Auditoría: Opus | Hallazgos confirmados vuelven al paso 3 |
| 6 | **Verificación contra criterios**: cada criterio de aceptación se comprueba y se marca cumplido / no cumplido con evidencia | Opus | Un "no cumplido" detiene el PR |
| 7 | **Revisión visual** (PRs del rediseño y de la Etapa 4): capturas en celular y escritorio comparadas contra el boceto aprobado | Opus | Diferencias vuelven al paso 3 |
| 8 | **Auditoría de seguridad** (PRs 1.1, 5.x y 6.x: identidad, login, RLS, monedas) | Opus | Bloqueante |
| 9 | **Git y PR**: commit, push y apertura del PR con resumen, migraciones a correr a mano y pasos de prueba | Sonnet (mecánica); el texto lo define la sesión principal | — |
| 10 | **Cierre**: si pasan compuertas, auditoría y criterios, el PR se mergea a `2027` sin esperar al dueño. El paso de `2027` a `main` lo revisa y confirma el dueño (D41). Ningún agente mergea a `main` ni corre migraciones en producción | Sesión principal (`2027`); el dueño (`main`) | Si la corrida se detiene o queda un criterio sin cumplir, no se mergea y se informa |

Reglas del guion:
- **Un PR por corrida.** El script recibe el identificador del PR (por ejemplo `2.1`) y su especificación; no decide qué PR sigue.
- **En fila, sin paralelismo entre PRs**: cada corrida arranca con la anterior ya mergeada a `2027`, en el orden de la sección 1.1.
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
| Cada PR | Correr a mano las migraciones que traiga. El merge a `2027` no lo espera (sección 3, paso 10) |
| Paso de `2027` a `main` | Revisarlo y confirmarlo (D41) |

## 5. Puntos abiertos

Los pendientes viven en `open-questions.md`. De la lista original:

1. ~~Alcance de la tipografía Archivo~~: sin objeto, la reemplaza "Noche de finales" (D38).
2. ~~Monedas por lo ya jugado~~: arranca en cero con el Australia Open 2027 (D52).
3. ~~Precios vigentes para el catálogo~~: sin objeto, no hay catálogo (D51).
4. ~~Indumentaria del catálogo~~: sin objeto, no hay catálogo (D51).
5. **Perfil de jugadores que solo jugaron Liga o Interparque**: si también tienen página pública (el plan asume que sí, D1).

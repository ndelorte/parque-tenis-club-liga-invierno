# Investigación — Circuito 2027, perfil de jugador y moneda del club

Fecha: 2026-12-23. Estado: **investigación, nada decidido ni implementado.**
Alcance: (1) rediseño visual del área Circuito del Parque para 2027, (2) perfil de jugador con historial y cara a cara, (3) moneda del club ("Parque Coin", nombre provisorio) transversal a todo PTC.

Cómo leer las marcas:
- **[V]** verificado en el código de este repo o en el sitio en producción.
- **[I]** inferido o propuesta.
- **[B]** referencia externa tomada del resumen del buscador: **ninguna fuente externa se pudo abrir y leer** (la red de la sesión no permite esos dominios). Tratarlas como pistas a confirmar, no como hechos.

No se consultó la base de producción: todo lo que dependa de los datos reales (cuántos participantes sin vincular, duplicados, torneos faltantes) está sin medir.

---

## 1. Resumen

1. **El perfil y el cara a cara son viables, pero el obstáculo son los datos, no las pantallas.** Hay una tabla `players` compartida por Liga, Circuito mensual y Final Master, pero no garantiza "una persona = una ficha", hay participantes sin vincular, torneos de 2026 sin partidos importados y los partidos del mensual no tienen fecha. Publicar récords sobre eso sin una auditoría previa mostraría números equivocados con nombre y apellido.
2. **Los pagos del club no están en la web: están en `organizador-turnos`** (`turnos.parquetenisclub.com.ar`, otro repo y otra base). Ahí ya se registra quién pagó qué (alquileres, cuotas, inscripciones, Liga, Interparque, buffet). La moneda tiene que nacer de esos pagos, no de un registro nuevo en la web. Ver 5.1 (corregida).
3. **La regla inicial de la moneda (1 cada $10.000, 1% por moneda) no tiene un retorno fijo.** El retorno depende del tamaño del pago donde se canjea: 1% en un pago de $10.000, 16% en uno de $160.000. Hay que elegir otro esquema o ponerle topes.
4. **No existe ningún usuario que no sea admin.** Sumar cuentas de jugador toca el proxy, las guardias de las actions y el cierre de sesión, y obliga a confirmar que las políticas de escritura de la base estén aplicadas en producción.
5. **El Circuito ya tuvo un rediseño (septiembre 2026).** El de 2027 parte de un sistema de diseño ordenado; el margen está en la landing (sin hero ni campeones a la vista), en que ningún nombre de jugador lleva a ningún lado, y en compartir a WhatsApp/Instagram.
6. Hay **cinco mejoras ajenas a estas features** que conviene hacer antes (sección 7).

---

## 2. Estado del proyecto

- **[V]** Repo activo: `ndelorte/parque-tenis-club-liga-invierno` (último merge: PR #79, 2026-12-22). Sirve `www.parquetenisclub.com.ar`. Los repos `ptc-web` (junio 2026) y `parque-tenis-club` (enero 2026) son versiones anteriores.
- **[V]** Next.js 16 (App Router), React 19, TypeScript estricto, Tailwind v4 + shadcn, Supabase (Postgres + Auth), Vitest, Cypress, deploy en Vercel.
- **[V]** Secciones: home, Liga Invierno/Verano, Circuito del Parque (mensual, ranking, Mid Master, Final Master), Interparque, y tres paneles admin.
- **[V]** 114 archivos de test (~1050 casos) sobre reglas, motor de cuadros, playoffs, guardias admin y RLS. CI corre lint, typecheck, test y build. No se ejecutaron en esta investigación.
- **[V]** Las migraciones (001–023) se corren a mano en el SQL Editor; no hay registro de cuáles están aplicadas ni entorno de staging.

---

## 3. Circuito del Parque hoy

### 3.1 Rutas
| Ruta | Qué muestra |
|---|---|
| `/circuito-del-parque` | "Temporada 2026", grilla de 12 meses, links a Ranking / Final Master / Mid Master |
| `/torneos/[edition]` | Hero color polvo con el nombre del torneo; categorías single/dobles con campeón |
| `/torneos/[edition]/[categoria]` | Campeón, cuadro (árbol en escritorio, pestañas por ronda en celular), repechaje |
| `/ranking` | Pills por categoría y tabla anual torneo por torneo, corte en el puesto 8 |
| `/final-master`, `/especiales/[edition]` | Clasificados y torneos especiales (tema oscuro, dorado, Playfair) |

Panel: `/panel-circuito/mensual/**` (ediciones, inscriptos, cuadro, resultados), `/final-master/**`, Mid Master.

### 3.2 Visual actual **[V]** (capturas del sitio, celular y escritorio)
- Tipografía: Barlow (texto) + Barlow Condensed en mayúsculas (títulos).
- Paleta: fondo `#f4f6f2`, texto `#13241a`, polvo `#af5122`, polvo suave `#f6e3d7`, subnav negro `#141414`, header/footer verde `#1c3a2a`, punto "en juego" `#d4e04a`. Modo oscuro completo.
- Tres capas de tokens en `app/globals.css` (primitivos, semánticos, identidad por sección): un rediseño puede hacerse cambiando tokens y componentes del Circuito sin tocar Liga ni Interparque.
- Diseño previo reutilizable: `product/plan-refactor-visual.md` y `product/refactor-visual/maquetas/fase-2/`.

Observaciones para el rediseño **[V]**:
- La landing no tiene hero ni imagen: es un título y la grilla. No muestra campeones, próximos partidos ni quién lidera el ranking.
- Los nombres de jugadores (ranking, cuadros, campeones) son texto plano: no llevan a ninguna parte.
- El ranking mezcla formatos de nombre en la misma tabla: "Delorte Nicolas" junto a "Leo Cabral" y "Ramiro Piñero".
- Textos con errores en producción: "Us Open" (debería ser "US Open") y "Bautista Berutti es ganó el repechaje."
- Una sola imagen para compartir en todo el sitio: un link a un cuadro o a un campeón se ve igual que el home en WhatsApp.

### 3.3 Datos **[V]**
- `circuito_editions` → `circuito_categories` (se crean por edición; lo estable entre meses es el `slug`) → `circuito_participants` (`player_id`, `player_2_id` para dobles, ambos opcionales, más `display_name` copiado) → `circuito_matches` (resultado como texto "6-4 3-6 7-6", `winner_id`, `is_walkover`, cuadro principal o repechaje).
- `circuito_ranking_points`: puntos por jugador, categoría y edición. El anual se suma al leer.
- Mid Master: participantes guardados como texto, sin vínculo a `players`. Final Master: sí exige jugador.
- Liga: `court_matches` con cuatro jugadores por cancha (siempre dobles).
- Interparque: jugadores propios (`interparque_players`), una fila por persona y edición, sin vínculo a `players`.
- Las cuatro tablas `mid_master_*` no tienen migración de creación: existen solo en producción.

---

## 4. Perfil de jugador y cara a cara: viabilidad

### 4.1 Qué se puede calcular hoy
Con partidos que tengan ganador y ambos participantes vinculados a `players`: circuito mensual, Final Master y Liga. Eso alcanza para récord, cara a cara, torneos jugados y mejor ronda por categoría.

### 4.2 Obstáculos, por prioridad
1. **Identidad.** No hay unicidad: hubo fichas duplicadas ("Nombre Apellido" / "Apellido Nombre", apodos), una unión equivocada de dos personas distintas que hubo que deshacer (`scripts/fix-tomaszewski-grasso.ts`) y queda al menos una unión pendiente. Los jugadores del Circuito no tienen DNI (solo los inscriptos de Liga).
2. **Huecos del import de Challonge.** Según `backlog.md` (auditoría del 23-09): 13 torneos de 2026 sin partidos, dos sin matchear y "+50 Halle" con dos torneos mezclados. La primera corrida dejó 74 nombres sin vincular (después se corrió la vinculación; estado actual sin medir).
3. **Sin fecha por partido** en el mensual: ninguna pantalla la carga. El historial solo se puede ordenar por mes de la edición y ronda.
4. **WO importados sin marca**: se guardaron como partido jugado "6-0 6-0".
5. **Enero–junio 2026**: el ranking viene de una planilla de puntos y los partidos de Challonge; pueden no coincidir (pregunta abierta OQ-41).
6. **Mid Master e Interparque** fuera del vínculo: requieren backfill o quedan afuera del perfil.
7. **Historia 2024–2025** en Challonge, sin importar.
8. **Tres esquemas de partidos distintos**: falta una capa de lectura unificada ("partidos de un jugador"), paginada.
9. **Sin URL estable por jugador**: no hay slug, y al unir fichas el id viejo queda muerto. `mergePlayers` además no mueve el DNI ni el vínculo de inscripción de Liga.
10. **Decisión de producto previa**: `open-questions.md` (MM-05) dice "no hace falta página de jugador individual" y el PRD deja "estadísticas individuales avanzadas" fuera del MVP. Hay que revertirlo en el PRD antes de tocar código (regla del repo).

### 4.3 Paso previo recomendado
Una **auditoría de datos de solo lectura** sobre producción: porcentaje de participantes sin jugador, grupos de posibles duplicados, torneos sin partidos, partidos sin ganador. Las tablas del Circuito son de lectura pública, así que alcanza con la clave pública del sitio; no hace falta ninguna credencial privada. Requiere habilitar el host de Supabase en la red de la sesión.

### 4.4 Referencias externas **[B]**
| Referencia | Idea a tomar |
|---|---|
| ATP Head2Head | Cabecera con el récord y debajo cada cruce: año, torneo, ronda, marcador |
| Tennis Abstract | Filtros laterales; matriz de cruces entre los primeros del ranking |
| Tennis Explorer / ITF | Cara a cara de dobles pareja contra pareja; estado vacío "primer cruce" |
| UTR | Single y dobles separados; gráfico de evolución; "reclamar perfil" al registrarse |
| Ultimate Tennis | "Rivales en común" cuando dos jugadores nunca se cruzaron |
| Set and Match (AR), Peloteo (AR) | Lo más parecido en Argentina: ficha con partidos y rivales, ranking de 12 meses. Revisarlos como benchmark |
| PlayHQ | Reclamo de perfil con código enviado al contacto que el organizador ya tiene |
| Slice, Tennis Alley, TennisTag | Tarjeta compartible por partido, insignias, rachas, rivales frecuentes |

Ideas de engagement **[I]**: rival más frecuente, "bestia negra", racha actual, mejor ronda por categoría, evolución del ranking mes a mes, tarjeta vertical para historias de Instagram.

Privacidad: la Ley 25.326 exige consentimiento como regla general **[B]**. Propuesta **[I]**: consentimiento en la inscripción, nunca publicar teléfono/DNI/fecha de nacimiento, menores con autorización de un adulto, opción de ocultar el perfil.

### 4.5 Cuentas de jugador (login)
**[V]** Hoy admin = `app_metadata.role === "admin"`; no hay registro, perfil ni recuperación de contraseña. `proxy.ts` solo protege `/panel-*`.

Cambios necesarios **[I]**:
- Tabla de vínculo cuenta ↔ jugador con aprobación del club (no confiar en lo que declara el usuario).
- Guardia propia para actions de jugador; el test `admin-guard.test.ts` hoy solo acepta guardias admin.
- `proxy.ts`: ramificar antes de la línea que cae en el primer panel ante cualquier ruta no reconocida.
- `signOut()` se llama sin alcance (`login-card.tsx:46`, `app/actions/auth.ts:8`): por defecto de la librería cerraría todas las sesiones del usuario.
- No leer la sesión en el header del lado del servidor: rompería el cacheo de todo el sitio.
- Con registro abierto, cualquiera pasa a ser usuario autenticado: confirmar en producción que las migraciones 010 y 017 (cierre de escrituras) están aplicadas.

---

## 5. Moneda del club: viabilidad y diseño

### 5.1 Punto de partida **[V]** (corregida el 2026-12-23 tras revisar `organizador-turnos`)

**En la web (este repo)** no hay nada de pagos: los precios existen solo como texto y `players` no tiene mail ni teléfono.

**En `organizador-turnos`** (repo `ndelorte/organizador-turnos`, v1.4.0, Next 15 + Prisma + Postgres en Neon, uso interno del staff) ya existe el registro de pagos del club:
- `Client` (nombre, teléfono, socio, profe): la persona que paga.
- `Payment` (monto en pesos enteros, medio, quién lo cargó, fecha): ligado a un alquiler, a un participante de clase grupal o Interparque, a una inscripción de torneo, o a una cuota mensual (serie + cliente + período). **Nunca se borra: se anula** (`voided`) y queda en `AuditLog`.
- `TournamentEntry` / `TournamentTeam`: inscripciones del torneo mensual por jugador y categoría, Master, y Liga por equipos (la deuda de inscripción y de cada partido es **del capitán**).
- `BuffetSale`: ventas de buffet; el cliente solo se anota cuando la venta queda a cuenta (`clientId` opcional).
- Ya lee la web del club por la API pública de Supabase (`WEB_SUPABASE_URL`, `WEB_SUPABASE_ANON_KEY`) para importar inscriptos del Final Master y equipos de Liga, y guarda el id de la web en `externalId`. El cruce jugador web ↔ cliente se hace **por nombre**, con aviso de homónimos.
- Su lista de pendientes ya tiene, como versión futura: "Una cuenta por persona para registrar los movimientos de cada uno."

Consecuencias:
- No hay que construir un registro de pagos: hay que **acreditar monedas a partir de `Payment`** y revertirlas cuando un pago se anula.
- **Hay dos identidades de persona**: `Client` (turnos) y `players` (web). Hoy se cruzan por nombre en cada import. La moneda y el perfil necesitan un vínculo estable entre las dos.
- Liga: el pago es del capitán, así que por defecto las monedas irían al capitán (decisión pendiente).
- Buffet: sin cliente anotado no hay a quién acreditar; coincide con dejarlo fuera de la primera etapa (D17).

**Dónde vive el libro de monedas [I]** (decisión de implementación, a contar antes de hacer):
| Opción | Cómo | A favor | En contra |
|---|---|---|---|
| **A. En `organizador-turnos`** | Tabla de movimientos junto a `Payment`; se acredita en la misma transacción del cobro y se revierte al anular. La web lee el saldo por una API | Un solo lugar con la plata y las monedas; el staff no cambia su rutina; ya tiene anulación y auditoría | La web depende de una API del otro proyecto para mostrar el saldo |
| B. En la web (Supabase) | `organizador-turnos` avisa cada pago a la web | El saldo queda junto al perfil | Dos bases que pueden desincronizarse; hay que manejar reintentos y anulaciones entre sistemas |
| C. Unificar los dos proyectos | Una sola base y un solo repo | Elimina la doble identidad | Proyecto grande y riesgoso; no hace falta para lanzar |

Recomendación: **A**. El canje de premios también se registra ahí (es donde el staff cobra).

### 5.2 El problema de la regla inicial **[I]**
"1 moneda cada $10.000 y 1% de descuento por moneda": quien gastó G gana G/10.000 monedas; usadas en un pago P descuentan P × G/1.000.000. El retorno es P/1.000.000:

| Pago donde se canjea | Retorno sobre lo gastado |
|---|---|
| $10.000 | 1% |
| $50.000 | 5% |
| $160.000 | 16% |
| $300.000 | 30% |

Conviene juntar y canjear en el pago más caro, y con 100 monedas cualquier pago sale gratis.

### 5.3 Esquemas posibles
| Esquema | Cómo funciona | A favor | En contra |
|---|---|---|---|
| **A. Valor fijo** | 1 moneda = $X (ej. $300 → 3% de retorno) | Costo conocido de antemano; fácil de explicar | El valor en pesos se licúa con la inflación y hay que actualizarlo |
| **B. Porcentaje con topes** | 1% por moneda, máximo N monedas y máximo $ por pago | Mantiene la idea original | Sigue premiando canjear en el pago grande; dos topes que explicar |
| **C. Catálogo** | Canje por cosas: 1 hora de cancha = N monedas, inscripción = M | No se licúa; permite empujar horarios vacíos | Hay que mantener el catálogo |

Parámetros a definir en cualquier esquema:
- **Retorno objetivo.** Los rangos publicados por proveedores van de 1–3% a 3–10% **[B]**, sin un estándar. Sugerencia **[I]**: 2–5% según el margen de cada servicio.
- **Inflación.** Interanual de noviembre 2026: 31,9% **[B]**. Las reglas deben ser configurables con fecha de vigencia, y cada movimiento guarda la regla aplicada.
- **Vencimiento.** Habitual 12–36 meses **[B]**. Sugerencia **[I]**: 12 meses sin actividad (no requiere lotes).
- **Monedas sobre plata efectivamente pagada**: un pago con canje genera monedas solo por la parte en pesos.
- **Resto**: un pago de $19.000 da 1 moneda; o se acumula el excedente o se usa una unidad más chica.
- **Otras formas de ganar** (opcional): jugar un torneo, traer un amigo, asistencia; doble moneda en horarios flojos **[B]** (Charlotte Padel, SmashClub).
- **Saldo prepago ≠ monedas** **[B]** (Playtomic Club Wallet): no mezclar plata del jugador con premios.

### 5.4 Legal y fiscal (no es asesoramiento)
- Ley 24.240, art. 37: cláusulas que restrinjan derechos del consumidor se tienen por no convenidas **[B]**. Hubo una demanda colectiva contra un banco por la caducidad de puntos **[B]** (demanda, sin sentencia conocida).
- Propuesta **[I]**: bases y condiciones publicadas (sin valor en efectivo, intransferibles, vencimiento, topes, exclusiones, cómo se reversa, cambios con aviso previo y sin quitar lo ya ganado).
- Fiscal: sin verificar. Consultar con el contador cómo se refleja el canje en el comprobante.

### 5.5 Técnica **[I]**, con respaldo **[B]**
- Tabla de **pagos** (quién, qué concepto, cuánto, quién lo cargó) y **libro de movimientos de monedas solo-agregar**: los errores se corrigen con un asiento inverso, nunca editando.
- Clave única por operación para no acreditar dos veces el mismo pago.
- Saldo derivado de los movimientos; canje dentro de una función de base con bloqueo.
- Escritura solo por funciones del servidor; cada jugador ve solo lo suyo (RLS).
- Reporte para el club: emitidas, canjeadas, vencidas y su valor en pesos.
- Operación: el club carga el pago en el panel → se acreditan las monedas → al cobrar el siguiente pago, el panel muestra el saldo y aplica el descuento.

---

## 6. Dependencias y orden

```
Auditoría de datos ──► Limpieza de identidad ──► Perfil público + cara a cara ──► Cuentas de jugador ──► Moneda
        │                                                ▲                              ▲
        └── Rediseño visual del Circuito (en paralelo) ──┘        Registro de pagos ────┘
```

- El perfil público **no necesita login**: se puede lanzar antes.
- La moneda necesita registro de pagos y una identidad a nivel club (hoy Interparque y escuela están aparte). Su saldo puede existir en el panel antes de que haya cuentas de jugador; el login solo agrega que el jugador lo vea.
- El rediseño visual es independiente de los datos y puede avanzar con bocetos desde ya.

---

## 7. Mejoras fuera de estas features

**Alta (antes de cuentas o moneda)**
| # | Mejora | Evidencia |
|---|---|---|
| 1 | Verificar en producción las políticas de escritura y versionar el esquema real (`mid_master_*` sin migración) | `supabase/migrations/017`, l.283–326 |
| 2 | Entorno de staging y migraciones con registro; confirmar backups | migraciones a mano, números 005/006/007 repetidos |
| 3 | Depurar identidad de jugadores y huecos del import | `backlog.md`, OQ-41 |
| 4 | No cachear un error de lectura como "sin datos" (un corte de Supabase puede dejar una página vacía cacheada una hora) | `lib/data/tournaments.ts` y similares |
| 5 | Límite de envíos o captcha en la inscripción pública de Liga | `app/actions/liga-registration-public.ts` |

**Media**
| # | Mejora | Evidencia |
|---|---|---|
| 6 | La página pública de categoría escribe en la base al renderizarse (`refreshRepechajeStructure`, con service role) | `app/circuito-del-parque/torneos/[edition]/[categoria]/page.tsx:165-169` **[V]** |
| 7 | `signOut` con alcance local y redirección según panel | `login-card.tsx:46`, `app/actions/auth.ts` |
| 8 | Monitoreo de errores y analítica de uso (para medir el rediseño) | solo `console.error` |
| 9 | `teams.notes` está marcada "uso interno" pero la tabla es de lectura pública | migraciones 001 y 002 |
| 10 | Prueba e2e mínima de páginas públicas en CI | Cypress con un solo spec, fuera de CI |
| 11 | Imagen para compartir por torneo, categoría y campeón | imagen única en `components/seo/site-og-image.tsx` |

**Baja**
| # | Mejora |
|---|---|
| 12 | Borrar `UsersNicoAppDataLocalTemptorneos-preview.png` (2,3 MB en la raíz); achicar `public/images/fondo3.png` (7,2 MB, es el hero del home) |
| 13 | Archivar scripts de un solo uso y JSON con nombres de jugadores |
| 14 | `revalidatePath("/panel-parque")` apunta a una ruta que ya no existe (`app/actions/admin.ts:1704,1721,1741`) |
| 15 | Actualizar `backlog.md` (sprints hechos figuran pendientes), `open-questions.md`, `modelo-datos.md` (sección Circuito) y `CLAUDE.md` |
| 16 | Tipar `mid_master_*` y quitar las tablas viejas `mm_*` |
| 17 | CSP en modo bloqueante; sumar categorías y equipos al sitemap |
| 18 | Textos: "Us Open" → "US Open"; "es ganó el repechaje"; formato de nombres mezclado en el ranking |

---

## 8. Decisiones del dueño (a resolver de a una)

### Decididas
- **D1 (2026-12-23) — Competencias del perfil:** entran **Liga, Circuito e Interparque**. Cada partido del historial se identifica y se puede filtrar por **modalidad (single / dobles)** y por **competencia**.
  - Consecuencia: Interparque hoy tiene jugadores propios sin vínculo con `players` (ADR-006). Hace falta vincular cada `interparque_players` con su ficha de `players` y un ADR nuevo que reemplace esa separación.
  - Consecuencia: la capa de lectura unificada de partidos lleva dos campos obligatorios: competencia y modalidad. Liga es siempre dobles; Interparque siempre single; Circuito tiene ambas.

- **D2 (2026-12-23) — Torneos especiales:** **Mid Master y Final Master entran** al historial. Consecuencia: vincular una vez los participantes de Mid Master (hoy solo nombre) con `players`.
- **D3 (2026-12-23) — Cara a cara en dobles: por persona.** Cuenta cada vez que dos jugadores estuvieron en lados opuestos, con cualquier compañero; cada cruce muestra quién fue el compañero de cada uno.
- **D4 (2026-12-23) — Récord separado:** un récord de single y otro de dobles contra cada rival, con un total arriba.

- **D5 (2026-12-23) — Repechaje: cuenta igual** en el récord y el cara a cara. En el historial se aclara el torneo y que fue repechaje.
- **D6 (2026-12-23) — WO: no figuran en el historial** (ni en el récord). Consecuencia: los WO importados de Challonge están guardados como partido jugado "6-0 6-0" sin marca; hay que identificarlos y marcarlos antes de publicar, o aparecerían como partidos reales.
- **D7 (2026-12-23) — Historia desde 2024:** se importa la historia 2024–2025 de Challonge antes de lanzar. Consecuencia: más nombres para vincular a mano; `CIRCUITO_FIRST_YEAR = 2026` y el ranking anual no deben verse afectados por el import (los puntos de esos años no se recalculan salvo decisión aparte).
- **D8 (2026-12-23) — Privacidad mixta:** parte del perfil es pública y parte privada (detalle a definir). En la parte pública el jugador puede **elegir mostrar sus logros y un palmarés**.

- **D9 (2026-12-23) — Reparto público / opcional / privado:**

  | Dato | Visibilidad |
  |---|---|
  | Nombre, categorías en las que juega | Público siempre |
  | Historial de partidos y cara a cara | Público siempre |
  | Posición en el ranking del año | Público siempre |
  | Logros y palmarés (títulos, finales, medallas de Liga) | Público si el jugador lo elige |
  | Foto | Público si el jugador la sube |
  | Récord general y rachas | Público si el jugador lo elige |
  | Saldo y movimientos de la moneda | Privado |
  | Mail, teléfono, DNI, fecha de nacimiento | Privado, nunca se muestra |
  | Pagos | Privado |

  Hasta que existan las cuentas de jugador, lo opcional arranca visible y el club puede ocultarlo a pedido.

- **D10 (2026-12-23) — Mejores resultados: títulos y finales**, con año, torneo y categoría. Si el jugador no tiene ninguno, se muestra su mejor ronda alcanzada.
- **D11 (2026-12-23) — Fechas del Circuito: solo mes y año del torneo.** No se agrega carga de fecha por partido; dentro de un torneo se ordena por ronda. Liga e Interparque muestran el día porque ya lo tienen. **Reemplazada por D47** (2026-12-29).
- **D12 (2026-12-23) — Menores:** no juegan menores; no hace falta tratamiento especial.
- **D13 (2026-12-23) — Huecos de datos: completar antes de lanzar.** Primero la auditoría mide qué falta hoy; después se reimporta o se carga a mano, y "+50 Halle" se separa con ayuda del dueño.

- **D14 (2026-12-23) — Moneda: canje por catálogo de premios** (no descuento libre sobre cualquier pago). Las monedas se cambian por cosas concretas: hora de cancha, inscripción, clase, etc. El catálogo y sus valores quedan por definir. **Reemplazada por D51** (2026-12-29).
- **D15 (2026-12-23) — Retorno objetivo: 3%** de lo pagado. Con catálogo, eso fija la relación entre monedas ganadas y precio en monedas de cada premio. **Reemplazada por D51** (2026-12-29).
- **D16 (2026-12-23) — Vencimiento: 12 meses sin actividad.** **Reemplazada por D56** (2026-12-29).
- **D17 (2026-12-23) — Qué genera monedas:** cuotas de entrenamiento y escuela; torneos, Liga e Interparque; alquiler de cancha. Además se entregan **como premio en cada competencia**. **Clases particulares no acumulan.**
  - **Buffet: probablemente no en la primera etapa.** Las ventas se registran en otro proyecto (`organizador-turnos`, en `turnos.parquetenisclub.com.ar`) y los empleados no anotan el cliente en cada venta. Queda abierto cómo unificar los dos proyectos para que las monedas se acrediten solas.

- **D18 (2026-12-23) — Alcance de la primera etapa (reemplaza la lista de D17):** por ahora **los pagos de `organizador-turnos` no generan monedas** (el personal no anota el cliente en cada compra y sería un cambio de rutina grande). **Solo cuentan los pagos de inscripciones**, más los premios de competencia. Cuotas, alquiler y buffet quedan para más adelante.
- **D19 (2026-12-23) — Premios de competencia: campeón y finalista** de cada categoría reciben monedas.
- **D20 (2026-12-23) — Catálogo de lanzamiento:** indumentaria del club, hora de cancha, inscripción a torneo mensual. **Reemplazada por D51** (2026-12-29).
- **D21 (2026-12-23) — El libro de monedas vive en la web** (Supabase), no en `organizador-turnos`.
  - Punto abierto que sale de D18 + D21: la web no registra pagos; hoy el cobro de inscripciones también se carga en `organizador-turnos`. Falta definir **cómo se entera la web de que una inscripción se pagó**.

- **D22 (2026-12-23) — Acreditación por jugar el torneo:** las monedas se acreditan cuando el jugador figura inscripto y jugó; **si perdió todo por WO, no jugó y no recibe monedas.** No se verifica el pago (resuelve el punto abierto de D21: la web no necesita leer pagos). **Reemplazada en parte por D55** (2026-12-29): cambia la regla del W.O.; sigue sin verificarse el pago.
- **D23 (2026-12-23) — Qué competencias acreditan por participar:** torneos mensuales del Circuito, Mid Master, Final Master e Interparque. En **Interparque** cuenta haber jugado al menos un partido de la edición y se acredita **una única vez por edición**. La **Liga no acredita** por inscripción. **Reemplazada por D53** (2026-12-29).

- **D24 (2026-12-23) — Se mantiene el 3%** de retorno: quedan aprobados los valores por participar (single 12, doble 8, Interparque 4) y la referencia de $100 por moneda para el catálogo, sujetos a confirmar los precios vigentes. **Reemplazada por D51 y D53** (2026-12-29).

- **D25 (2026-12-23) — Podio del Circuito:** campeón **50** monedas, finalista **25**, por categoría. **Reemplazada por D53** (2026-12-29).
- **D26 (2026-12-23) — Podio de la Liga: sí, a cada jugador del equipo** campeón y finalista (cantidad por jugador a definir). La Liga sigue sin acreditar por inscripción (D23). **Reemplazada por D53** (2026-12-29): la Liga no acredita.
- **D27 (2026-12-23) — Canje desde la cuenta del jugador, con aprobación del club.** Consecuencia: no se puede canjear hasta que existan las cuentas de jugador; las monedas se pueden ir acreditando antes. **Reemplazada por D56** (2026-12-29).
- **D28 (2026-12-23) — Hora de cancha: cualquier horario**; con luz cuesta más monedas (100 sin luz, 140 con luz, a confirmar con precios vigentes). **Reemplazada por D51** (2026-12-29).

- **D29 (2026-12-23) — Podio de Liga por jugador:** campeón **25**, finalista **10**. **Reemplazada por D53** (2026-12-29): la Liga no acredita.
- **D30 (2026-12-23) — Login: Google + enlace por mail**, sin contraseña.
- **D31 (2026-12-23) — Vinculación cuenta ↔ ficha:** el jugador elige su ficha y el club aprueba en el panel.
- **D32 (2026-12-23) — Nombre: Parque Coin.**

- **D33 (2026-12-23) — Dirección visual: A2 "Cancha iluminada"** (`product/refactor-visual/maquetas/2027/A2-cancha-iluminada.html`): página clara y editorial, cancha en perspectiva en la portada, calendario en lista con Grand Slam como franjas de polvo, cara a cara en dos mitades de cancha, chips Ganó / Perdió, títulos del palmarés como fichas amarillas. **Reemplazada por D38** (2026-12-29).
- **D34 (2026-12-23) — Tipografía: T1 "Archivo"** (`A2-T1-archivo.html`): Archivo variable (Omnibus-Type) condensada y pesada para títulos de sección, semiexpandida en caja mixta para nombres de personas y torneos, normal para lectura; Chivo Mono para marcadores, puntos y saldos. **Reemplazada por D38** (2026-12-29).
- **D35 (2026-12-23) — Final ganada por WO: el título cuenta.** El partido no figura en el historial ni en el récord (D6), pero el campeón suma el título al palmarés y cobra las monedas de campeón (D25). Si el finalista que no se presentó cobra las monedas de finalista queda abierto (OQ-53). **Actualización (2026-12-29):** los valores son los de D53 y OQ-53 quedó resuelta por D55: el finalista cobra.
- **D36 (2026-12-23) — Revisión de los partidos "6-0 6-0" sin marca de WO.** El dueño revisó los 176 candidatos de la auditoría del 2026-12-23: 166 fueron WO y 10 se jugaron. Contrastado con los cuadros de Challonge (2026-12-23): los cinco WO de categorías de cuatro jugadores (Australia Open Damas Segunda dobles y single, Roland Garros +50, Halle +50, Cincinnati Damas Segunda single) son partidos de zona, no finales; el dueño confirmó que igual fueron WO. La final de repechaje de Miami Open Intermedia sí es un WO (el rival figura como "Perdedor de Ciarlantini", sin nombre real). La final de repechaje de Us Open Tercera no tiene resultado cargado en Challonge y la de China Open Tercera no se encontró: quedan sin verificar. Challonge no marca ningún partido como WO; solo guarda el marcador. El marcado en la base se hace en el PR 1.2, primero en simulación.
- **D37 (2026-12-26) — Mid Master y Final Master también tienen WO.** El dueño revisó los 55 partidos "6-0 6-0" de las dos competencias: 47 fueron WO (28 de Mid Master, 19 de Final Master) y 8 se jugaron. Entre los WO hay 6 semifinales y la final del Mid Master de Caballeros +50, que cuenta como título (D35). Hoy el modelo no tiene forma de marcarlos: hace falta agregar la marca antes de aplicar el marcado. Esto resuelve la contradicción entre `reglas-mid-master.md` y `reglas-circuito-del-parque.md` a favor de que sí hay WO.

**Decisiones del 2026-12-29** (rediseño y funcionalidades 2027). Ninguna está implementada.

- **D38 — Identidad visual "Noche de finales".** Reemplaza la dirección A2 (D33) y la tipografía Archivo + Chivo Mono (D34). Alcanza solo al Circuito. Detalle en `circuito-2027-diseno.md`.
- **D39 — Comportamiento y estructura de las pantallas del Circuito** (ronda de una categoría, partidos destacados, orden fijo por nivel, portada con uno o varios torneos, cuadro de 32, zonas, Ranking y Carrera, Master). Detalle en `circuito-2027-diseno.md`.
- **D40 — Alcance del rediseño.** Reemplaza solo la Etapa 3 de `plan-circuito-2027.md`; las demás etapas siguen vigentes. Entran las 18 categorías, el calendario 2027, la sección de reglamento y Ranking/Carrera. Las funcionalidades van después, en fila: inscripción, horarios y sede, americanos, perfil, cuentas, Parque Coin.
- **D41 — Rama `2027`.** Los PRs apuntan a `2027` y se mergean ahí sin esperar al dueño si pasan compuertas, auditoría y criterios. Nunca a `main`: el paso de `2027` a `main` lo revisa y confirma el dueño.
- **D42 — 18 categorías y calendario 2027.** Detalle en `reglas-circuito-del-parque.md`, "Temporada 2027".
- **D43 — Dos tablas: Ranking y Carrera.** El Ranking suma los puntos de los últimos 12 meses con defensa de puntos y define los preclasificados. La Carrera suma desde enero y define los 8 de cada Master.
- **D44 — Zonas y resultados.** Desempate por partidos ganados, diferencia de sets y diferencia de games; con empate en el primer puesto, "Empate, a definir" y no pasa nadie. W.O. como 6-0 6-0; súper tie-break como un set 7-6; reglas del retiro.
- **D45 — Inscripción online** de torneos mensuales y americanos, pendiente hasta que un admin la confirma.
- **D46 — Ascensos a mano**, con aviso en el panel.
- **D47 — Día, hora y sede por partido.** Los carga el admin en el panel y se muestran en la web pública, con la sede siempre visible (diseño en `circuito-2027-diseno.md`). **Reemplaza D11.** La sede es un dato del partido: el Parque por defecto, y cualquier partido puede ir en cualquier sede (Nico, 2026-12-30; antes, semifinales, finales y Final Master iban siempre en el Parque).
- **D48 — Cronograma diario para Instagram** a partir de los datos de la web. Nunca se publica sin el OK del dueño.
- **D49 — Americanos**: sección propia, resultados por escalón y puntos para las dos tablas.
- **D50 — Compartir a Instagram** resultado, título o final, resumen del perfil y cara a cara. Solo el jugador con su cuenta. El nombre del rival aparece.
- **D51 — Parque Coin: 1 moneda = $1.000**, canjeable por su valor en pesos en cualquier consumo del club, sin catálogo. Reemplaza D14, D15, D20, D24 y D28.
- **D52 — Parque Coin arranca en cero con el Australia Open 2027.** Se acredita desde enero aunque el saldo no se vea hasta que existan las cuentas.
- **D53 — Valores de Parque Coin**: tabla en `reglas-parque-coin.md`. La Liga no acredita, el Grand Slam no duplica el podio y los premios de temporada quedan fuera de la web. Reemplaza D23, D24, D25, D26 y D29.
- **D54 — Racha de Parque Coin**: una por jugador, se cobra una vez por mes.
- **D55 — W.O. y Parque Coin**: solo el W.O. en el primer partido de una categoría quita las monedas de esa categoría; nunca resta saldo. Reemplaza esa parte de D22.
- **D56 — Vencimiento y canje de Parque Coin**: cada moneda vence a los 12 meses de ganada, se gastan primero las más viejas, y el canje va en dos pasos (descuento a mano en el panel; después, integración en `organizador-turnos`). Reemplaza D16 y D27.

**Propuesta de valores del 2026-12-23, reemplazada por D51 y D53** (premios de campeón y finalista sin decidir) — precios tomados de los valores por defecto de `organizador-turnos` (`src/server/settings.ts`; los vigentes pueden ser otros): single $40.000, doble $28.000, cancha $10.000 sin luz / $14.000 con luz.

Con una moneda de referencia de $100 y retorno 3% (D15):

| Se gana por | Monedas |
|---|---|
| Jugar un single (mensual o Master) | 12 |
| Jugar un doble | 8 |
| Interparque, una vez por edición | 4 |
| Campeón de una categoría (Circuito) | 50 |
| Finalista (Circuito) | 25 |
| Campeón de Liga, por jugador | 25 |
| Finalista de Liga, por jugador | 10 |

| Premio | Precio en monedas |
|---|---|
| Hora de cancha sin luz | 100 |
| Hora de cancha con luz | 140 |
| Inscripción doble | 280 |
| Inscripción single | 400 |
| Indumentaria | según costo, $100 por moneda |

Lectura: un jugador que juega un single por mes junta 144 monedas en el año, es decir una hora de cancha con luz. Los premios de campeón y finalista se suman por encima del 3%.

### Pendientes

**Perfil y cara a cara** (los puntos 1 a 8 de abajo quedaron resueltos por D1–D13)
3. ¿El repechaje y los WO cuentan en el récord?
4. ¿Se importa la historia 2024–2025 de Challonge o el perfil arranca en 2026?
5. ¿Perfiles públicos por defecto? ¿Hay menores en el circuito?
6. ¿Qué es "mejor resultado": mejor ronda por categoría, títulos, o los que suman al Masters?
7. ¿Quién carga la fecha de cada partido de acá en adelante?
8. ¿Qué se hace con "+50 Halle" y los 13 torneos sin partidos?

**Moneda**
9. Esquema: valor fijo, porcentaje con topes o catálogo.
10. Retorno objetivo y qué servicios acumulan y cuáles permiten canje (¿clases particulares quedan afuera?).
11. Vencimiento.
12. En pagos por equipo (Liga), ¿a quién se acreditan?
13. ¿Se gana también por acciones no monetarias?
14. Nombre definitivo.
15. ¿Quién carga los pagos en el club y en qué momento?

**Visual**
16. Dirección estética 2027 (se decide con bocetos): continuidad con el polvo y negro actual, o una identidad nueva por temporada.

---

## 9. Qué sigue
1. Decisiones de la sección 8, de a una, con propuestas.
2. Auditoría de datos de solo lectura (4.3).
3. Bocetos del Circuito 2027 (landing, perfil, cara a cara, ranking).
4. Con eso cerrado: actualizar PRD y `open-questions.md`, y escribir el plan de implementación por PRs con orquestación multiagente determinista, respetando la tabla de modelos de `CLAUDE.md`.

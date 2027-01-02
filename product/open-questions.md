# Open Questions — Parque Tenis Club Web

> Gaps identificados al leer el PRD. No implementar nada relacionado a estas preguntas hasta tener respuesta.
> Preguntar al organizador del torneo antes de decidir.

---

## Pendientes

### OQ-56: Interparque — ¿cómo se distingue un WO?

El reglamento registra el WO como "6-0 6-0" y el modelo no tiene marca de WO, así que no se puede distinguir de un partido
ganado 6-0 6-0. **Hecho** (16.2): el panel de Interparque guarda la marca (`interparque_matches.is_walkover`, migración 039) y
un partido marcado no da Parque Coin (M11).

El historial de jugador también la usa (14.1): un partido marcado no figura ni cuenta.

**Falta definir**: los 6-0 6-0 cargados antes de la marca siguen como jugados hasta que alguien los marque en el panel.

---

### OQ-58: Historial — ¿qué finales perdidas se listan en el palmarés?

**Mientras tanto**: se lista la final del cuadro principal, también si se perdió por WO; la final del repechaje perdida no
se lista.

---

### OQ-62: Circuito 2027 — ¿cuántos pasan de cada zona?

**Resuelta** (Nico, 2026-12-30): el formato no cambia; cambia el texto del diseño, que decía "El primero pasa a la final /
semifinales". Con 4 inscriptos los 2 primeros de la zona única juegan la final, y con 6 o 7 pasan los 2 primeros de cada
una de las dos zonas a semifinales. La página dice "Los dos primeros pasan a la final / a semifinales".

---

### OQ-63: Circuito 2027 — detalles del Ranking de 12 meses y de los puntos en vivo que no están definidos

**Resuelto** (Nico, 2026-12-30; detalle en `reglas-circuito-del-parque.md`, "Ranking y Carrera (D43)"): la ventana, qué es
"el mismo torneo", el torneo o la categoría que no se juega, los puntos en vivo, +50, las categorías nuevas, los ascensos,
el desempate y la categoría sin puntos. También cuándo caen los puntos: primero eligió "al terminar el torneo" y después
confirmó que salen cuando **empieza** (cuadro sorteado). Ese momento está en una sola función (`replacesLastYear`).

**También resuelto** (Nico, 2026-12-30), hecho en el sorteo y en los puntos, solo desde 2027: pase libre, W.O. en el primer
partido, puntos en vivo en las zonas y puesto compartido al preclasificar (lo elige el organizador). Lo que esas reglas no
dicen está en OQ-86.

**Falta definir**. "Mientras tanto" es lo que hace el cálculo (`tournamentLivePoints.ts` y `ranking12Months.ts`, en
`lib/circuito/`):

1. **¿"Empieza" y "termina" son del torneo o de cada categoría?** Cada categoría se sortea aparte. **Mientras tanto**: de cada
   categoría. Si una no se juega, sus puntos no salen con el torneo sino a los 12 meses.
2. **¿Cuándo se cumplen los 12 meses si no hay torneo?** La base guarda solo mes y año. **Mientras tanto**: al terminar ese
   mes (los de marzo de 2026 salen el 1 de abril de 2027), porque hasta entonces el torneo todavía se puede sortear.

Los americanos vencen por día y no por mes: OQ-69 (resuelta) y OQ-89.

---

### OQ-86: Circuito 2027 — lo que las reglas del sorteo, el W.O. y las zonas no dicen

**Resuelto** (Nico, 2026-12-30), hecho en `calculateRankingPoints.ts`:

1. **No presentarse al primer partido de una zona**: suma quien jugó al menos uno. Quien no jugó ninguno no suma, aunque
   haya ganado alguno por W.O.
2. **Eliminado en la zona**: suma cuando empiezan las semifinales, o la final con 4 inscriptos. Con 5 suman todos al
   terminar.
3. **No jugar ningún partido** (ganar el primero por W.O. y perder el siguiente también por W.O.): no suma nada, tampoco al
   terminar.

**Falta definir**:

- **Confirmar a quien ocupaba un lugar "A confirmar"** no rehace el sorteo (regla anterior, OQ-43), así que tampoco pregunta
  por un empate: recién se pregunta si después se rehace el cuadro.

---

### OQ-65: Circuito 2027 — ¿cuál es la fecha real del Australia Open 2027?

Hace falta para la pantalla sin torneo en juego. El calendario solo dice enero.

---

### OQ-66: Master — resultados de finales que falten en la base

La página del Final Master muestra a los campeones. Si alguna final no está cargada, falta el dato; no se completa a mano
en el código.

---

### OQ-68: Circuito 2027 — ¿se puede publicar sola la historia diaria en Instagram?

Hay que verificar si la cuenta y los permisos de Meta lo permiten. **Mientras tanto** un botón del panel genera la imagen y
se sube a mano (D48, `operacion.md`, "Historia del día del Circuito").

---

### OQ-71: Circuito 2027 — ¿a dónde lleva "Mid Master" en el menú si nunca se publicó una edición?

El menú tiene cinco entradas (Torneos, Ranking, Americanos, Final Master, Mid Master); en celular las dos últimas se juntan
en "Master". "Mid Master" lleva a la edición en juego o, si no hay, a la última terminada. Sin ninguna edición publicada no
hay página a la cual ir. **Mientras tanto**: en ese caso la entrada no aparece y, en la página "Master", el panel del Mid
Master se ve sin enlace. Se resuelve con la página del Mid Master.

---

### OQ-72: Circuito 2027 — detalles de "ronda de una categoría" y "Partidos destacados" que la regla no dice

- **Repechaje**: ¿cuenta para la ronda de la categoría o para destacados? **Mientras tanto**: no, solo el cuadro principal.
- **Próximo partido del preclasificado 1 en una zona**: puede tener varios pendientes. **Mientras tanto**: el de fecha más
  cercana y, sin fechas cargadas, el primero en el orden del cuadro.
- **Categoría sin preclasificado 1**, o con el 1 ya eliminado: **mientras tanto** no aporta ningún partido.
- **Una categoría ya terminó o llegó a semifinales y no queda ninguna semifinal ni final por jugar con jugadores
  conocidos, mientras otras siguen en rondas anteriores**: la regla muestra al preclasificado 1 solo si *ninguna* categoría
  llegó a semifinales. **Mientras tanto** se aplica literal: la sección no se muestra.

---

### OQ-85: Circuito 2027 — inscripción online: lo que D45 y D46 no dicen

- **Resuelto** (Nico, 2026-12-30), hecho en el panel: confirmar, rechazar y "pagó" son por categoría, con un botón para
  confirmar todo el envío; la fecha de cierre es solo informativa y no cierra nada; para el mínimo de 4 cuentan todos los
  inscriptos, también los cargados a mano; la misma persona repetida en una categoría de single se marca y no se rechaza.
- **"Al cerrar la inscripción"**: no se distingue una inscripción cerrada de una que nunca se abrió. **Mientras tanto** el
  aviso del mínimo sale siempre que no esté abierta y el torneo no haya terminado.
- **Fecha de cierre ya pasada con la inscripción todavía abierta**: la web sigue mostrando "Cierra el…" con esa fecha.
  Falta definir si tiene que dejar de mostrarse.
- **Volver atrás una inscripción rechazada o confirmada**: no está definido. **Mientras tanto** el panel no lo ofrece: a
  una persona rechazada se la inscribe a mano, y quitar de la categoría a una confirmada deja la inscripción marcada como
  que no figura vinculada a ningún inscripto. Una rechazada puede quedar con "pagó".
- **Compañero anotado solo con el apellido**: se sugieren fichas solo si coinciden hasta 3. Con más, el panel avisa que
  hay varias parecidas y el admin busca.
- **Pareja duplicada o persona repetida**: se compara por nombre escrito, así que un apodo no se reconoce y dos personas de nombres parecidos
  se marcan de más. Si solo coincide uno de los dos (se anotó con dos parejas distintas) no se marca.
- **Formato del número de contacto**: **mientras tanto**, 8 dígitos como mínimo (lo que valida el boceto) y solo números,
  espacios, `+`, paréntesis y guiones (lo mismo que la Liga).
- **Americanos**: la migración 035 crea sus tablas y permite que una inscripción sea de una edición mensual o de un
  americano, exactamente uno de los dos (no hay nada para decidir). El formulario es el mismo en los dos casos. Confirmar una de esas inscripciones desde un torneo mensual se rechaza.
- **Cuánto tiempo se guarda el número de contacto**: sin límite, no se borra (Nico, 2026-12-30).
- **Límite de envíos por origen**: los números no están decididos. **Mientras tanto**, 10 envíos cada 10 minutos
  (`lib/data/circuito/submissionLimit.ts`), para no frenar a varios socios anotándose desde el wifi del club. Al que lo
  pasa se le muestra el mismo aviso que en cualquier falla ("No pudimos enviar la inscripción. Probá de nuevo en unos
  minutos."). Sin la migración 030 no hay límite.
- **Textos sin aprobar**: el formulario de un torneo cerrado dice "La inscripción está cerrada." y la página sin ninguna
  abierta, "No hay inscripciones abiertas.". En un americano, lo mismo. El link "escribinos" abre WhatsApp con el mensaje que ya usa "Torneos y
  competencia" en la home.

---

### OQ-83: Final Master y Mid Master — fotos, sponsors y datos que el boceto no muestra

- **Foto del Mid Master**: no hay. **Mientras tanto** su primera pantalla lleva el título sobre el verde del tablero; no
  se usa la del Final Master.
- **Foto del Final Master**: la única es la grupal de 2026. **Mientras tanto** se ve en todas las ediciones y en la
  clasificación provisoria, y su descripción dice que es de 2026. Falta definir si cada año lleva la suya.
- **Sponsors del Mid Master 2026**: no figuran en el boceto ni en los requisitos. **Mientras tanto** siguen al final, como
  logos fijos. Los de otra edición no están cargados.
- **Diferencia de games**: la tabla anterior la mostraba; la de zonas del Circuito no tiene esa columna. El desempate se
  sigue calculando igual. ¿Hace falta mostrarla?

---

### OQ-84: Clasificación a los Master — lo que las reglas de OQ-64, OQ-74 y OQ-75 no dicen

**Resuelto** (Nico, 2026-12-30), hecho en el panel desde 2027:

- **Los dos jugadores de una pareja están entre los 8**: se convoca al siguiente de la Carrera, hasta completar 8 parejas
  (`lib/final-master/callUps.ts`).
- **Categorías**: el panel crea el Final Master y el Mid Master con todas las jugadas en el año, o sea las que tienen al menos
  un resultado en un torneo mensual (`lib/final-master/playedCategories.ts`).
- **Orden de los inscriptos**: la Carrera, sin los que el organizador sacó (ascensos).

**Falta definir**:

- **Cuál es "el último torneo terminado antes del Master"**: la base guarda solo mes y año de los torneos, y de los Master
  solo el año. El Belgrado Open y el Final Master caen los dos en diciembre, y el Mid Master en el mes de Wimbledon: por
  mes no se sabe cuál termina antes. **Mientras tanto** la clasificación provisoria y el panel usan la Carrera de hoy,
  incluidos los puntos en vivo, y no cortan por fecha. Para la lista definitiva, el organizador la mira en el momento del
  corte.
- **Si la pareja elegida tiene que cumplir algún requisito**: no está dicho. **Mientras tanto** no se controla nada.
- **Menos de 6 clasificados en una categoría jugada**: las zonas necesitan 6 como mínimo, así que esa categoría se crea pero
  no se puede sortear. Lo decide Nico en cada caso (2026-12-30). **Mientras tanto** queda sin inscriptos y no se publica.
- **Qué es una categoría "jugada" en la clasificación provisoria**: la página lista las que ya dieron puntos; el panel, las
  que tienen algún resultado. Pueden diferir mientras se juega la primera zona de una categoría.
- **Quien se saca de la Carrera por un ascenso**: ¿se ve de alguna forma en la página? **Mientras tanto** no figura en esa
  Carrera y los de abajo suben un puesto; en el Ranking de 12 meses sigue igual. Como la base no registra los ascensos, el
  panel ofrece "Sacar" para cualquiera de los que hoy clasifican, sin señalar quién ascendió.

---

### OQ-76: Circuito 2027 — ¿las categorías sin cuadro aparecen en la landing del torneo?

La regla dice que con menos de 4 inscriptos una categoría no se juega ese mes, pero no si se la nombra. **Mientras
tanto** la landing (`lib/circuito/tournamentLanding.ts`) lista y cuenta solo las que tienen un cuadro de tamaño válido:
con 4 o más inscriptos y sin partidos, "Sin sortear"; con menos, no aparece ni suma para "7 o más, lista compacta".

---

### OQ-77: Circuito 2027 — la franja de inscripción: ¿adónde lleva "Inscribirme" y qué torneo se anuncia?

**Resuelta** (Nico, 2026-12-30): el botón "Inscribirme" lleva al formulario de inscripción si hay una sola abierta; si hay
más de una, a `/circuito-del-parque/inscripcion`, con todas para elegir. Los americanos cuentan igual que los torneos
mensuales en la franja, en el botón y en esa página (I9, `lib/circuito/openRegistrations.ts`).

**Sin definir**: el orden entre un torneo mensual, que tiene mes pero no día, y los americanos de ese mes. **Mientras
tanto** el mensual va antes que los americanos de su mes; con la misma fecha, por nombre.

**Sin definir**: qué torneo nombra la franja con más de una abierta. **Mientras tanto** nombra el primero en ese orden. Sin torneo
en juego, si el próximo no tiene la inscripción abierta pero otro sí (en julio, el próximo es el Mid Master y Wimbledon
puede estar abierto), la entrada muestra la franja con ese otro.

Tampoco está definido si la franja va con un Mid Master o un Final Master en juego, ni en `/torneos` con varios torneos en
juego a la vez. **Mientras tanto** esas dos pantallas no la muestran.

---

### OQ-78: Circuito 2027 — ¿qué dice el acceso al ranking sobre la clasificación al Final Master?

**Resuelta** con la página "Ranking y Carrera" (el pase sale de la Carrera, D43): desde 2027 dice "Los 8 primeros de la
Carrera de cada una juegan el Final Master"; en 2026 queda la frase del boceto. El acceso de un torneo de un año anterior
se titula "Carrera" y lleva a la de ese año.

---

### OQ-79: Circuito 2027 — ¿qué ronda muestra un torneo en la página de torneos?

La regla define la ronda de una categoría, no la de un torneo entero. **Mientras tanto**: la más avanzada de sus
categorías, como en el boceto aprobado (el Belgrado Open, con cuartos, semifinales y zonas, dice "Semifinales"); si
ninguna llegó a eliminación, "Zonas". La final va en polvo y las demás en verde (`tournamentRound`).

---

### OQ-80: Circuito 2027 — sin torneo en juego, ¿cuáles son exactamente el último terminado y el próximo?

La base no guarda cuándo terminó ni cuándo empieza un torneo: solo año y mes, y de los Master solo el año.
**Mientras tanto** (`lib/circuito/seasonTournaments.ts`):

- **Orden**: año y mes; dentro del mes, el del calendario 2027 (Mid Master antes de Wimbledon, Final Master después del
  Belgrado Open). El último terminado sale de ese orden, no del día en que se cargó.
- **Si el último terminado no tiene campeones cargados** (OQ-66), la sección no se muestra: no se ponen los de otro.
- **Próximo**: el primero sin empezar desde el mes en curso. Si no está cargado, vale el calendario 2027, Masters
  incluidos. Uno de un mes pasado que quedó sin resultados no cuenta como próximo.
- **Una zona que quedó en "Empate, a definir"** (OQ-61) mantiene al torneo en juego, en su página y en la entrada, hasta
  que se resuelva: mientras tanto cuenta como torneo activo.
- **Un torneo cargado en su propio mes, sin ningún partido** (se guarda como "active" por la fecha) está por jugarse
  hasta que se sortea y se carga el primer resultado: no cuenta como activo y puede ser el próximo.

---

### OQ-81: Circuito 2027 — detalles de la página del cuadro que no están decididos

- **Categoría sin sortear**: la cantidad de inscriptos se fija al armar el cuadro. Antes de eso no se sabe si irá por
  eliminación o por zonas. **Mientras tanto** la página no existe (404), la landing no la lista (OQ-76) y no está en el
  selector de categoría. "Sin sortear" se ve solo si la cantidad está fijada y no hay cruces.
- **Repechaje**: el boceto no lo dibuja. **Mientras tanto** va debajo del cuadro, con el mismo diseño, el texto que ya
  tenía y "Ganó el repechaje" en lugar de "Campeón".
- **Datos que la página anterior mostraba y el diseño aprobado no**: puntos del campeón, "Grand Slam: puntos dobles" y el
  resultado de la final junto al campeón (sigue en su partido). **Mientras tanto** no se muestran.
- **Súper tie-break cortado por retiro** (OQ-60): se ven los puntos jugados y ninguno figura como ganador de ese set.

---

### OQ-82: Circuito 2027 — detalles de la página de zonas que no están decididos

- **Quiénes pasan: resuelto** (Nico, 2026-12-30). El texto es "Los dos primeros pasan a la final / a semifinales", con la
  línea de corte debajo del segundo; el formato no cambia (OQ-62). En un lugar todavía vacío va "1.º de la Zona X" o
  "2.º de la Zona X", según el cruce. Lo demás de esta lista sigue abierto.
- **Empates en el primero o el segundo: resuelto** (Nico, 2026-12-30; OQ-61). La página dice "Empate, a definir" debajo de los
  empatados y el lugar que sale de ese puesto, "Empate en la Zona X, a definir".
- **Semifinales**: el diseño las pide con más de dos zonas. Nunca hay más de dos y con 6 o 7 inscriptos se juegan. Se
  muestran siempre que el formato las tiene (dos zonas).
- **Cinco inscriptos (sin final)**: el diseño no lo contempla. **Mientras tanto** no hay línea de corte y el campeón, que
  es el primero de la tabla, va debajo de ella.
- **Torneos de 2026**: las posiciones conservan el desempate con el que se jugaron (OQ-37), que siempre define un primero.
  "Empate, a definir" aparece desde 2027.
- **Empate con una semifinal o la final ya jugada** (se corrigió un resultado de zona y el organizador todavía no eligió): la
  página no dice "a definir" y muestra el partido jugado.
- **Puesto que depende de un marcador ilegible**: esos inscriptos figuran sin puesto ("–"), sin línea de corte, y la semifinal
  o la final dice "Por definir". El panel avisa qué partidos hay que corregir.
- **Qué número llevan los que empatan en puestos que no cambian nada** (Nico no lo definió): un empate de tres o más del
  tercero para abajo, o los que quedan de un triple empate cuando el organizador ya eligió quién pasa. ¿Comparten puesto, o
  si quedan dos define el partido entre ellos? **Mientras tanto** llevan números seguidos en un orden fijo que no significa
  nada (el identificador interno), el mismo en la página y en la imagen del panel.
- **Zona única** es el nombre de la tabla cuando hay una sola zona; el diseño solo nombra "Zona A" y "Zona B".
- **Datos que la página anterior mostraba y el diseño aprobado no**: diferencia de games, puntos del campeón, "Grand Slam:
  puntos dobles" y la nota del desempate. **Mientras tanto** no se muestran.

---

### OQ-87: Circuito 2027 — día, hora y sede: lo que la regla no dice

- **Qué es "un partido" en la cuenta por sede**: no está definido. **Mientras tanto** cuenta todo lo que figura en el cuadro,
  las zonas y el repechaje de todas las categorías, también sin día o sin rivales, y contra un "A confirmar"; los pases
  libres no. Los que no tienen sede elegida cuentan en Parque Tenis. El panel lo dice al lado de la cuenta. El repechaje
  tiene lugares de más hasta que se juegan todos los primeros partidos, así que hasta entonces la cuenta puede dar de más.
- **Hora sin día**: el panel no la acepta. Un día sin hora y una sede sin día, sí.
- **Repechaje que cambia de tamaño**: el día, la hora y la sede siguen al mismo lugar contado desde la final (la final
  conserva los suyos), aunque cambien los jugadores. Los de la ronda que desaparece se pierden, con aviso previo.
- **Destacados de los torneos mensuales**: ya tenían en cuenta el día y la hora para elegir qué partido mostrar primero, así
  que cargarlos puede cambiar el orden.
- **Direcciones de las sedes al pie**: la regla dice "la dirección completa de cada una" y no aclara si van también cuando el torneo no juega
  en las dos. **Mientras tanto** van todas las sedes cargadas, también antes de programar partidos. En los torneos y
  Master de 2026 ya finalizados no van, para que se vean igual que siempre.

---

### OQ-89: Circuito 2027 — americanos: lo que la regla no dice

**Respondido** (Nico, 2026-12-31):

- **Aniversario por equipos**: lleva solo la fecha y, una vez jugado, el nombre del equipo ganador. Sin inscripción,
  categorías ni resultados por jugador. No suma puntos.
- **Desempate de quien solo tiene puntos de americanos**: a igualdad de puntos va **después** de los que jugaron algún torneo
  mensual. Reemplaza lo provisorio, que lo dejaba antes por tener "menos torneos jugados".
- **Categoría que no se jugó**: no aparece en la página del americano y no se explica por qué.
- **Americano que cambia de fecha**: se ve solo la fecha nueva. La original del calendario desaparece y el total de fechas no
  cambia (migración 037).
- **Fecha que ya pasó sin resultados publicados**: el renglón muestra solo la fecha y la modalidad, sin ningún texto de estado.
- **Deshacer una confirmación**: en el panel, una inscripción confirmada de un americano se puede volver a pendiente. Se borran
  las fichas vinculadas y se eligen de nuevo.

Como decisión provisoria a confirmar por Nico, **mientras tanto**:

- **¿Desde cuándo suman?** Desde que el organizador publica los resultados (el americano queda terminado). Mientras se
  cargan no suman ni se pueden leer desde la web. Se publica desde el día de su fecha y con resultados en al menos
  una categoría; publicado, se pueden corregir y el cambio vale enseguida.
- **Publicar con una categoría sin resultados** (por ejemplo, una que no se jugó): alcanza con que haya resultados en una. Si
  tiene inscripciones, aunque sean rechazadas, no se puede sacar del americano: queda sin resultados, el panel lo avisa en la
  confirmación y en ella no suma nadie.
- **Volver a pendiente en un americano ya publicado**: no se puede; primero hay que volver atrás la publicación.
- **Volver a pendiente a quien ya tiene un resultado en esa categoría**: se puede. El resultado no se borra: el panel avisa que
  sigue cargado y que hay que corregirlo en Resultados.
- **Categoría con puntos solo de americanos**: aparece en el selector del Ranking y de la Carrera, y en la cantidad de
  categorías que anuncian otras páginas. No es una "categoría jugada" para los Master.
- **Jugador con puntos solo de americanos**: figura con 0 torneos.
- **Puntos iguales en el corte de los 3**: cuenta el jugado más recientemente y, si son del mismo día, uno fijo por su
  identificador. No cambia el total de nadie: solo cuál se muestra como "No cuenta".
- **Americano jugado un 29 de febrero**: suma hasta el 28 de febrero del año siguiente. En 2027 no hay ninguno.
- **Dos americanos de la misma modalidad el mismo día**: la base no lo permite.
- **Corregir la fecha**: solo sin publicar; de uno publicado, primero se vuelve atrás la publicación.
- **Mover un americano del calendario a la fecha de otro de la misma modalidad que todavía no se creó**: no se puede, y el panel lo
  dice. Serían dos el mismo día, o uno ocuparía dos lugares y el total cambiaría. Se puede después de crear ese otro y pasarlo a otra fecha.
- **Cargar uno a mano en la fecha que dejó libre uno que se movió**: es un americano más, y el total suma uno.
- **Pasar uno cargado a mano a una fecha y modalidad del calendario sin crear**: pasa a ser el de esa fecha, igual que si se
  hubiera creado ahí.
- **Categorías**: no se puede dejar un americano sin ninguna mientras la inscripción está abierta.
- **Menos de 4 inscriptos**: cuentan solo las inscripciones confirmadas (parejas en doble y mixto), porque un americano no
  tiene inscriptos cargados a mano. Es un aviso y solo del panel.
- **Un jugador en dos parejas de la misma categoría**: no se puede confirmar la segunda, porque nadie figura dos veces. La
  misma pareja anotada dos veces sí se confirma, con aviso, y aparece una sola vez en los resultados.
- **Jugado y sin publicar**: en el panel sigue como "Próximo" hasta que se publican los resultados.
- **Ganador del Aniversario**: se carga desde el día de su fecha y se puede publicar sin él. Está en una tabla de lectura
  pública: con la clave pública se podría leer antes de publicarlo.

En la sección pública (`/circuito-del-parque/americanos`), también provisorio:

- **El que no abrió la inscripción, o la cerró y no publicó resultados**, no tiene página: su dirección lleva a la de la
  temporada. Lo mismo una fecha del calendario sin crear. El Aniversario no tiene dirección.
- **Dirección vieja de un americano que cambió de fecha**: si era la del calendario, lleva a la lista. Una fecha intermedia, o la de
  uno cargado a mano, no se guarda: da 404. La dirección vieja de su formulario hace lo mismo.
- **Temporada**: se muestra la del año en curso si tiene fechas; si no, la última que las tenga. Hoy solo está cargado el
  calendario 2027, que se ve desde antes de que empiece.
- **Aniversario publicado**: debajo del nombre, "Equipo ganador: ...". Sin ganador cargado, el renglón no cambia.
- **Nombres de los escalones**: en las categorías de damas, "Campeona", "Subcampeonas", etc. En el desglose del Ranking van
  como en la tabla de puntos ("Campeón").
- **Categorías por envío**: el boceto del formulario muestra una sola; se dejan elegir varias, como en los torneos (I3).
- **Página "Master"**: primero el que está en juego (los dos a la vez: el Mid Master); si no, el Mid Master hasta julio y el
  Final Master después, salvo que el del año ya haya terminado (`lib/circuito/masterPage.ts`).

---

### OQ-V3-02: Liga — ¿cómo se carga una cancha abandonada con sets 1-1, y el tercer set puede anotarse como super tie-break?

Desde que el servidor valida el score contra el ganador de cada cancha (COR-03), un score con un set para cada lado y sin
tercer set (por ejemplo "6-4 3-6", un partido abandonado o suspendido) se **rechaza**: no define ganador. Antes se
guardaba y la tabla le daba la cancha al visitante (aggregateSeriesMatches toma al local solo si gana más sets).
Falta una regla escrita para ese caso (¿se anota W.O.? ¿gana quien iba arriba? ¿se completa con un tercer set?).

Además, el tercer set se registra siempre como 7-6 / 6-7 (OQ-04). Si en la cancha se jugó un super tie-break ("10-8"),
hoy el panel lo rechaza: hay que confirmar si puede anotarse tal cual o si siempre se convierte a 7-6.

---

### OQ-V3-01: Liga — ¿qué pasa con las series y la tabla cuando un equipo se da de baja con el cuadro sorteado?

Desde la ficha del equipo (Inscripciones) se puede dar de baja un equipo (`teams.active = false`, inscripción `withdrawn`).
El panel **no toca series ni la tabla**: no hay una regla escrita (¿WO general de todas sus series? ¿se anulan los partidos
jugados? ¿se rehace el cuadro?). También queda por definir si, con el cuadro sorteado, se permite cambiar jugadores o
capitán (hoy se permite con el aviso "El cuadro ya está sorteado: revisá que el reglamento lo permita").

---

### OQ-37: Seed de `tournament_sponsors` — sponsors reales sin edición asignada

**Contexto**: `content/sponsors.ts` tenía una lista estática de sponsors del club (Dental Sur,
Kirchsbaum, Olivia, Retiel, Tourna, Volkl) que dejó de usarse con el refactor visual F3 de la Liga:
los sponsors pasaron a ser editables por edición desde `/panel-liga`, guardados en
`tournament_sponsors` (`supabase/migrations/011_liga_sponsors.sql`). La tabla nueva arranca vacía.

No hay dato en el repo que diga "estos sponsors van en la edición X" (la lista vieja era un único
carrusel para toda la Liga, invierno y verano juntos), y los logos viejos viven como assets del
repo en `public/images/sponsors/*`, no como objetos en el bucket `liga-sponsors` de Supabase
Storage — hace falta subirlos antes de poder asociarlos.

**Decisión del club (2026-09-28)**: carga manual desde el formulario de sponsors de `/panel-liga`,
sin script de migración. No implementar un seed automático.

**Estado**: sin acción pendiente en código — queda a cargo del club decidir qué sponsors van en
qué edición activa y cargarlos a mano.
### OQ-41: ¿Los puntos de la planilla histórica (enero-junio 2026) coinciden con lo que calcularía el código?

**Contexto**: `scripts/import-circuito-ranking-sheet.ts` importó el ranking de enero a junio 2026
directo desde la planilla de Google Sheets del club (puntos ya calculados a mano por el
organizador). Aparte, `scripts/import-challonge.ts` trae para esos mismos meses el detalle
partido por partido a `circuito_matches`. Desde el fix del 2026-09-28 (ver
`reglas-circuito-del-parque.md` → "Import histórico 2026 (Sprint C7)"), el import de Challonge
recalcula puntos por código (`lib/circuito/calculateRankingPoints.ts` + `pointsTable.ts`) para
julio en adelante, pero **a propósito no lo hace para enero-junio** porque no se pudo confirmar
que el cálculo por código reproduzca exactamente los números de la planilla (podría haber ajustes
manuales del organizador, algún mes/categoría cargado con un criterio distinto, etc. — no hay
acceso a los datos reales de Supabase para compararlo fila por fila).

**Preguntar al organizador**: para enero-junio 2026, ¿los puntos de la planilla fueron siempre
"puntos por instancia alcanzada" según la escala de la sección "Puntos y ranking" de este mismo
documento, sin excepciones ni ajustes a mano? Si la respuesta es sí, se puede recalcular
enero-junio por código igual que julio en adelante (quedaría todo el año en la misma fuente). Si
hay algún mes/categoría con ajuste manual, hay que identificarlo antes de tocar esos datos.

**Impacto**: mientras no haya respuesta, enero-junio sigue viniendo solo de la planilla y
julio en adelante del cálculo por código — dos fuentes distintas conviviendo en la misma tabla
`circuito_ranking_points`, sin manera de distinguirlas después de escritas (no hay columna de
origen). No recalcular enero-junio "para probar" sin autorización explícita.

---

### OQ-40: Circuito — categorías con `draw_size` fuera de todo `drawRule` conocido (menos del mínimo, o dato cargado a mano/importado)

**Contexto**: El dueño reportó que algunas categorías de meses de baja convocatoria (ej. +50 o
dobles en "Monte Carlo") rompían la página en vez de no aparecer. La regla ya confirmada
(`reglas-circuito-del-parque.md`, "Categorías 2026") es clara: con menos de 4 inscriptos la
categoría **no se juega ese mes** — se corrigió el código para tratar esos casos como "categoría
no disputada" (se excluye de la lista pública y su URL devuelve 404), sin inventar un formato
alternativo.

**Lo que queda sin confirmar**: no tuvimos acceso a los datos reales de Supabase para verificar
si existe HOY alguna categoría con `draw_size` fuera de todos los `drawRules` (por ejemplo 2 o 3)
que además tenga partidos reales cargados en `circuito_matches` — es decir, que sí se haya jugado
en la práctica pese a no llegar al mínimo formal. El fix aplicado la trataría igual que "no
jugada" (404), lo cual sería incorrecto si en realidad se jugó con algún criterio ad hoc no
documentado.

**Preguntar**: ¿Hay algún torneo/categoría de 2026 que se haya jugado con menos de 4 inscriptos
(por ejemplo, un cuadro reducido armado a mano)? Si es así, ¿qué formato se usó realmente, para
poder decidir si hace falta agregar un `drawRule` nuevo a `CircuitoFormatSpec` en vez de excluirla?

**Impacto**: Si la respuesta es "sí, se jugó igual", hay que correr `npm run diagnose:brackets`
contra la base real para ubicar el/los caso(s) exactos antes de decidir cómo mostrarlos — no
implementar un formato nuevo sin esa confirmación (regla "no inferir reglas deportivas").

---

### OQ-IP-03: ¿Cómo se van a separar los "dos niveles" de Interparque?

**Contexto**: El flyer dice "Los niveles serán por categorías pero estarán
mezclados varones y mujeres" — pero el Sheet provisorio del club todavía
tiene una sola lista de jugadores, sin niveles. La implementación inicial
(confirmada con el usuario) arranca con una sola tabla general.

**Preguntar**: ¿Los niveles se arman por handicap/categoría de juego? ¿Cómo
se asigna un jugador a un nivel? ¿Hay una tabla por nivel o una tabla única
con columna de nivel?

**Impacto**: Cuando se implemente, probablemente agregue una columna
`level` a `interparque_players` y filtre `calculateInterparqueStandings`
por nivel. No implementar hasta tener respuesta.

**Estado** (2026-09-27): el club confirmó que por ahora no se implementa — sigue una sola tabla
general.

---

### OQ-06: ¿Un jugador de Caballeros A puede también jugar en Caballeros B?

**Contexto**: El PRD dice "A y B cuentan como categorías diferentes", lo que implicaría que sí puede.

**Preguntar**:
- ¿Confirmado? ¿Un jugador puede estar en la lista de buena fe de Caballeros A y también de Caballeros B simultáneamente?
- ¿Hay alguna restricción de nivel entre A y B?

**Impacto**: Afecta la restricción en `team_players` y las validaciones del admin.

---

### OQ-09: ¿Cuál es el número de WhatsApp del club?

**Contexto**: El CTA principal del home es "Consultar por WhatsApp".

**Preguntar**: ¿Cuál es el número de WhatsApp del club? ¿Formato: 54 9 11 XXXX-XXXX?

---

### OQ-10: ¿Cuál es la dirección exacta del club?

**Contexto**: El home tiene una sección "Ubicación / Cómo llegar".

**Preguntar**: ¿Cuál es la dirección del club? ¿Hay un link de Google Maps?

---

### OQ-12: ¿Hay fotos reales del club disponibles?

**Contexto**: El diseño requiere "muchas fotos reales del club".

**Preguntar**: ¿Hay fotos disponibles? ¿En qué formato/resolución? ¿Hay restricciones de uso?

---

### OQ-13: ¿Cuáles son las fechas de inicio y fin de la Liga de Invierno 2026?

**Contexto**: El modelo `tournaments` tiene `start_date` y `end_date`.

**Preguntar**: ¿Cuándo arranca y cuándo termina la Liga de Invierno 2026?

---

### OQ-14: ¿Cómo se crean las cuentas admin de Nicolás y su hermano?

**Contexto**: El PRD define dos admins iniciales pero no describe si hay flujo de signup o creación manual.

**Preguntar**:
- ¿Las cuentas se crean manualmente en el dashboard de Supabase?
- ¿O hay un flujo de invitación?
- ¿Puede haber admins adicionales en el futuro?

---

### OQ-15: ¿El fixture ya hecho a mano está en algún formato digital?

**Contexto**: El PRD dice "el fixture ya existe hecho a mano y debe digitalizarse", y define un importador CSV.

**Preguntar**: ¿El fixture está en Excel, papel, WhatsApp? ¿Hay que digitalizarlo primero o se puede exportar directamente a CSV?

---

### OQ-90: Parque Coin — lo que las reglas no dicen

El cálculo está en `lib/parque-coin/`. Como decisión provisoria a confirmar por Nico, **mientras tanto**:

- **Categoría ya acreditada que deja de estar terminada** (se borra un resultado o se deshace el cuadro): queda como estaba, sin
  sumar ni descontar, también en la racha. Al terminar de nuevo se concilia con el resultado nuevo. Si no se vuelve a jugar, o si
  la categoría se borra, las monedas quedan: se descuentan con un ajuste a mano.
- **Fecha de un partido de Interparque**: sin fecha, o con una anterior al inicio de la edición, usa los valores vigentes el día en que
  empieza la edición.
- **Jugador de Interparque sin ficha**: no cobra. Al elegir su ficha en el panel se le acredita lo que ya ganó; al quitarla se revierte.
- **Repechaje**: sus partidos no cuentan como "haber jugado", igual que en el Ranking. Quien faltó a su primer partido no cobra
  el premio del repechaje aunque lo gane. Ganar por W.O. la final del repechaje da el premio.
- **W.O. en un americano**: no se cargan partidos; cobra todo el que tiene resultado.
- **Mes sin torneo, o con una final que nunca se cargó**: no corta la racha.
- **Master en borrador y americano sin publicar**: no dan monedas. Si se despublica uno ya acreditado, la siguiente
  conciliación las revierte, y al publicarlo de nuevo se vuelven a acreditar.
- **Topes de lo que se carga a mano**: hasta 1.000 monedas por canje o ajuste, para frenar un error de tipeo.
- **Detalle de un canje**: es opcional. El motivo de un ajuste y el de anular un canje son obligatorios.
- **Cambio de un valor**: cada torneo usa el vigente el día 1 de su mes; un americano y un partido de Interparque, el de su
  fecha; el campeón de Interparque, el del último domingo.
- **Volver a acreditar un hecho corregido**: los 12 meses se cuentan de nuevo desde ese día. Si el jugador ya había gastado
  monedas de ese mismo premio y no se le pudieron descontar, cuentan como entregadas: si no, corregir un resultado y volver
  atrás las regalaría dos veces.
- **Corregir un premio ya vencido sin usar**: no descuenta de otras monedas.
- **Anular un canje**: es como si no se hubiera hecho. Las monedas vuelven con su vencimiento original; las que ya vencieron no
  se pueden usar.
- **Ajuste a mano**: el que suma vence a los 12 meses como cualquier ingreso; el que resta gasta lo más viejo y no baja de 0.

---

### OQ-91: Perfil de jugador — lo que las reglas no dicen

El perfil (14.1), el cara a cara (14.2) y las imágenes para compartir (14.3) están hechos y apagados. Como decisión provisoria a confirmar por Nico, **mientras tanto**:

- **Posición en el Ranking de quien figura en varias categorías**: se muestra una sola, la de mejor puesto; a igual puesto, la de más puntos.
- **Categorías del encabezado**: las del Circuito y los Master de sus últimos 12 meses con actividad, de la más reciente a la más
  vieja. Las de la Liga, solo si no jugó ninguna de esas.
- **Mejor resultado**: una fecha de la Liga o de Interparque y una ronda que no se pudo determinar no cuentan como ronda alcanzada.
- **"Ret."**: solo en los partidos que tienen la marca de retiro, que hoy existe en el Circuito mensual. Los Master, la Liga e
  Interparque no la guardan, y los abandonados viejos tampoco la tienen: cuentan igual y muestran su marcador como está.
- **Americanos**: no figuran en el historial ni en el palmarés. No se cargan sus partidos, y las reglas del perfil no los nombran.
- **Rivales más frecuentes**: los cuatro primeros, sin los que no tienen ficha.
- **Ocultar el récord**: no oculta los resultados del historial ni el cara a cara, que son públicos siempre (D9).
- **"Campeona" o "Campeón"**: una persona sale igual en todo su perfil, en femenino si jugó alguna categoría de Damas. Quien solo
  jugó mixto sale en masculino: el sitio no guarda el género y no se agregó ese dato. ¿Alcanza, o se usa otra palabra?
- **Nombres en el celular** (a confirmar antes de prender): con los perfiles prendidos cada nombre ocupa 44 px de alto, para el
  dedo. Las parejas de dobles que van en dos renglones quedan más separadas que hoy en los cuadros.
- **Cara a cara, frase de resumen**: nombra a quien ganó más, sea el primero o el segundo ("X ganó 3 de los 4 cruces.", "X ganó
  los 4 cruces.", "X ganó el único cruce."); si van igual, "Están iguales: 2 cruces ganados cada uno."
- **Cara a cara, cada cruce**: dice "Salas ganó" o "Salas perdió", siempre por el primero. Si los dos tienen el mismo apellido, o uno
  contiene al otro (García y García López), va el nombre; si también coincide, los dos ("García Juan ganó"). Una modalidad en la que no se cruzaron muestra "0 a 0".
- **Cara a cara, dirección principal**: las dos andan; para los buscadores, la principal es la que empieza por el que va primero
  en orden alfabético.
- **Buscador del cara a cara**: muestra hasta 20 coincidencias y avisa si hay más. Ofrece también las fichas dadas de baja que no
  se unieron con otra, porque tienen perfil. Por lo mismo, están en el sitemap.
- **Buscadores (Google)**: un cara a cara con cruces se puede indexar; un "Primer cruce" y el buscador de rivales, no.
- **Imágenes para compartir, resumen**:
  - La temporada es la del torneo, no la fecha del partido, y suma todas las competencias, como el récord del perfil.
  - Cada torneo va una vez, con su mejor resultado, aunque haya jugado dos categorías. Primero los que ganó y después los más
    nuevos, hasta tres. Del repechaje solo se nombra la ronda de quien no tiene otra en ese torneo.
  - Sin puesto en el Ranking, la categoría es la última que jugó. Sin puesto, sin títulos o sin partidos en la temporada, ese
    número no va; si no hay nada para mostrar, no hay imagen.
  - Si ocultó su récord, no va. Si ocultó sus títulos, no van ni el número ni la lista de torneos. ¿Tiene que ser así también
    cuando la imagen la genera el mismo jugador?
- **Imágenes para compartir, cara a cara**: un partido sin marcador cargado muestra la fecha y el torneo, sin nada a la derecha.
- **Imágenes para compartir, título**:
  - Los de la Liga y de Interparque también tienen imagen, sin rival ni marcador: en la Liga la final es entre equipos y en
    Interparque no hay. El equipo no se nombra.
  - Tampoco llevan rival los torneos viejos en los que no se sabe qué partido fue la final, ni una final ganada por W.O., que no
    se aclara.
  - En dobles no se nombra al compañero.
  - No depende de si ocultó sus títulos en el perfil. A definir en la 15.2, con el botón.

---

## Resueltas — 2026-12-31 (Parque Coin)

### ~~OQ-90, en parte~~: Parque Coin — cuándo y a quién se acredita

**Respuesta** (Nico, 2026-12-31, M13), hecho en la 16.2 y documentado en `reglas-parque-coin.md`:

- **Podio de un torneo mensual sin haber jugado**: quien no entró a la cancha en toda la categoría, final incluida, no cobra nada.
- **Jugar un Master**: cobra quien jugó al menos un partido de la categoría.
- **Interparque**: solo las ediciones que empiezan en 2027 o después. El partido ganado se acredita al cargar el resultado.
- **Arranque**: nada se acredita hasta que el organizador toque "Empezar a acreditar".

**Respuesta** (Nico, 2026-12-31, M14), hecho en la 14.1:

- **Podio de un Master sin haber jugado ningún partido**: igual que en el torneo mensual, no cobra nada.
- **Campeón de Interparque**: cobra las 25 al marcarlo en el panel; si se desmarca, se revierten.

Lo que sigue provisorio está en OQ-90.

---

### ~~OQ-49~~: Parque Coin — ¿el campeón de repechaje recibe monedas?

**Respuesta** (Nico, 2026-12-30, M11): sí, 2 además de las de jugar, a cada integrante.

---

### ~~OQ-70~~: Parque Coin — ¿qué se acumula y qué pasa con la participación en los Master?

**Respuesta** (Nico, 2026-12-30, M10 y M11): el podio se suma a jugar en los torneos mensuales (27 en el primer mes), en los
americanos (12 y 7) y en los Master (55 y 25). Jugar un Master da 5, sin racha. Un partido de Interparque ganado por W.O. no da
monedas. Los casos del cálculo (M12, 2026-12-31) están en `reglas-parque-coin.md`; lo que falta, en OQ-90.

---

## Resueltas — 2026-12-31 (americanos e historia del día)

### ~~OQ-69~~: Americanos — ¿cómo se aplica el tope de 3 en el Ranking de 12 meses?

**Respuesta** (Nico, 2026-12-30): en el Ranking de 12 meses cuentan los 3 mejores dentro de la ventana de los últimos 12
meses; en la Carrera, los 3 mejores del año calendario.

**También respondido** (Nico, 2026-12-31): cada americano suma en el Ranking hasta el día en que cumple 12 meses de jugado
(el del 24/3/2027, hasta el 24/3/2028 inclusive), sin depender de que se juegue otro. Y **no cuentan como torneo**: la
columna "Torneos" y el desempate siguen mirando solo los torneos mensuales. Hecho en `lib/circuito/americanoPoints.ts` y
documentado en `reglas-circuito-del-parque.md`, "Americanos". Lo que la regla no dice está en OQ-89.

---

### ~~OQ-88~~: Circuito 2027 — historia del día: lo que la regla no dice

**Respuesta** (Nico, 2026-12-31): se confirman los criterios con los que está hecha, salvo el del rival sin definir.

- **Rival sin definir o compañero "A confirmar"**: el partido **no sale**. Van solo los que tienen los dos jugadores, o las
  dos parejas completas. El panel dice cuántos quedaron afuera y por qué, aparte de los jugados y los W.O. Un día sin ningún
  partido confirmado no se ofrece, y si no queda ninguno el panel lo explica.
- **Partido con día y sin hora**: va al final de la lista, con "Hora a confirmar".
- **Partido ya jugado o con W.O.**: no sale, y el panel dice cuántos quedaron afuera.

Cómo quedó el resto: se ofrecen los días con algún partido confirmado por jugar, también si ya pasaron, y viene elegido hoy o el
próximo; a la misma hora, el orden es el de las categorías en la web y, dentro de cada una, el del cuadro; la ronda del
repechaje se escribe "Repechaje, semifinal"; un cruce que no entra en un renglón ni con la letra más chica (40 px) va en
dos, con los nombres enteros; y la historia de un Master se puede descargar antes de publicarlo.

---

## Resueltas — 2026-12-30 (perfil de jugador)

Respuestas de Nico, hechas en la 14.1 y documentadas en `reglas-perfil-jugador.md`.

### ~~OQ-48~~: ¿Quienes solo jugaron Liga o Interparque también tienen perfil?

**Respuesta**: Sí, todos los jugadores.

---

### ~~OQ-52~~: ¿Ganar el repechaje cuenta como título?

**Respuesta**: No. Se muestra aparte, como "Ganador del repechaje".

---

### ~~OQ-54~~: ¿Un partido abandonado cuenta como jugado?

**Respuesta**: Sí, en el historial, el récord y el cara a cara, marcado "Ret.". Qué pasa con los que no tienen la marca: OQ-91.

---

### ~~OQ-55~~: ¿El podio de la Liga cargado a mano da título a los jugadores?

**Respuesta**: Por ahora no. El título de la Liga sale solo de la final cargada y del plantel del equipo.

---

### ~~OQ-57~~: En un todos contra todos sin final (5 inscriptos), ¿el 2.º cuenta como finalista?

**Respuesta**: Figura como subcampeón, junto a las finales.

---

### ~~OQ-67~~: ¿Qué fecha se muestra en los partidos del Circuito sin día cargado?

**Respuesta**: El mes y el año del torneo (H10).

---

## Resueltas — 2026-12-30 (zonas y súper tie-break)

### ~~OQ-60~~: Circuito 2027 — ¿cuánto vale un súper tie-break cortado por retiro?

**Respuesta** (Nico, 2026-12-30): para el desempate de una zona vale como un set 7-6 a favor de quien siguió
(`lib/circuito/matchTally.ts`). Un marcador ilegible sigue sin contar. El panel todavía no carga retiros.

---

### ~~OQ-61~~: Circuito 2027 — empates de zona

**Respuesta** (Nico, 2026-12-30): después de partidos, sets y games, entre dos define el partido entre ellos; entre tres o más,
en el primero o el segundo puesto, elige el organizador en el panel, y mientras tanto la página dice "Empate, a definir" y no
pasa nadie de ese empate. Vale también para el Mid Master y el Final Master desde 2027. La página, el avance del cuadro, los
puntos y las imágenes del panel usan un solo cálculo (`lib/circuito/zoneTable.ts`); lo elegido se guarda en la migración 033.
Documentado en `reglas-circuito-del-parque.md`, "Zonas y resultados".

---

### ~~OQ-73~~: Circuito 2027 — ¿cómo se carga el resultado de un súper tie-break?

**Respuesta** (Nico, 2026-12-30): siempre 7-6, como hasta ahora. El panel no cambia.

---

## Resueltas — 2026-12-30 (clasificación a los Master)

### ~~OQ-64~~: Circuito 2027 — clasificación a los Master

**Respuesta** (Nico, 2026-12-30): en dobles clasifican los 8 primeros **jugadores** de la Carrera de la categoría y cada
uno elige su pareja; el organizador carga las parejas en el panel. La Carrera suma hasta el último torneo terminado antes
de cada Master. Si un clasificado no puede jugar, el organizador convoca al siguiente de la Carrera (el 9.º). Documentado
en `reglas-circuito-del-parque.md`, "Clasificación a los Master". Lo que falta está en OQ-84.

---

### ~~OQ-74~~: Final Master 2027 — ¿qué categorías tiene?

**Respuesta** (Nico, 2026-12-30): "Todas las que se hayan jugado en el año". Vale para los dos Master de 2027. La
clasificación provisoria ofrece esas y el panel crea los dos Master con ellas (OQ-84).

---

### ~~OQ-75~~: Circuito 2027 — ¿qué pasa si hay empate total en el corte de los 8 de un Master?

**Respuesta** (Nico, 2026-12-30): lo define el organizador. La página lista a todos los empatados con la marca "A definir"
y no da por clasificado a ninguno (`lib/circuito/masterQualifiers.ts`).

---

## Resueltas — 2026-12-29 (Circuito 2027)

### ~~OQ-44~~: Circuito 2027 — ¿la tipografía Archivo es solo para el Circuito y las pantallas nuevas, o para todo el sitio?

**Respuesta** (2026-12-29): sin objeto. "Noche de finales" reemplaza a Archivo y alcanza solo al Circuito (D38).

---

### ~~OQ-45~~: Parque Coin — ¿se acreditan monedas por lo ya jugado?

**Respuesta** (2026-12-29): arranca en cero con el Australia Open 2027 (D52).

---

### ~~OQ-46~~: Parque Coin — ¿cuáles son los precios vigentes de inscripción y cancha?

**Respuesta** (2026-12-29): sin objeto. No hay catálogo: 1 moneda vale $1.000 en cualquier consumo del club (D51).

---

### ~~OQ-47~~: Parque Coin — ¿qué prendas entran en el catálogo y a cuántas monedas?

**Respuesta** (2026-12-29): sin objeto. No hay catálogo (D51).

---

### ~~OQ-50~~: Parque Coin — ¿qué cuenta como actividad para el vencimiento de 12 meses?

**Respuesta** (2026-12-29): sin objeto. Cada moneda vence a los 12 meses de ganada, haya o no actividad (D56).

---

### ~~OQ-51~~: Parque Coin — ¿el podio de Liga acredita a todo el plantel o solo a quienes jugaron?

**Respuesta** (2026-12-29): sin objeto. La Liga no acredita (D53).

---

### ~~OQ-53~~: Parque Coin — ¿el finalista que perdió la final por WO cobra las monedas de finalista?

**Respuesta** (2026-12-29): sí. Solo el W.O. en el primer partido de una categoría quita las monedas; en rondas posteriores no quita nada (D55).

---

## Resueltas — 2026-12-21

### ~~OQ-43~~: Circuito — el rival de un "A confirmar" que avanzó sin jugar, ¿entra al repechaje si pierde su partido siguiente?

**Respuesta** (2026-12-21): sí, se lo trata como bye. Su primer partido es el de la ronda siguiente; si lo pierde entra
al repechaje. Documentado en `reglas-circuito-del-parque.md`, "Inscripto A confirmar".

---

## Resueltas — 2026-12-03

### ~~OQ-V3-03~~: Liga — ¿una serie regular `cancelled` cuenta como terminada para mostrar los equipos del cuadro de la fase final?

**Contexto**: las vistas públicas del cuadro de la fase final no muestran nombres de equipos hasta que la fase regular
está completa (`lib/playoffs/regularPhase.ts`). Una serie regular `cancelled` no contaba como terminada, así que el cuadro
seguía mostrando solo posiciones; `lib/home/enJuego.ts` ya la trataba como terminada.

**Respuesta** (2026-12-03): Sí, cuenta. La fase regular está completa cuando hay series regulares y todas están
`completed`, `walkover` o `cancelled`.

---

## Resueltas — 2026-09-28

### ~~OQ-40~~: ¿Los perdedores de semifinal juegan por el 3.º y 4.º puesto en los playoffs de Liga?

**Contexto**: `product/reglas-liga-invierno.md` (sección "Playoffs") describía cuartos, semifinal y
final, pero no decía explícitamente qué pasa con los perdedores de semifinal. La implementación ya
contemplaba una serie de fase `third_place` (`lib/data/playoffs.ts`,
`components/liga/liga-board.tsx` → `BracketCard`, columna "3er y 4to Puesto" en el cuadro
provisorio) y el modelo de datos ya usaba `series.phase = "third_place"` (ver OQ-19/OQ-35
resueltas), pero esa regla deportiva no estaba escrita en el archivo canónico de reglas.

**Respuesta** (2026-09-28): Confirmado por el club — se juega 3.º y 4.º puesto en la Liga de
Invierno/Verano. Agregado a `product/reglas-liga-invierno.md` §Playoffs y a la sección "Fase final"
de `app/ligas-invierno-verano/reglamento/page.tsx`.

---

## Resueltas — 2026-09-27

### ~~OQ-LI-01~~: ¿Los sponsors de Liga son por edición/torneo o globales del club?

**Resuelto**: Son **por edición**. Se cargan desde `/panel-liga` para un torneo
concreto y el carrusel de la edición activa muestra solo sus sponsors.

### ~~OQ-39~~: Circuito — ubicación de los cabezas de serie en el cuadro (8+)

**Respuesta** (2026-09-27): como en el tenis profesional — el 1 arriba de todo, el 2 abajo de
todo, los primeros 8 seeds en lados contrarios, y los byes se enfrentan a los mejores seeds.
Detalle (líneas fijas, sin sorteo) en `reglas-circuito-del-parque.md`, "Ubicación en el cuadro".
Antes el motor ponía los byes en orden de seed uno al lado del otro y el 1 y el 2 se cruzaban
en la 2ª ronda.

---

### ~~OQ-IP-01~~: ¿Cuál es el criterio de desempate en la tabla de Interparque?

**Respuesta** (2026-09-27): Menos partidos jugados (a igualdad de puntos queda arriba quien jugó menos). Documentado en `reglas-interparque.md`.

---

### ~~OQ-IP-02~~: ¿Qué pasa con un jugador ausente en Interparque?

**Respuesta** (2026-09-27): El ausente pierde por walkover, registrado como 6-0 6-0 para el rival. Documentado en `reglas-interparque.md`.

---

### ~~OQ-03b~~: ¿Qué pasa si sigue el empate después de todos los criterios H2H?

**Respuesta** (2026-09-27): Sorteo. Documentado en `reglas-liga-invierno.md`.

---

### ~~OQ-59~~: ¿Hay WO en el Mid Master y en el Final Master, y qué son los 6-0 6-0 cargados?

**Respuesta** (2026-12-26, D37): sí hay WO. De los 55 partidos con 6-0 6-0 de producción, 47 fueron WO y 8 se jugaron.
Se marcan con `mid_master_matches.is_walkover` (migración 025), sin cambiar marcador, ganador ni estado: las tablas y
clasificados publicados no cambian. No hay ninguna regla escrita que trate distinto un WO en posiciones o desempates.
Documentado en `reglas-mid-master.md`.

---

### ~~OQ-08~~: ¿Qué pasa si un resultado cargado necesita convertirse en WO general?

**Respuesta** (2026-09-27): El WO general transforma todo en 6-0 6-0: las 3 canchas se reemplazan por 6-0 6-0 a favor del presente. Documentado en `reglas-liga-invierno.md`.

---

### ~~OQ-11~~: ¿Cuál es el dominio actual del club?

**Respuesta** (2026-09-27): `www.parquetenisclub.com.ar` (dominio que sale desde `main`). Configurado en `lib/site.ts`.

---

### ~~OQ-37~~: Circuito — desempate dentro de una zona (round robin)

**Respuesta** (2026-09-27): 1) Partidos ganados, 2) diferencia de sets, 3) diferencia de games, 4) partido entre ellos. Documentado en `reglas-circuito-del-parque.md`.

---

### ~~OQ-38~~: Circuito — desempate del ranking anual (y del corte de la Final Master)

**Respuesta** (2026-09-27): 1) Menos torneos jugados, 2) más torneos ganados (1er puesto). Documentado en `reglas-circuito-del-parque.md`.

---

## Resueltas — Liga Multi-Temporada

### ~~OQ-19~~: Edición cerrada — ¿tabla+cuadro+campeón o sólo cuadro+campeón?

**Respuesta** (2026-09-07): Tabla final + cuadro de playoffs + campeón. Solo se oculta el fixture
fecha por fecha (partidos de fase regular). Implementado en Sprint L3
(`components/liga/ClosedSeasonView.tsx`).

**Actualización** (2026-09-09): El organizador cambió de decisión. En una edición `finished` ahora
se muestra **solo el podio por categoría** (campeón, subcampeón, tercer puesto) — ni tabla final ni
cuadro de playoffs completo. `getPodiumForCategory` (`lib/data/playoffs.ts`) deriva el podio de las
series `final` y `third_place`; `ClosedSeasonView` renderiza `PodiumBanner` en vez de
`StandingsTable`/`PlayoffBracket`.

---

### ~~OQ-20~~: ¿Cierre por torneo o por categoría?

**Respuesta** (2026-09-07): Por torneo completo — `tournaments.status` (no se agrega
`categories.status`). Todas las categorías de una edición cierran juntas.

---

### ~~OQ-21~~: Vista "Próximamente" — ¿elige categoría o pantalla única?

**Respuesta** (2026-09-07): Pantalla única (logo + "Próximamente" + reloj de arena animado).
No hay selector de categoría porque todavía no existen categorías/equipos cargados para esa
edición. Implementado en Sprint L5 (`components/liga/ComingSoonView.tsx`).

---

### ~~OQ-35~~: Formato de las planillas de ediciones anteriores

**Respuesta** (2026-09-09): El organizador pasó las posiciones finales (campeón/subcampeón/tercer
puesto por categoría) por chat, no hay planillas partido a partido digitalizadas. Como la vista de
edición cerrada ahora solo muestra podio (ver actualización de OQ-19), esto alcanza — no hace falta
reconstruir fixture ni resultados de cancha (se descarta el "Camino A" del plan original).

Cargado en `supabase/seeds/003_liga_historica_podios.sql` como `categories.manual_champion_name` /
`manual_runner_up_name` / `manual_third_place_name` (fallback — Sprint L7):
- Liga de Invierno 2025, Liga de Verano 2025/2026: creadas sin categorías todavía, se cargan por
  primera vez con este seed.
- Liga de Verano 2024/2025: no existía como torneo en el selector multi-temporada; se crea con este
  seed (`season = 2024`, `status = 'finished'`). En Damas B, Caballeros A y Caballeros B había un
  4° puesto en la planilla original que no se carga (la vista pública es solo top 3).
- Liga de Invierno 2026: ya tenía categorías con fixture real (torneo activo durante la temporada).
  El podio manual es solo respaldo — `getPodiumForCategory` siempre prioriza la serie "final"/
  "third_place" digitalizada si existe. Se marcó `status = 'finished'` (el organizador confirmó que
  ya se jugaron todas las finales).

---

## Resueltas — Circuito del Parque

Relevadas con el organizador el 2026-09-07 (cuestionario C0, `plan-liga-multitemporada-y-circuito.md` §10).
Volcadas en `reglas-circuito-del-parque.md` (canónico).

### ~~OQ-23~~: Lista definitiva de categorías 2026 (+ draw_size/tipo)

**Respuesta**: 13 categorías (eran 14; ver nota 2026-11-05) — Single: Caballeros Primera/Intermedia/Segunda/Tercera/+50, Damas
Primera/Segunda. Dobles: Caballeros Primera/Intermedia/Segunda, Damas Primera/Segunda, Doble Mixto
Intermedia. `draw_size` no es fijo (varía mes a mes según inscriptos); mínimo 4 inscriptos
para que la categoría se juegue ese mes.

**Nota 2026-11-05**: Mixto Intermedia y Mixto Segunda se unificaron en "Doble Mixto Intermedia"
por decisión del organizador. Monte Carlo y Roland Garros conservan los puntos de la planilla.

---

### ~~OQ-27~~: Reparto de byes / formato según cantidad de inscriptos (núcleo del motor)

**Respuesta**: N=4 round robin+final; N=5 round robin puro sin final (campeón=1° de zona);
N=6-7 dos zonas→semis→final (sin 3er puesto); N≥8 eliminación simple con byes a potencia de 2
(mejor ranking), perdedores de 1ª ronda a repechaje aparte. Detalle completo en
`reglas-circuito-del-parque.md`.

---

### ~~OQ-26~~: Seeding

**Respuesta**: Ranking vigente del circuito (año en curso). Si no hay ranking del año en curso
aún, usa el ranking final del año anterior. Excepción única: primer torneo de 2026 (sin ranking
formal previo) → lo arma la coordinadora a mano.

---

### ~~OQ-28~~: Repechaje — quiénes entran y formato

**Respuesta**: Solo perdedores de 1ª ronda (solo aplica con eliminación simple, 8+). Eliminación
directa, byes con mismo criterio que el cuadro principal. Campeón propio, no reingresa al cuadro
principal.

---

### ~~OQ-29~~: Formato de partido del circuito mensual

**Respuesta**: Mejor de 3 sets. Tercer set = supertiebreak registrado como `7-6` fijo, **excepto
en la final** de cada categoría, que juega el tercer set completo con score real.

---

### ~~OQ-30~~: ¿Hay walkover en el circuito mensual?

**Respuesta**: Sí. Se registra `6-0 6-0` (igual que Liga/Mid Master). El ganador por WO recibe
los mismos puntos de ranking que una victoria jugada.

---

### ~~OQ-31~~: ¿Ganar el repechaje da puntos? ¿Qué escala de puntos por instancia?

**Respuesta**: El repechaje **no otorga puntos**. Escala por instancia (dos tablas, ver OQ-anexo
Grand Slam): Campeón / Subcampeón / Semifinal / Cuartos / Octavos / 16vos o más.

---

### ~~OQ-32~~: Ranking — ¿suma todo o mejores N?

**Respuesta**: Suma **todos** los torneos jugados en el año. No se descartan resultados.

---

### ~~OQ-33~~: ¿Mínimo de torneos para ranking / Final Master?

**Respuesta**: No hay mínimo.

---

### ~~OQ-34~~: Cupos por categoría a Final Master

**Respuesta**: 8 clasificados por categoría (los mejores del ranking anual).

---

### ~~OQ-22~~: ¿Mid Master conserva nombre? ¿Sus resultados puntúan al ranking anual?

**Respuesta**: Conserva el nombre "Mid Master". Ni Mid Master ni Final Master suman puntos al
ranking anual del circuito mensual — son independientes.

---

### ~~OQ (nueva — meses Grand Slam)~~: ¿Qué torneos del año son "Grand Slam" (escala de puntos mayor)?

**Respuesta**: Enero, Mayo, Julio, Septiembre. El resto de los meses usan la escala "normal".
Ver tabla completa de puntos en `reglas-circuito-del-parque.md`.

---

### ~~OQ (nueva — Challonge scores_csv)~~: ¿Challonge expone detalle set por set?

**Respuesta** (2026-09-09, Sprint C7): quedó sin objeto — `scripts/import-challonge.ts` no
reconstruye el cuadro de cada torneo histórico (arriesgaba forzar datos de Challonge a una
estructura de rondas que puede no coincidir con el motor nuevo). En cambio usa el `final_rank`
que ya calcula Challonge para derivar directo la instancia de cada participante y volcarla a
`circuito_ranking_points`. Al no reconstruir el cuadro, no hace falta `scores_csv` ni un
desempate por diferencia de games para los datos importados.

---

### ~~OQ-42~~: Final Master — ¿formato de partido y orden de las parejas de dobles?

**Respuesta (2026-11-18)**: (1) En dobles, el ranking de la pareja es la **suma de los puntos
anuales** de sus dos jugadores en la categoría. (2) El formato de partido es el mismo del Mid
Master: super tie-break registrado 7-6 como tercer set en zonas y semifinales; final a 3 sets
completos. (3) **Desempate en dobles (confirmado 2026-11-18)**: a igual suma de puntos queda arriba
la pareja cuyo mejor jugador está mejor ubicado en el ranking anual individual; si sigue el empate,
orden de carga. Volcado en `reglas-circuito-del-parque.md` (sección "Final Master — decisiones del organizador").

---

### ~~OQ-25~~: ¿Prefijo `circuito_` nuevo o extender `mid_master_`?

**Respuesta** (2026-09-07): Prefijo nuevo `circuito_`, tablas tipadas en `lib/supabase/types.ts`
desde que se crean (no repetir el patrón `any` de `mid_master_*`). Decisión técnica, no una regla
deportiva — documentada en ADR-005 (Sprint C1.5).

---

### ~~OQ-36~~: Circuito — formato 6-7 inscriptos, ¿cómo se arman las 2 zonas?

**Respuesta** (2026-09-09): Mismo criterio de ranking vigente que las byes de 8+, repartido en
serpentina (1° → Zona A, 2°-3° → Zona B, 4°-5° → Zona A, 6°-7° → Zona B) para equilibrar el nivel
de cada zona. Confirma el default que ya estaba implementado en
`lib/circuito/generateBracket.ts` (`splitIntoTwoZones`). Volcado en
`reglas-circuito-del-parque.md` (sección "Seeding").

---

## Resueltas — Mid Master

### ~~MM-01~~: ¿Cuántos sets gana un partido?

**Respuesta**: Al mejor de 3 sets. El tercero es supertiebreak, salvo en la **final** que se juega a 3 sets completos.

---

### ~~MM-02~~: ¿Cómo se anota el tercer set?

**Respuesta**: Siempre como `7-6`, igual que Liga de Invierno.

---

### ~~MM-03~~: ¿Cuáles son los criterios de desempate dentro de una zona?

**Respuesta**:
```
1. Partidos ganados (wins)
2. Diferencia de sets (sets_diff)
3. Diferencia de games (games_diff)
4. Enfrentamiento directo H2H
```

---

### ~~MM-04~~: ¿Hay walkover?

**Respuesta**: No. El Mid Master no contempla walkover. **Reemplazada** el 2026-12-26 por D37 (ver OQ-59): sí hay WO.

---

### ~~MM-05~~: ¿Se necesita página pública de jugador individual?

**Respuesta**: No. Solo existe la página de categoría con zonas y bracket.

**Revertida** (2026-12-23, decisión D1 de `investigacion-circuito-2027.md`): sí habrá perfil público de jugador. Ver
`reglas-perfil-jugador.md`. Todavía no está implementado.

---

## Resueltas

### ~~OQ-01~~: ¿Cuál categoría tiene 5 equipos?

**Respuesta**: **Mixto B** tiene 5 equipos. El resto de las categorías tienen 6.

---

### ~~OQ-02~~: ¿Cómo se maneja el bye en la categoría de 5 equipos (Mixto B)?

**Respuesta** (2026-11-29, decisión del dueño): con cantidad impar de equipos, un equipo queda libre en cada fecha, rotando. El libre no tiene serie esa fecha y no suma partido jugado. El generador de fixture del panel (`/panel-liga?seccion=fixture`) muestra quién queda libre en cada fecha antes de confirmar. Mostrar el libre en el fixture público no se implementó.

---

### ~~OQ-03~~: ¿Cómo funciona el desempate por enfrentamiento directo?

**Respuesta**: Se arma una mini-tabla solo con los equipos empatados, usando únicamente los resultados de los partidos entre ellos. Criterios dentro de la mini-tabla:

```
5a. Puntos en enfrentamientos directos
5b. Diferencia de canchas en enfrentamientos directos
5c. Diferencia de sets en enfrentamientos directos
5d. Diferencia de games en enfrentamientos directos
```

Para 2 equipos: se comparan las 2 series entre ellos (ida y vuelta).
Para 3 o más: mini-tabla entre el subconjunto completo.

**Nota de implementación**: Se agregó "puntos" como primer criterio H2H (Sprint 6b) — es el criterio estándar de mini-tabla que permite ordenar cuando un equipo ganó más series directas. Los criterios de diferencias (5b–5d) aplican cuando los puntos H2H están empatados.

**Residual**: ver OQ-03b para el caso de empate aun después de 5d.

---

### ~~OQ-04~~: ¿El score del tercer set puede ser distinto de "7-6"?

**Respuesta**: No. El tercer set **siempre se registra como `7-6`**, independientemente del resultado real del supertiebreak. `parseScore` debe aceptar y esperar ese valor fijo para el tercer set.

---

### ~~OQ-05~~: ¿Puede haber WO de cancha en más de una cancha de la misma serie?

**Respuesta**: No. El WO de cancha es siempre de **exactamente 1 cancha**. Un equipo no puede presentar solo 1 cancha con jugadores — el mínimo es 2.

| Canchas con jugadores | Canchas en WO | Clasificación |
|-----------------------|---------------|---------------|
| 3 | 0 | Serie normal |
| 2 | 1 | WO de cancha individual |
| 1 | 2 | WO general |
| 0 | 3 | WO general |

---

### ~~OQ-07~~: ¿Los playoffs son por categoría o cruzados?

**Respuesta**: Cada categoría tiene sus **propios playoffs independientes**. No hay final general entre categorías.

---

### ~~OQ-16~~: ¿`standings_snapshot` necesita historial o solo el estado actual?

**Respuesta**: Solo el **estado actual**. No se necesita historial por fecha. El snapshot siempre refleja la tabla vigente y se sobreescribe en cada recálculo.

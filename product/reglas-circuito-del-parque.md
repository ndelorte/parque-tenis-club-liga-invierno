# Reglas — Circuito del Parque

> Torneos mensuales por categoría (ex "Mid Master" ampliado). Completamente independiente de
> Liga de Invierno. Mid Master y Final Master son **torneos especiales** dentro del Circuito,
> con reglas propias (ver `reglas-mid-master.md`) — no comparten ranking con los torneos mensuales.
>
> Fuente de verdad para toda lógica deportiva del módulo Circuito del Parque. Relevado con el
> organizador el 2026-09-07, respondiendo el cuestionario de `plan-liga-multitemporada-y-circuito.md` §10.
> Alimenta la `CircuitoFormatSpec` (tipo declarativo, `plan-liga-multitemporada-y-circuito.md` §4.5)
> que consume el motor de cuadros (`lib/circuito/generateBracket.ts`, Sprint C4).

---

## Categorías 2026

13 categorías. El `draw_size` (cantidad de inscriptos) **no es fijo**: varía mes a mes según
quién se anota. Mínimo **4 inscriptos** para que una categoría se juegue ese mes — con menos, la
categoría no se disputa ese mes.

| Categoría | Tipo |
|---|---|
| Caballeros Primera | Single |
| Caballeros Intermedia | Single |
| Caballeros Segunda | Single |
| Caballeros Tercera | Single |
| Caballeros +50 | Single |
| Damas Primera | Single |
| Damas Segunda | Single |
| Caballeros Primera | Dobles |
| Caballeros Intermedia | Dobles |
| Caballeros Segunda | Dobles |
| Damas Primera | Dobles |
| Damas Segunda | Dobles |
| Doble Mixto Intermedia | Dobles |

> **2026-11-05**: el ranking mixto se unificó en una sola categoría, **Doble Mixto Intermedia**
> (slug `mixto-intermedia-dobles`), por decisión del organizador. "Mixto Segunda" se eliminó. En
> Monte Carlo y Roland Garros se conservan los puntos de la planilla (cargados en Mixto
> Intermedia); las categorías Mixto Segunda importadas de Challonge se borraron con sus partidos.

Todas las categorías comparten la misma `CircuitoFormatSpec` (formato según inscriptos, seeding,
repechaje, puntaje) — no hay reglas diferenciadas por categoría.

---

## Formato del torneo según cantidad de inscriptos

El armado del cuadro **cambia según N** (cantidad de inscriptos ese mes). Esto es la
`drawRules` de la `CircuitoFormatSpec` — dato, no lógica hardcodeada.

| Inscriptos (N) | Formato | Detalle |
|---|---|---|
| < 4 | No se juega | Categoría no se disputa ese mes |
| **4** | Round robin + final | Zona única, todos contra todos. Los 2 primeros juegan la final. |
| **5** | Round robin puro | Zona única, todos contra todos. **Sin final**: el campeón es el 1° de la tabla de posiciones. El 2° es subcampeón a todos los efectos (incluido el puntaje). |
| **6–7** | Grupos + llave | Dos zonas. Los 2 primeros de cada zona pasan a semifinal. Hay **final** (ganadores de semifinal). **No hay partido de tercer puesto.** |
| **8+** | Eliminación simple | Se completan byes hasta la potencia de 2 más cercana. Los perdedores de **1ª ronda** pasan a un cuadro de **repechaje** aparte (ver abajo). |

---

## Seeding (cabezas de serie y reparto de byes)

> Hasta 2026. Desde 2027 cambia de dónde salen: ver "Preclasificados desde 2027". La ubicación en el cuadro es la misma.

- **Fuente**: el **ranking vigente del circuito** (acumulado del año en curso hasta ese momento).
  Los mejores ubicados reciben los byes cuando hace falta completar potencia de 2 (formato 8+).
- **Sin ranking del año en curso todavía** (primeros torneos de años futuros, antes de que haya
  resultados de ese año): se usa el **ranking final del año anterior**.
- **Excepción única — primer torneo de 2026**: al ser el primer año en que el sistema calcula
  ranking formal (aunque el circuito ya existía por Challonge, sin ranking anual sistematizado),
  no hay ranking previo disponible. Ese primer torneo, los cabezas de serie los define
  **manualmente la coordinadora**.
- **Dobles**: la pareja toma la posición en el ranking de su **mejor jugador** (respuesta del
  organizador, 2026-09-27). Quien no tiene puntos en el ranking entra sin seed, después de los
  sembrados.
- **Cuándo se asigna**: al generar el cuadro, desde el ranking anual de esa categoría en ese
  momento (con su desempate: menos torneos jugados, más torneos ganados).
- **Ubicación en el cuadro (formato 8+, y repechaje)**: como en el tenis profesional, los
  cabezas de serie se reparten en lados contrarios para que los mejores se crucen lo más tarde
  posible — **el 1 arriba de todo, el 2 abajo de todo**, el 3 y el 4 en mitades distintas
  (recién pueden cruzarse con el 1 o el 2 en semifinal), del 5 al 8 uno en cada cuarto. Los
  **byes se enfrentan a los mejores seeds**: los mejores preclasificados pasan la 1ª ronda sin
  jugar. Respuesta del organizador (2026-09-27).
  - A diferencia del tenis profesional, las líneas del 3-4 y del 5-8 **no se sortean**: son
    fijas (orden clásico de cuadro: con 8 lugares 1-8, 4-5, 3-6, 2-7 de arriba abajo), así el
    mismo listado de inscriptos genera siempre el mismo cuadro. Del 9 en adelante se sigue el
    mismo orden según el ranking.
- **Desempate dentro de una zona** (formatos 4, 5 y 6-7) — respuesta a OQ-37 (2026-09-27):
  1. Partidos ganados. 2. Diferencia de sets. 3. Diferencia de games. 4. Partido entre ellos.
- **Armado de las 2 zonas (formato 6-7 inscriptos)**: mismo criterio de ranking que las byes,
  repartido en **serpentina** para equilibrar el nivel de cada zona — 1° al ranking → Zona A, 2° y
  3° → Zona B, 4° y 5° → Zona A, 6° (y 7° si lo hay) → Zona B.

---

## Repechaje

Solo existe cuando el formato es **eliminación simple** (8+ inscriptos).

- **Elegibles**: quien pierde **su primer partido**, sea en la 1ª ronda o, si arrancó con bye,
  en la 2ª. Quien ya ganó su primer partido y después pierde no entra.
- **Estructura**: eliminación directa (cuadro propio, separado del principal), entre todos los
  elegibles. Si no son potencia de 2 (ej. 6), se completan byes con el **mismo criterio de
  seeding** que el cuadro principal (los mejores sembrados pasan sin jugar).
- **Cuándo se arma**: se va llenando a medida que se cargan resultados del principal (cada
  perdedor ocupa el lugar del partido donde perdió); cuando ya se jugaron todos los primeros
  partidos, queda como un cuadro del tamaño justo. Si ya se jugó un partido del repechaje, su
  forma no cambia.
- **Mover participantes**: el organizador puede intercambiar de lugar a dos participantes (del
  principal o del repechaje) hasta que se juegue el primer partido de ese cuadro.
- **Campeón de repechaje**: es un resultado aparte. **No reingresa** al cuadro principal.
- **Puntos**: ganar el repechaje **no otorga puntos de ranking**. Su función es exclusivamente
  garantizar que todo participante juegue como mínimo 2 partidos (los formatos de zona ya lo
  garantizan por diseño; la eliminación simple sin repechaje no lo garantizaría para los
  perdedores de 1ª ronda).

---

## Formato de partido

- Al mejor de 3 sets.
- El tercer set es **supertiebreak** y se registra siempre como **`7-6`** (igual que Liga de
  Invierno y Mid Master) — **excepto en la final** de cada categoría, donde el tercer set se
  juega **completo** y se registra con el **score real**.
- **Walkover**: existe. Se registra como **`6-0 6-0`** (mismo criterio que Liga/Mid Master). El
  ganador por WO recibe **los mismos puntos de ranking** que si hubiera ganado jugando. Desde 2027 cambia (ver "Ranking
  y Carrera").

---

## Puntos y ranking

### Tipo de torneo: Grand Slam vs. normal

Los torneos de **enero, mayo, julio y septiembre** son "**Grand Slam**" (fechas fijas del
calendario, mismas para todas las categorías). El resto de los meses son torneos "**normales**".
Cada tipo tiene su propia escala de puntos.

| Instancia | Grand Slam | Normal |
|---|---|---|
| Campeón | 2000 | 1000 |
| Subcampeón | 1300 | 650 |
| Semifinal | 800 | 400 |
| Cuartos | 400 | 200 |
| Octavos | 200 | 100 |
| 16vos o más | 100 | 50 |
| Repechaje (cualquier resultado) | 0 | 0 |

### Cómo se traduce la tabla según el formato jugado ese mes

Los formatos de zona (4, 5, 6–7 inscriptos) no tienen instancias de cuartos/octavos — se
comprimen así:

| Inscriptos | Campeón | Subcampeón | Semifinal | Resto |
|---|---|---|---|---|
| 4 | 1° de la final | 2° de la final | — | Los 2 que no llegan a la final → **16vos o más** |
| 5 | 1° de la zona | 2° de la zona | — | 3°, 4°, 5° de la zona → **16vos o más** |
| 6–7 | Ganador de la final | Perdedor de la final | Los 2 perdedores de semifinal | Los que no llegan a semifinal → **16vos o más** |
| 8+ | Ganador del cuadro | Perdedor de la final | Perdedores de semifinal | Cuartos / Octavos / 16vos según instancia real alcanzada |

### Acumulado anual

- El ranking anual **suma los puntos de TODOS los torneos jugados en el año** (no se descartan
  los peores resultados — no hay esquema "mejores N").
- **No hay mínimo de torneos jugados** para figurar en el ranking ni para clasificar a la Final
  Master.
- **Desempate** (a igualdad de puntos, también para el corte de 8 de la Final Master) — respuesta
  a OQ-38 (2026-09-27):
  1. **Menos torneos jugados** en el año (mismos puntos con menos torneos = mejor promedio).
  2. **Más torneos ganados** (1er puesto) en el año.

### Puntos en vivo — China Open y Paris Open 2026 (excepción)

- **Solo** en las ediciones `circuito-2026-10` (China Open, octubre 2026; le falta la final de
  Damas Segunda dobles) y `circuito-2026-11` (Paris Open, noviembre 2026; en juego), y
  durante todo el torneo: cada jugador suma **ya** los puntos de la instancia que tiene
  asegurada, sin esperar a quedar eliminado. Quien gana un partido (o pasa por bye) suma los
  puntos de la ronda a la que llegó; nunca se resta.
- Las demás ediciones (incluido el US Open, ya terminado, y las próximas) siguen con la regla normal: se suman los
  puntos al quedar eliminado o salir campeón.
- No hay que revertir nada al terminar: la instancia asegurada nunca supera la instancia final,
  así que al finalizar el torneo el modo en vivo y la regla normal dan los mismos puntos.
- Los clasificados al Final Master los **propone el organizador** mirando el ranking del 15/11
  (puede convocar al 9.º si alguno de los 8 primeros no puede jugar).
- El campo `status` de `circuito_editions` **no** se usa para decidir esto, porque no se
  actualiza solo: la lista de slugs es explícita en el código.
- Implementación: `lib/circuito/livePoints.ts` (slugs) y la opción `live` de
  `lib/circuito/calculateRankingPoints.ts`. Para recalcular los partidos ya cargados:
  `npm run recalc:ranking-en-vivo -- --apply`.

---

## Mid Master y Final Master (torneos especiales)

- **Mid Master conserva su nombre** dentro del Circuito del Parque — es un "torneo especial",
  no un torneo mensual más. Sus reglas propias siguen en `reglas-mid-master.md`.
- **Los resultados de Mid Master y Final Master NO suman al ranking anual del circuito mensual.**
  Son eventos independientes con su propio prestigio, sin mezclar escalas de puntos.
- **Final Master**: clasifican los **8 mejores** del ranking anual, por categoría.

### Final Master — decisiones del organizador (2026-11-18)

- **Categorías (10, solo 2026)**: Single Caballeros Primera, Intermedia, Segunda, Tercera y +50; Single Damas
  Segunda; Doble Caballeros Primera y Segunda; Doble Damas Segunda; Doble Mixto Intermedia.
- **Carga**: hasta **8** jugadores (o parejas) por categoría, cargados a mano en el panel. Se puede
  publicar con categorías de **6 o 7** (con 7, zonas de 4 y 3; con 6, dos de 3). Una categoría sin
  inscriptos no se publica.
- **Orden**: por ranking anual del circuito en esa categoría. Sin ranking → orden de carga (van
  después de los que tienen puntos). En dobles, la pareja se ordena por la **suma** de los puntos
  de sus dos jugadores (confirmado, OQ-42). **Desempate en dobles (CONFIRMADO por el organizador,
  2026-11-18)**: a igual suma de puntos queda arriba la pareja cuyo mejor jugador está mejor
  ubicado en el ranking anual individual de la categoría; si sigue el empate, orden de carga.
- **Compañero a confirmar (dobles)**: se puede cargar una pareja con el compañero "A confirmar" y
  elegirlo (o cambiarlo) después desde el panel. Se pueden armar los cuadros aunque haya parejas
  pendientes: la pareja pendiente se ordena con los puntos del jugador que está cargado. Después
  del sorteo solo se puede completar una pareja pendiente (aunque haya partidos jugados) y NO se
  re-sortea: el puesto y la zona quedan como estaban. Cambiar un compañero ya cargado sigue
  exigiendo deshacer los cuadros (solo si no hay partidos jugados).
- **Zonas en serpentina**: A = 1°, 4°, 5°, 8° · B = 2°, 3°, 6°, 7°. Todos contra todos en cada
  zona, semifinales cruzadas (1° A–2° B, 1° B–2° A) y final.
- **Formato de partido**: el mismo del Mid Master (confirmado, OQ-42): super tie-break registrado
  7-6 como tercer set en zonas y semifinales; final a 3 sets completos.
- **Publicación manual**: el torneo se arma como borrador y recién aparece en la web pública con el
  botón "Publicar torneo". Se puede cargar fecha y hora de cada partido.

---

## Temporada 2027 (decidido, implementación en curso)

Decisiones D42–D49 de `investigacion-circuito-2027.md` (2026-12-29). El sorteo, el avance del cuadro y los puntos usan las
reglas de esta sección, solo para los torneos de 2027 en adelante. Dónde está cada una, con sus tests:

| Regla | Archivo en `lib/circuito/` |
|---|---|
| Categorías por temporada y su orden (en uso: una edición de 2027 nace con las 18) | `fixedCategories.ts` |
| Calendario 2027 | `calendar2027.ts` |
| Posiciones de zona (página, avance del cuadro, puntos e imágenes), W.O., retiro y súper tie-break | `zoneTable.ts`, `matchTally.ts` |
| Empates de zona que elige el organizador | `zoneTies.ts` |
| Ronda de una categoría, resaltado y lista compacta | `categoryRound.ts` |
| Partidos destacados | `featuredMatches.ts` |
| Los 8 de cada Master desde la Carrera | `masterQualifiers.ts` |
| Categorías y convocados de los Master en el panel | `../final-master/playedCategories.ts`, `../final-master/callUps.ts` |
| Puntos de un torneo, también en vivo: los que se guardan y los del Ranking y la Carrera | `tournamentLivePoints.ts` |
| Preclasificados y puesto compartido | `drawSeeding.ts` |
| Ranking de 12 meses, y Carrera con puntos en vivo | `ranking12Months.ts` |

Lo que esta sección no nombra no cambia. Lo no decidido está en `open-questions.md` (desde OQ-60).

### Categorías 2027 (18), en orden fijo por nivel (D42)

| Modalidad | Niveles |
|---|---|
| Single Caballeros | Primera, Intermedia, Segunda, Tercera |
| Single Caballeros +50 | Primera, Segunda |
| Single Damas | Primera, Intermedia, Segunda |
| Doble Caballeros | Primera, Intermedia, Segunda |
| Doble Damas | Primera, Intermedia, Segunda |
| Doble Mixto | Primera, Intermedia, Segunda |

El orden entre modalidades es el que ya usa `lib/circuito/fixedCategories.ts`.

### Calendario 2027 (D42)

| Mes | Torneo |
|---|---|
| Enero | Australia Open (Grand Slam) |
| Febrero | Argentina Open |
| Marzo | Miami Open |
| Abril | Monte Carlo |
| Mayo | Roland Garros (Grand Slam) |
| Junio | Halle Open |
| Julio | Mid Master y Wimbledon (Grand Slam) |
| Agosto | Cincinnati Open |
| Septiembre | US Open (Grand Slam) |
| Octubre | China Open |
| Noviembre | Paris Open |
| Diciembre | Belgrado Open y Final Master |

Grand Slam = puntos dobles.

### Ranking y Carrera (D43)

- **Ranking**: puntos de los últimos 12 meses, con defensa de puntos. Define los preclasificados.
- **Carrera**: puntos desde enero; arranca de cero cada año. Los **8 primeros de la Carrera** de cada categoría
  clasifican al Mid Master y al Final Master.

Regla del Ranking y de los puntos en vivo (respuestas de Nico a OQ-63, 2026-12-30). La usan la página "Ranking y
Carrera", los puntos que se guardan y el sorteo; la clasificación provisoria del Final Master usa la Carrera:

- **Ventana**: los últimos 12 meses. "El mismo torneo" es el del **mismo mes**.
- **Defensa de puntos**: los puntos del año anterior salen cuando **empieza** el torneo del mismo mes, con el cuadro
  sorteado (estilo ATP en vivo).
- **Torneo o categoría que no se juega** al año siguiente: los puntos caen igual al cumplirse los 12 meses.
- **Puntos en vivo, en el Ranking y en la Carrera**: un jugador suma recién cuando jugó su primer partido. Si lo perdió,
  suma los puntos de primera ronda; si lo ganó, los de segunda; y así al ganar cada partido. Motivo: que un inscripto que
  no se presenta no reciba puntos que después haya que quitarle. Los torneos de 2026 conservan la regla con la que se
  jugaron.
- **Pase libre**: quien pasa sin jugar no suma en vivo hasta jugar un partido. Si pierde el primero que juega, suma los
  puntos de la ronda a la que llegó.
- **W.O. en el primer partido**: quien no se presenta **no suma nada**, tampoco al terminar. Quien lo gana no suma en vivo
  hasta jugar un partido; al terminar recibe los puntos de la ronda a la que llegó. Quien ya jugó y después pierde por
  W.O. conserva los de la ronda a la que llegó. Es W.O. solo el marcado como tal, nunca un 6-0 6-0.
- **No jugar ningún partido** (por ejemplo, ganar el primero por W.O. y perder el siguiente también por W.O.): no suma nada,
  tampoco al terminar. En una zona, donde no se guarda qué partido fue el primero, suma quien jugó al menos uno; ganar
  alguno por W.O. sin haber jugado no alcanza (Nico, 2026-12-30).
- **Zonas**: con 4, 6 o 7 inscriptos se suma en vivo desde las semifinales o la final: quien llega ya tiene los puntos de
  esa ronda, y quien queda eliminado en la zona suma los suyos en ese mismo momento (Nico, 2026-12-30). Durante la zona no
  suma nadie. Con 5, que es solo la zona, los puntos entran al terminar.
- **Desempate**: el vigente (menos torneos jugados, después más torneos ganados), contado dentro de los 12 meses. Si sigue
  el empate, **comparten puesto**.
- **+50**: los puntos de "Caballeros +50" de 2026 cuentan en **+50 Primera** hasta caer. +50 Segunda y las categorías
  nuevas arrancan de cero.
- **Ascensos**: los puntos de la categoría vieja siguen en el Ranking de esa categoría hasta caer.
- **Sin definir**: OQ-63 (cuándo empieza y termina cada categoría) y OQ-86 (confirmar un "A confirmar"). Los americanos vencen
  por día: ver "Americanos (D49)".

### Preclasificados desde 2027

- **De dónde salen**: del Ranking de 12 meses **tal como está justo antes del sorteo**. Los puntos del mismo mes del año
  anterior todavía cuentan: salen recién con el cuadro sorteado.
- **Rehacer el sorteo** (agregar, quitar o confirmar una inscripción con el cuadro armado) usa el mismo Ranking y da el
  mismo orden que la primera vez. Se guarda en `circuito_draw_rankings` (migración 032).
- **Puesto compartido**: si cambia quién es preclasificado o en qué orden, **el organizador elige quién va antes** y sin esa
  elección no se sortea. No se pregunta si el empate está después de los 8 o si de los empatados se anotó uno solo.
  Lo elegido vale para los sorteos siguientes de esa categoría; si aparece alguien nuevo en ese puesto, se pregunta de nuevo.
- **Dobles**: la pareja toma la posición de su mejor jugador; dos parejas pueden compartir puesto.
- **Nadie de la categoría tiene puntos en los 12 meses**: los preclasificados los elige el organizador. Es opcional: sin
  elegir, se sortean todos.
- **Si no se puede leer el Ranking, no se sortea** y el panel lo dice. En ningún caso se pierde el cuadro que había.

### Zonas y resultados (D44)

- **Posiciones**: partidos ganados, después diferencia de sets, después diferencia de games.
- **Si persiste el empate** (Nico, 2026-12-30): entre dos define el partido entre ellos. Entre tres o más, en el primero o el
  segundo puesto, elige el organizador en el panel; mientras tanto la página dice "Empate, a definir" y ningún lugar del
  cuadro que salga de ese empate se ocupa. Nunca decide la preclasificación. Un empate en puestos que no cambian quién pasa
  no se pregunta. Vale con 4, 5, 6 y 7 inscriptos (con 5 define al campeón y al subcampeón) y en los Master desde 2027.
- **Lo que eligió el organizador** vale para esos empatados: si cambia un resultado y los empatados son otros, se vuelve a
  preguntar (migración 033). Si el cambio borraría una semifinal o una final ya cargada, el panel lo avisa antes.
- **W.O.**: cuenta como 6-0 6-0 a favor del ganador. Se muestra "W.O." en el renglón del que perdió.
- **Set completo**: 6 con dos de diferencia, 7-5 o 7-6. El súper tie-break es a 10 con dos de diferencia, como tercer
  set.
- **Retiro**: un set cortado no cuenta como ganado; cuentan solo los sets completos y los games jugados. Se muestra
  "Ret." en el renglón del que se retiró.
- **Súper tie-break en el desempate**: vale como un set 7-6 a favor del ganador; no suma sus puntos como games. El dato
  tiene que distinguirlo de un tercer set normal, sin deducirlo del puntaje. Uno cortado por retiro vale igual, como un set
  7-6 a favor de quien siguió: es la excepción a la regla del retiro (Nico, 2026-12-30). Se carga siempre como 7-6.

### Inscripción online (D45)

- Un solo sistema para torneos mensuales y americanos. La inscripción queda **pendiente** hasta que un admin la confirma.
- Campos: nombre y apellido, número de contacto, categorías y nombre del compañero en dobles. Sin disponibilidad
  horaria.
- Un envío permite todas las categorías que el jugador quiera, **sin tope**, también dos de la misma modalidad (por
  ejemplo, Single Segunda y Single Tercera). Cada categoría de dobles lleva su compañero (Nico, 2026-12-30; reemplaza
  "hasta una por modalidad").
- La misma persona repetida en una categoría de **single** se marca en el panel y no se rechaza (Nico, 2026-12-30).
- En dobles alcanza con que se anote uno; si se anotan los dos, el panel avisa el duplicado. En americanos de dobles o
  mixto la inscripción es siempre en pareja.
- Al confirmar, el panel sugiere la ficha de jugador más parecida y el admin vincula o crea una nueva. Nada se vincula
  solo. Confirmar inscribe igual que la carga a mano, que sigue disponible: si la categoría ya está sorteada se rehace el
  sorteo, y con resultados cargados no se puede.
- Se confirma, se rechaza y se marca "pagó" **por categoría**, con un botón para confirmar todo el envío (Nico, 2026-12-30).
- La inscripción se abre y se cierra a mano. La **fecha de cierre** es opcional y solo informa: no cierra nada (Nico,
  2026-12-30).
- La lista de inscriptos **no se publica**, tampoco en americanos: solo la ve el panel (Nico, 2026-12-30; reemplaza la
  lista pública de confirmados).
- Con más de una inscripción abierta, de torneos o de americanos, el jugador elige en una página con todas. Después de enviar se le avisa que el club
  la tiene que confirmar, con el link al WhatsApp del Circuito.
- El pago es en el club.
- **Hecho en el panel** para los torneos mensuales y los americanos. En un americano, confirmar guarda las fichas en la
  misma inscripción y no crea ningún inscripto: los confirmados aparecen en la carga de resultados. Sin aviso de ascenso.
- Con menos de 4 inscriptos (cuentan todos, también los cargados a mano) la categoría no se juega; el panel lo avisa al cerrar la inscripción y no cierra ni borra
  nada solo. El mínimo es **solo para el panel**: ninguna página, formulario ni mensaje público lo menciona (Nico,
  2026-12-30).
- Lo que falta definir está en OQ-85.

### Clasificación a los Master (Nico, 2026-12-30)

Vale para el Mid Master y el Final Master. Las categorías, desde 2027.

- **Quiénes**: los 8 primeros de la Carrera de cada categoría.
- **Categorías**: todas las que se hayan jugado en el año. El panel crea los dos Master con las que tienen al menos un
  resultado en un torneo mensual, y permite sumar después las que falten.
- **Dobles**: clasifican los 8 primeros **jugadores** y cada uno elige su pareja. El organizador carga las parejas en el
  panel. Si los dos de una pareja están entre los 8, se convoca al siguiente de la Carrera, y así hasta completar 8 parejas.
- **Orden de los inscriptos** (para las zonas en serpentina): por la Carrera, sin los que el organizador sacó. El resto, como
  en el Final Master 2026.
- **Corte**: la Carrera suma hasta el último torneo terminado antes de cada Master.
- **Reemplazos**: si un clasificado no puede jugar, el organizador convoca al siguiente de la Carrera (el 9.º).
- **Empate total en el corte de los 8** (mismos puntos, torneos jugados y torneos ganados): lo define el organizador.
  Mientras tanto la página muestra "A definir".
- **En la web**: hasta que se publica el Final Master, `/final-master` muestra la "Clasificación provisoria" con la Carrera
  de hoy; el Mid Master no tiene esa página. Una edición publicada muestra los inscriptos que cargó el organizador.
- **Sin definir** (OQ-84): cómo saber cuál es el último torneo antes del Master. Mientras tanto el panel usa la Carrera de
  hoy.

### Ascensos (D46)

- Se hacen **a mano**.
- Los puntos son por categoría: al ascender cuentan los que sume en la nueva, que arranca de cero. No se trasladan.
- Si con los puntos de la categoría vieja queda entre los 8 de un Master, **decide el admin en cada caso**: el panel
  permite dejarlo o sacarlo de esa Carrera, y volver a incluirlo. Al sacarlo clasifica el siguiente; sus puntos no se
  borran ni se trasladan, y sigue en el Ranking de 12 meses.
- El panel avisa, en la lista de inscriptos, cuando alguien con **2 títulos en el año en esa categoría** se vuelve a
  inscribir en la misma. No bloquea. Cuentan solo títulos de torneos mensuales de ese año y esa categoría; no cuentan
  americanos, repechaje, Mid Master ni Final Master.

### Día, hora y sede por partido (D47)

- Los carga el admin en el panel, por partido: día, hora y sede. Sin número de cancha.
- La sede es el Parque por defecto. Cualquier partido puede jugarse en cualquier sede, también semifinales, finales,
  repechaje, Mid Master y Final Master (Nico, 2026-12-30; reemplaza "siempre en el Parque").
- Sedes: Parque Tenis y Ducilo (calle 151 esquina 5, Berazategui). Se agrega otra por SQL (`operacion.md`).
- Se cargan también antes de saber quiénes juegan, y se pueden corregir o borrar. Una hora necesita el día. Un partido
  jugado conserva lo cargado; el que no tiene sede cuenta como Parque.
- Cargarlos no cambia participantes, resultados, puntos ni el cuadro, y cargar un resultado no los borra. Si rehacer el
  cuadro o el repechaje, deshacer los cuadros de un Master o un resultado que achica el repechaje borra partidos ya
  programados, el panel avisa antes.
- Un partido del repechaje ya programado puede terminar en pase libre: sigue en el panel, marcado, para poder vaciarlo, y
  nunca se muestra como programado.
- El panel muestra cuántos partidos hay en cada sede por torneo y por Master (qué cuenta: OQ-87).
- Se muestran en la web pública en cuadro, zonas y destacados. La sede se muestra **siempre**. Un partido sin programar
  no muestra nada. Diseño en `circuito-2027-diseno.md`, "Día, hora y sede".

### Cronograma diario para Instagram (D48)

- Historia con los partidos del día, con la identidad del Circuito, a partir de los datos de la web.
- Preferencia: publicación automática con el OK previo del dueño. Si no se puede, un botón del panel genera la imagen y
  el dueño la sube (OQ-68). **Nunca se publica sin su OK.**
- **Hecho: el botón.** "Historia del día" está en la página de cada edición mensual, del Mid Master y del Final Master. Se
  elige el día y se descarga; cada imagen es de un solo torneo.
- Hasta 8 partidos por historia. Con más, varias numeradas y repartidas parejo (13 = 7 + 6). Con 4 o menos, un nombre por
  renglón.
- Cada partido lleva hora, sede, categoría, ronda, jugadores (en dobles, solo apellidos) y preclasificado, con los mismos
  textos que la web. Ningún otro dato personal, tampoco en el nombre del archivo.
- **Solo salen los partidos confirmados**: los dos jugadores, o las dos parejas completas (Nico, 2026-12-31). Con un rival
  por definir o un compañero "A confirmar" no sale, y el panel dice cuántos quedaron afuera y por qué, aparte de los ya
  jugados o con W.O. Un día sin ningún partido confirmado no se ofrece.
- No salen los pases libres ni los partidos sin día. Los criterios están en OQ-88 (resuelta).

### Americanos (D49)

- Sección propia en el menú del Circuito, con las fechas del año. Cada uno: fecha, modalidad, inscripción y resultados (los
  inscriptos no se publican). Las categorías las define el organizador cerca de cada fecha, entre las del Circuito de esa
  modalidad.

| Fecha 2027 | Modalidad |
|---|---|
| 24/3 | Doble |
| 26/3 | Single |
| 2/4 | Mixto |
| 25/5 | Doble |
| 20/6 | Single |
| 9/7 | Mixto |
| 16/8 | Doble |
| 3/10 | Aniversario, por equipos (no suma puntos; solo fecha y equipo ganador) |
| 11/10 | Single |
| 20/11 | Mixto |

- **Resultados**: el admin carga solo el escalón final de cada jugador; varios pueden compartirlo. No se cargan partidos. En
  dobles y mixto el resultado es de la pareja. Nadie figura dos veces en la misma categoría de un americano.

| Campeón | Subcampeón | Semifinal | Cuartos | Octavos | Participó |
|---|---|---|---|---|---|
| 250 | 160 | 100 | 50 | 25 | 10 |

- Los puntos suman a **las dos tablas**, en la categoría del americano. En dobles, a cada jugador. Valen también para todo lo
  que sale de ellas: preclasificados del sorteo y clasificados a los Master.
- Suman cuando los resultados están publicados; mientras se cargan, no. Una categoría que no se jugó no aparece en la web y no se
  explica por qué (Nico, 2026-12-31). No impide publicar las demás (provisorio, OQ-89).
- **Cambio de fecha** (Nico, 2026-12-31): se ve solo la fecha nueva. La original del calendario desaparece y el total de fechas no
  cambia. Una fecha que ya pasó sin resultados publicados muestra solo la fecha y la modalidad.
- **No cuentan como torneo** (Nico, 2026-12-31): la columna "Torneos" y el desempate (menos torneos jugados, después más
  torneos ganados) siguen contando solo los torneos mensuales. Quien solo tiene puntos de americanos figura con 0 torneos.
- **Desempate con 0 torneos** (Nico, 2026-12-31): a igualdad de puntos, quien no jugó ningún torneo mensual va **después** de
  los que jugaron alguno. Entre los que jugaron, el desempate no cambia. Vale para el Ranking, la Carrera y lo que sale de
  ellos (`lib/circuito/buildAnnualRanking.ts`).
- **Tope**: cuentan los **3 mejores por categoría**. En la Carrera, del año calendario; en el Ranking de 12 meses, los 3
  mejores entre los vigentes ese día: al vencer uno entra el siguiente (Nico, 2026-12-30).
- **Vencimiento en el Ranking de 12 meses** (Nico, 2026-12-31): cada americano suma hasta el día en que cumple 12 meses de
  jugado (el del 24/3/2027, hasta el 24/3/2028 inclusive, hora de Argentina). No lo saca ningún torneo ni americano posterior.
- En el ranking figuran dentro del desglose por torneo, marcados "Americano"; los que no cuentan por el tope se ven en
  gris.
- No cuentan para el aviso de ascenso ni para las categorías jugadas de los Master.
- **Aniversario** (Nico, 2026-12-31): lleva solo la fecha y, una vez jugado, el nombre del equipo ganador, que escribe el
  organizador. Sin inscripción, categorías ni resultados por jugador, y no suma puntos.
- **En la web**: la página de la temporada muestra todas las fechas; el que no abrió la inscripción muestra solo fecha y
  modalidad. Los resultados y el equipo ganador se ven recién al publicarlos.
- **Hecho**: los datos y el cálculo (`lib/circuito/americanos.ts` y `americanoPoints.ts`), el panel
  (`/panel-circuito/americanos`; migraciones 035 a 037, a mano, `operacion.md`), la sección pública
  (`lib/circuito/americanoPages.ts`), la inscripción, que es la de los torneos mensuales, y el desglose en el ranking. Los
  criterios provisorios están en OQ-89.

---

## Import histórico 2026 (Sprint C7)

**Fuente real usada**: el club ya lleva el ranking anual a mano en una planilla de Google Sheets
(una pestaña por categoría, una columna por torneo mensual, puntos ya calculados por jugador).
`scripts/import-circuito-ranking-sheet.ts` importa esa planilla directo a
`circuito_ranking_points` — no reconstruye el cuadro de cada torneo (`circuito_matches`), solo el
resultado final por jugador. Corrido el 2026-09-09: 429 filas de ranking, 181 jugadores nuevos en
`players`, 12 ediciones 2026 creadas (julio a diciembre quedaron sin datos porque la planilla
todavía no los tenía cargados a esa fecha).

Calendario 2026 relevado con el organizador (nombre de torneo → mes; 1/5/7/9 son "Grand Slam"):
Enero=Australia Open, Febrero=Argentina Open, Marzo=Miami, Abril=Monte Carlo, Mayo=Roland Garros,
Junio=Halle, Julio=Wimbledon (Mid Master se juega el mismo mes pero es un torneo aparte, no
puntúa acá), Agosto=Toronto/Cincinnati (mismo mes, nombre distinto según categoría),
Septiembre=Us Open, Octubre=China Open, Noviembre=Paris Open, Diciembre=Belgrado Open.

### Partidos históricos (cuadros navegables)

Además del ranking (arriba), `scripts/import-challonge.ts` trae el detalle partido por partido
desde la API de Challonge (v2.1, OAuth2) y lo guarda en `circuito_matches`, para poder navegar los
cuadros históricos en `/circuito-del-parque/torneos/...`.

**Ranking de julio en adelante (fix 2026-09-28)**: la planilla histórica (arriba) solo tenía
datos hasta junio al momento de importarla. Para que el ranking anual no dependa de que alguien
vuelva a correr un import de planilla, `import-challonge.ts` ahora recalcula y persiste los
puntos de cada categoría con `recalculateAndPersistCircuitRanking` (la misma función que usa el
panel, `lib/data/circuito/ranking.ts` → `lib/circuito/pointsTable.ts`) apenas termina de importar
el bracket `main` de esa categoría — pero **solo si esa categoría todavía no tiene ninguna fila**
en `circuito_ranking_points`. Las categorías de enero-junio ya tienen filas (de la planilla) y
por eso el script nunca las toca; julio en adelante, al no tener filas previas, quedan cubiertas
por el cálculo desde `circuito_matches`. El repechaje nunca puntúa (no cambia).

Corrido y verificado el 2026-09-09: 67 torneos, 652 partidos, ~495 participantes nuevos en
`players`. La cuota de 500 requests/30 días del plan gratuito de Challonge es **por aplicación
(client_id), no por cuenta** — se resolvió sin esperar creando una segunda "Application" dentro de
la misma cuenta del club en vez de esperar el reset.

Confirmado con el organizador el 2026-09-09:
- Alcance: solo torneos 2026 (67 torneos reales, validados con el parser de nombres).
- En Challonge, el cuadro principal y el repechaje de una categoría/mes son dos torneos separados
  — coincide con nuestro propio modelo `bracket: "main" | "repechaje"`.
- "Dobles [género] Torneo X" sin nivel explícito en el nombre → siempre es la categoría "Segunda"
  de ese género. "Dobles Damas Intermedia" → en realidad "Damas Primera Dobles" (mismo caso que en
  la planilla de ranking).

Detalle de los 2 bugs encontrados y corregidos durante la corrida real (caché de participantes
sin escopear por edición + falta de paginación en Challonge) en el encabezado de
`scripts/import-challonge.ts`.

---

## Participantes

- **Single**: un jugador por participante.
- **Dobles**: dos jugadores por participante (pareja).
- Los jugadores comparten la tabla `players` con Liga de Invierno y Mid Master (único dato
  compartido intencional entre módulos — ADR-002).

### Inscripto "A confirmar" (pedido del organizador, 2026-12-21)

- Desde el panel se puede reservar un lugar **"A confirmar"**: cuenta como inscripto para armar
  el cuadro (define el formato y ocupa un lugar), pero todavía no se sabe quién lo juega. No tiene
  jugador vinculado, así que **no es un jugador a ningún efecto**: nunca suma puntos de ranking y
  nunca entra al repechaje. No recibe cabeza de serie.
- **Confirmar**: cuando se sabe quién es, se elige el jugador (o la pareja, en dobles) desde la
  lista de participantes. Se puede con el cuadro armado y con resultados cargados; **no se vuelve a
  sortear** — el lugar queda donde estaba y sin cabeza de serie (mismo criterio que el compañero a
  confirmar del Final Master).
- **Si no se pudo confirmar**: el organizador le **da el partido por ganado al rival**. Se registra
  como walkover (`6-0 6-0`) y el rival avanza. El lugar "A confirmar" queda eliminado sin puntos y
  sin repechaje.
- **El rival se trata como si hubiera tenido bye** (respuesta del organizador, 2026-12-21, OQ-43):
  su primer partido es el de la ronda siguiente, así que si lo pierde **entra al repechaje**, igual
  que quien arrancó con bye.
- Contra un "A confirmar" no se puede cargar un resultado común: primero se confirma quién es.
- Implementación: `lib/circuito/toConfirm.ts`, `lib/circuito/repechajePlan.ts` (exclusión del
  repechaje), `lib/data/circuito/participants.ts` y `matches.ts`.

---

## Notas de implementación

- No reutilizar lógica de `lib/tournament/` ni `lib/playoffs/` (son de Liga) salvo `parseScore`
  si el formato de partido coincide exactamente — si no, `lib/circuito/parseCircuitoScore.ts`.
- Toda lógica deportiva propia en `lib/circuito/` (puro) + `lib/data/circuito/` (data layer
  tipado — ver ADR-005, no repetir el patrón `any` de `mid_master_*`).
- Tablas Supabase con prefijo `circuito_` (ver ADR-005).
- La `CircuitoFormatSpec` (tipo declarativo) es la que este documento alimenta. El motor de
  cuadros (`generateBracket.ts`) la interpreta como datos — cambiar una regla deportiva es
  cambiar este documento + la spec, no el código del motor.

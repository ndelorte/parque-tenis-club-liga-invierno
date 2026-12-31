# Circuito 2027 — identidad y pantallas ("Noche de finales")

> Documento canónico del rediseño del Circuito (decisiones D38–D41 de `investigacion-circuito-2027.md`, 2026-12-29).
> Reemplaza la dirección A2 "Cancha iluminada" (D33) y la tipografía Archivo + Chivo Mono (D34): los bocetos de
> `refactor-visual/maquetas/2027/` quedan solo como historia. **Implementado hasta ahora:** la base
> (tokens, tipografías, modo claro y oscuro, cabecera, menú del Circuito y menú en celular), la landing de un torneo
> (`components/circuito/torneo.css`, modelo en `lib/circuito/tournamentLanding.ts`), la entrada con la página de torneos
> (modelo en `lib/circuito/seasonTournaments.ts`), el cuadro de una categoría por eliminación
> (`components/circuito/cuadro.css`, modelo en `lib/circuito/drawView.ts`) y la página de una categoría por zonas
> (`components/circuito/zonas.css`, modelo en `lib/circuito/zoneView.ts`). Las demás pantallas, todavía no.
> La foto de la primera pantalla (`public/images/circuito/cancha.jpg`) es provisoria: de día, de 633 px y retocada para
> sacar a una persona del fondo. Falta la foto definitiva, de noche y con la cancha vacía.
>
> Los tokens están en `components/circuito/circuito.css`, acotados a `.circuito[data-identity="circuito"]`, el
> contenedor de `components/circuito/circuito-shell.tsx`. El atributo solo no alcanza: la home también lo usa.
>
> Alcanza solo al Circuito. Liga, Interparque, Actividades, home y paneles no cambian.
> Las reglas deportivas están en `reglas-circuito-del-parque.md`, "Temporada 2027". El boceto aprobado vive fuera del
> repo y es referencia de diseño, no código a copiar: sus medidas ajustadas a mano se recalculan.

---

## Identidad

Noche de finales en polvo de ladrillo: fondo verde casi negro, tipografía condensada enorme, un solo acento naranja y
cortes en diagonal. Sin degradados decorativos, brillos, sombras suaves, tarjetas redondeadas ni íconos de adorno.

### Colores

| Nombre | Hex | Uso |
|---|---|---|
| Noche | `#0E1A13` | Fondo principal |
| Superficie | `#13241A` | Bloques sobre el fondo |
| Tablero | `#1C3A2A` | Franjas, zócalos; texto sobre fondo claro |
| Club | `#2C5A41` | Fila ganadora / resaltado verde |
| Polvo | `#D4622A` | Acento único: banderas, líneas, diagonales |
| Polvo oscuro | `#AF5122` | Polvo cuando lleva texto blanco encima |
| Cal | `#EEF1EC` | Texto sobre oscuro; fondo en versión clara (`#F4F6F2`) |
| Gris | `#A7B4AA` | Texto secundario sobre oscuro (`#4F5F55` sobre claro) |
| Pelota | `#D4E04A` | Solo detalles mínimos (foco, un punto). Nunca como fondo |

Mucho verde noche, cal para el texto, polvo en poca cantidad. Sobre polvo, el texto va en Noche (o blanco sobre Polvo
oscuro).

### Tipografías (Google Fonts)

- **Sofia Sans Extra Condensed** 800/900, en mayúsculas e interlineado apretado (~0.85): títulos, nombres, rondas y
  números. Es la voz principal y va muy grande.
- **Sofia Sans** 400/600/700: texto corrido y datos chicos.
- **Bodoni Moda** itálica 500/700: solo acentos cortos ("vs", "Por definir", rondas no resaltadas). Nunca párrafos.

### Recursos

- **Diagonal** de unos 24° en bloques y fotos, con filete polvo en el borde. Las etiquetas son banderas con un extremo
  en diagonal.
- **Líneas** rectas de 2 px, color cal atenuado o polvo. Esquinas rectas.
- **Foto**: cancha de polvo o grupo real del club, a sangre y cortada en diagonal, oscurecida lo justo para leer el
  texto. Sin gente de stock ni imágenes generadas. La primera pantalla lleva cancha sin gente. Nada de fotos de
  campeones: van solo con texto.
- **Jerarquía**: un dato gigante por pieza; el resto, chico y ordenado.

## Criterios generales

- **Modo claro y oscuro**, con conmutador; por defecto sigue al sistema. Contraste de texto de al menos 4,5:1 (3:1 en
  texto grande) y de bordes y controles de al menos 3:1.
- **Sin scroll horizontal ni texto cortado o superpuesto** a 320, 375, 768, 900, 1024, 1250 y 1440 px, en los dos modos.
- **Preclasificación**: número entre paréntesis junto al nombre, "Apellido Nombre (6)", solo los primeros 8, en cuadros,
  zonas y destacados.
- **Dobles**: en partidos, solo apellidos ("Apellido / Apellido"); en campeones, nombre completo.
- **Sin leyendas redundantes**: no se agrega texto que el diseño ya comunica.
- **Accesibilidad**: enlace "Saltar al contenido"; foco visible; objetivos táctiles de al menos 44 px en celular;
  encabezados sin saltos; tablas con `th`, `scope` y `caption`; `prefers-reduced-motion`; resultados relatados para
  lector de pantalla.
- **Menú en celular**: panel a pantalla completa. El foco entra al abrir, queda atrapado, y Escape cierra y lo devuelve
  al botón.
- **Sin datos inventados**: todo sale de la base real o del estado vacío que corresponda.

## Comportamiento

- **Ronda de una categoría**: la más temprana que tenga partidos sin jugar. Con un finalista definido y una semifinal
  pendiente está en "Semifinales"; pasa a "Final" con los dos finalistas. Estados propios: "Sin sortear" (sin cruces),
  "Zonas" y "Finalizado".
- **Partidos destacados**: los partidos sin jugar de semifinal en adelante, de todas las categorías, sin tope. Si
  ninguna llegó a semifinales, solo el próximo partido del preclasificado 1 de cada categoría, con la etiqueta "Primer
  preclasificado". Si no hay ninguno, la sección no se muestra. Un partido entra solo si se conoce al menos un jugador.
  Cada lámina muestra su propia ronda.
- **Orden de categorías**: siempre fijo por nivel, nunca por ronda.
- **Resaltado** en la lista de cuadros: todas las categorías que estén en la ronda más avanzada (16avos incluida).
- **Lista compacta** en dos columnas (una en celular) con 7 o más categorías.
- **Portada**: con un solo torneo activo se entra directo a su landing; con más de uno, la entrada es la página de
  torneos con los activos arriba. Ninguno es "principal". Cuentan los mensuales y los Master. `/circuito-del-parque`
  redirige según el caso y la página de torneos vive en `/circuito-del-parque/torneos`, adonde van el menú "Torneos" y
  los accesos "Todos los torneos".
- **Sin torneo en juego**: primera pantalla con el próximo torneo (fecha, e inscripción si está abierta) y debajo
  "Últimos campeones", los del último torneo terminado, común o Master.
- **Inscripción abierta con torneo en juego**: franja color polvo bajo el título, antes de los destacados, con el botón
  "Inscribirme". Sin torneo en juego, el botón va en la primera pantalla, debajo de los datos.

## Día, hora y sede

Se cargan en el panel (D47). Implementado: `lib/circuito/matchWhen.ts` (qué se muestra y con qué texto), un solo formato
para los torneos mensuales y los Master.

- **Cuadro y zonas**: día, hora y sede a la derecha de la caja, en el lugar de los casilleros de sets del partido sin
  jugar. La caja mide lo mismo que sin programar. El nombre que no entra en un renglón se achica un poco, hasta 14 px como
  mínimo, y recién después baja a dos; lo mismo un texto como "Empate en la Zona única, a definir". Cuando se juega, ahí
  va el resultado.
- **Destacados**: renglón arriba de los nombres ("Sábado 9 · 10:00", en polvo).
- **Sede**: siempre visible. Etiqueta polvo para la otra sede; etiqueta neutra "Parque Tenis" para la local. Las dos son
  links al mapa de esa sede. La dirección completa de cada una va una sola vez, al pie de las páginas del torneo.
- Un partido sin programar no muestra nada. Programado es que tiene día: sin hora se ven el día y la sede; una sede sin
  día no se muestra.
- Si no se pueden leer las sedes se ven día y hora, sin etiqueta ni direcciones. Sin la migración 034, todo es en Parque
  Tenis.
- Descartadas: franja bajo los nombres y agenda aparte.

## Páginas

- **Landing de torneo**, en este orden: primera pantalla (título del torneo, estado, "Torneo N de 12", mes, cantidad de
  categorías, "Todos los torneos", foto), franja de inscripción, "Partidos destacados" (carrusel con flechas y contador
  "N de M"), "Los cuadros" (lista de categorías con su ronda y link; no dibuja cuadros), acceso grande al ranking,
  temporada y "Qué es el Circuito". Sin cartelera.
- **Temporada**: en escritorio, línea de tiempo de los 12 torneos: jugados llenos, el actual resaltado y más ancho, los
  futuros solo con contorno, Grand Slam marcados. Hasta 760 px se reemplaza por el acceso "Todos los torneos".
- **Torneo finalizado**: campeones por categoría en carrusel de texto con el resultado de cada final; debajo, los
  cuadros.
- **Página de torneos**: los del año, con mes y estado; los activos arriba.
- **Cuadro**: encabezado con categoría, ronda actual, torneo y selector de categoría. Desde 1201 px, árbol con
  corchetes, ganador resaltado, sets, "Pase libre" y campeón al final. Hasta 1200 px, una ronda por pantalla con
  pestañas y corchete entre llaves; las flechas del teclado cambian de ronda. Tamaños de 8, 16 y 32.
- **Cuadro de 32**: en escritorio, el árbol completo en una sola vista, con letra de 14 px como mínimo y sin scroll
  horizontal; en celular, pestañas "16avos, 8vos, 4tos, Semis, Final". Con más de 32, un mensaje sobrio, nunca una
  página vacía.
- **Zonas**: mismo encabezado que el cuadro; tablas de posiciones ("Los dos primeros pasan a la final / a semifinales", con la
  línea de corte debajo del segundo, o "Empate, a definir"), después semifinales si el formato las tiene (dos zonas),
  final con el campeón y, al final, los partidos (ver OQ-61 y OQ-82). El texto de quiénes pasan lo decidió Nico el
  2026-12-30; el formato no cambia (OQ-62).
- **Ranking y Carrera**: una sola página con dos pestañas y selector de categoría. La línea de corte de los 8 va **solo
  en Carrera**. Los 8 destacados, del 9 en adelante compacto; por jugador, torneos jugados y desglose desplegable de
  puntos por torneo, con los Grand Slam indicados.
- **Final Master**: foto grupal a pantalla completa con el título encima, campeones en carrusel de texto, los 8
  clasificados por categoría y los cuadros. Publicado, los clasificados son los inscriptos guardados; antes,
  `/final-master` muestra la "Clasificación provisoria" con la Carrera de hoy en las categorías jugadas en el año; en
  dobles, por jugador ("Cada clasificado elige su pareja"). Un empate en el corte dice "A definir". Cada categoría usa la
  página por zonas del Circuito, con día y hora en el lugar de los casilleros.
- **Mid Master**: misma estructura que el Final Master. No tiene boceto propio ni foto (OQ-83).
- **Reglamento**: sección corta con lo más relevante de `reglas-circuito-del-parque.md`. El texto lo aprueba el dueño y está en
  `lib/circuito/reglamento.ts`. No tiene boceto propio. Va fuera del menú: se enlaza desde un pie propio del Circuito,
  arriba del pie del sitio (Nico, 2026-12-30).
- **Americanos**: la página de la temporada lleva arriba los que tienen la inscripción abierta, después todas las fechas en
  una columna, con el estado de cada una, y la tabla de puntos. Cada americano tiene página con la inscripción abierta
  (categorías, sin inscriptos ni cuántos son) o con los resultados publicados (escalones por categoría, campeones en plano
  verde). En el desglose del Ranking y la Carrera, un bloque debajo de los torneos; el que no cuenta va en gris, tachado y
  con "No cuenta".
- **Master**: para elegir entre el Mid Master y el Final Master desde el celular. Dos paneles oscuros, sin foto; primero el
  que está en juego o el que viene.
- **Menú del Circuito**: Torneos, Ranking, Americanos, Final Master, Mid Master. Hasta 760 px, los dos últimos se juntan en
  "Master".

## Ver las pantallas en local

`CIRCUITO_FIXTURES=en-juego npm run dev` muestra datos de ejemplo sin base ni credenciales. Escenarios y límites en
el `README.md` del repo, "Datos de ejemplo locales".

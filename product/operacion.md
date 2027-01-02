# Operación: pruebas e2e, importadores y deploy

Guía de uso interno. La presentación del proyecto está en el [README](../README.md).

## Pruebas e2e (Cypress)

Cubren el flujo del Final Master (panel + web pública). Trabajan con una edición de prueba del año **2099**, sin tocar la real.

1. Crear en Supabase Auth un usuario admin de prueba con `app_metadata: {"role":"admin"}`.
2. `cp cypress.env.example.json cypress.env.json` y completar `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` (el archivo está en `.gitignore`; la service role solo la usa Node para limpiar datos).
3. Terminal 1: `FINAL_MASTER_YEAR=2099 npm run dev` (la variable es solo para e2e, **no** setearla en Vercel).
4. Terminal 2: `npm run e2e` (o `npm run e2e:open`).

Datos de prueba: la edición `final-master-2099` y sus categorías/partidos/participantes se borran antes y después (la task rechaza años menores a 2090). Los jugadores "Zz E2E 01".."Zz E2E 12" se crean activos (el combobox solo lista activos) y al final se borran; si alguno quedó referenciado por otra tabla, se desactiva en vez de borrarse.

**Limitación conocida:** estas pruebas todavía usan la base compartida. Lo correcto es un proyecto de Supabase aparte. Mientras tanto, los riesgos son:
- Los jugadores "Zz E2E NN" existen **activos** en la base compartida durante la corrida y se borran (o desactivan si quedaron referenciados) al final.
- La edición de prueba 2099 se **publica unos segundos** durante la corrida, así que sus páginas (`/circuito-del-parque/especiales/final-master-2099`) son accesibles por URL directa en ese lapso. Sin `FINAL_MASTER_YEAR`, la landing, el redirect de `/circuito-del-parque/final-master` y el panel ignoran ediciones de años mayores al año actual, por lo que la de prueba nunca reemplaza a la real.
- El spec aborta si el server no corre con `FINAL_MASTER_YEAR=2099`.
- **Desde 2027 el panel crea el Final Master con las categorías que tienen resultados en ese año.** En 2099 no hay ninguna, así que el paso "crea la edición borrador" falla. Hay que adaptar el spec (por ejemplo, con un torneo mensual de prueba de 2099) antes de volver a usarlo.

## Configuración inicial

### 1. Variables de entorno

```bash
cp .env.example .env.local
```

Completar `.env.local` con los valores del proyecto Supabase:

| Variable | Descripción |
|----------|-------------|
| `NEXT_PUBLIC_SUPABASE_URL` | URL del proyecto (Settings → API) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Anon/public key (Settings → API) |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role key — **nunca exponer al browser** |

### 2. Base de datos

Las migraciones están en `/supabase/migrations/`. Ejecutarlas todas, en orden de nombre (`001` a `040`), en el editor SQL de Supabase. La lectura es pública y la escritura queda solo para la service role (ver `017_rls_solo_service_role.sql`). Ojo con una base nueva: ver la limitación de las tablas del Mid Master en el [README](../README.md#cómo-correrlo).

### 3. Instalar dependencias

```bash
npm install
```

### 4. Correr en desarrollo

```bash
npm run dev
```

Abrir [http://localhost:3000](http://localhost:3000).

---

## Scripts disponibles

| Comando | Descripción |
|---------|-------------|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Build de producción |
| `npm run lint` | ESLint |
| `npm test` | Tests (Vitest) |
| `npm run test:watch` | Tests en modo watch |
| `npm run import:rosters` | Importar listas de buena fe desde CSV |
| `npm run import:fixture` | Importar fixture desde CSV |
| `npm run validate:data` | Validar datos importados |

---

## Importación de datos iniciales

### Orden de importación

```
1. Ejecutar migraciones SQL en Supabase
2. Crear el torneo y las categorías en Supabase (manualmente o por SQL seed)
3. Importar listas de buena fe (equipos y jugadores)
4. Importar fixture (fechas y series)
5. Validar datos
```

### Listas de buena fe

Copiá el template y completalo con los datos reales:

```bash
cp data/templates/lista-buena-fe.example.csv data/listas-buena-fe.csv
# editá data/listas-buena-fe.csv con los datos reales
```

**Formato** (`data/templates/lista-buena-fe.example.csv`):

```
categoria,equipo,capitan,jugador
```

| Columna | Descripción |
|---------|-------------|
| `categoria` | Nombre **exacto** de la categoría en Supabase. Ej: `Caballeros A` |
| `equipo` | Nombre del equipo. Se genera el slug automáticamente. |
| `capitan` | Nombre completo del capitán. Debe ser igual en todas las filas del equipo. |
| `jugador` | Nombre completo del jugador. **Una fila por jugador.** |

**Reglas importantes:**
- El capitán debe aparecer también como `jugador` en alguna fila del mismo equipo.
- Si un equipo tiene 5 jugadores, tiene 5 filas (todas con el mismo `equipo` y `capitan`).
- Un jugador puede estar en equipos de **distintas** categorías.
- Un jugador **no puede** estar en dos equipos de la misma categoría (el importador lo rechaza).
- Los nombres deben ser consistentes en todas las filas — una variación de mayúsculas o tilde crea un jugador duplicado.

```bash
# Validar el CSV sin escribir nada en la base
npm run import:rosters -- --file ./data/listas-buena-fe.csv --dry-run

# Importar
npm run import:rosters -- --file ./data/listas-buena-fe.csv
```

### Fixture

El fixture de la fase regular también se puede generar desde el panel (`/panel-liga?seccion=fixture`), sin CSV: todos contra todos, solo ida o ida y vuelta, con las fechas y los cruces sin día ni hora.

Para importarlo por CSV, copiá el template y completalo con los datos reales:

```bash
cp data/templates/fixture.example.csv data/fixture.csv
# editá data/fixture.csv con los datos reales
```

**Formato** (`data/templates/fixture.example.csv`):

```
categoria,fase,fecha_numero,fecha_nombre,equipo_local,equipo_visitante,dia,hora
```

| Columna | Descripción |
|---------|-------------|
| `categoria` | Nombre **exacto** de la categoría en Supabase. |
| `fase` | `regular` \| `quarterfinal` \| `semifinal` \| `final` |
| `fecha_numero` | Número entero de la fecha: `1`, `2`, `3`… |
| `fecha_nombre` | Nombre legible: `Fecha 1`, `Semifinal`, etc. |
| `equipo_local` | Nombre del equipo local (debe existir en la categoría). |
| `equipo_visitante` | Nombre del equipo visitante (debe existir en la categoría). |
| `dia` | Fecha en formato `YYYY-MM-DD`. Ej: `2026-07-10` |
| `hora` | Hora de inicio en formato `HH:MM`. Ej: `20:00`. Se puede dejar vacío. |

**Reglas importantes:**
- Los equipos **deben existir** antes de importar el fixture. Si falta alguno, el importador falla con un mensaje claro indicando qué equipo y qué categoría.
- El orden correcto siempre es: listas de buena fe → fixture.
- Los nombres de equipos deben coincidir exactamente con los importados (mismo texto, mismas tildes).
- Las series duplicadas (mismo round + mismo par de equipos) se omiten con un aviso, no con error.

```bash
# Validar el CSV sin escribir nada en la base
npm run import:fixture -- --file ./data/fixture.csv --dry-run

# Importar
npm run import:fixture -- --file ./data/fixture.csv
```

### Validación

```bash
# Validar todos los datos
npm run validate:data

# Validar una categoría específica
npm run validate:data -- --category "Caballeros A"
```

El validador reporta:
- Cantidad de equipos por categoría vs. `teams_count` esperado en Supabase
- Equipos sin jugadores o sin capitán asignado
- Jugadores activos en dos equipos de la misma categoría
- Series que referencian equipos fuera de la categoría
- Series duplicadas en el mismo round
- Series sin horario definido

---

## Agregar una sede del Circuito

No hay pantalla. Con la migración 034 aplicada, en el editor SQL de Supabase:

```sql
insert into public.circuito_venues (id, name, address, map_url, display_order)
values ('nombre-corto', 'Nombre', 'Dirección, Localidad', 'https://...', 3);
```

El `id` va en minúsculas y con guiones, y no se cambia después: es lo que guardan los partidos. La sede aparece enseguida en
los selectores del panel; en el pie de las páginas públicas, hasta una hora después. Una sede con partidos no se puede borrar. Los datos de Parque Tenis salen de `lib/site.ts` y
`lib/circuito/venues.ts`.

---

## Americanos del Circuito (migración 035)

`035_circuito_americanos.sql` se corre a mano en el editor SQL de Supabase, después de la 034:

1. Pegar el archivo entero y ejecutarlo. Va en una sola transacción: si algo falla, no queda nada a medias. Se puede correr
   más de una vez.
2. Correr la consulta de verificación que está en el encabezado del archivo y comparar con el resultado que indica.
3. Revisar que el panel de una edición mensual siga mostrando sus inscripciones.

No crea ningún americano ni cambia las inscripciones que ya hay. Sin ella el sitio y el panel andan igual que antes; cargar
un americano avisa que falta.

### Panel de los americanos (migración 036)

`036_circuito_americanos_panel.sql` se corre a mano, después de la 035 y antes de recibir inscripciones de un americano:

1. Pegar el archivo entero y ejecutarlo. Va en una sola transacción y se puede correr más de una vez.
2. Correr la consulta de verificación del encabezado. Tiene que devolver una fila: `3, 3, 2, false, false`.
3. Abrir `/panel-circuito/americanos` y revisar que un americano ya no avise que falta la 036.

No cambia ninguna fila. Sin ella se pueden crear americanos, elegir sus categorías, abrir la inscripción, rechazar, marcar
"pagó" y cargar y publicar resultados; no se puede confirmar una inscripción ni guardar el ganador del Aniversario, y el panel
lo avisa. Si también falta la 035, el panel avisa esa primero.

### Americano que cambia de fecha (migración 037)

`037_circuito_americanos_fecha_original.sql` se corre a mano, después de la 036 y antes de mover la fecha de un americano:

1. Pegar el archivo entero y ejecutarlo. Va en una sola transacción y se puede correr más de una vez.
2. Correr la consulta de verificación del encabezado. Tiene que devolver una fila: `1, 1, 0, false`.

Guarda de qué fecha del calendario viene cada americano, y la completa en los ya creados que siguen en la suya. Así, al mover
uno se ve solo la fecha nueva. Sin ella todo anda igual, pero la fecha original vuelve a figurar sin crear. Si uno se movió antes de
correrla, se arregla desde el panel: pasarlo a su fecha original, guardar, y volver a pasarlo a la nueva.

### Cómo se carga un americano

Cada americano, en orden: crearlo desde la lista (están las fechas del calendario), elegir sus categorías, abrir la
inscripción, confirmar o rechazar, cerrarla, cargar hasta dónde llegó cada uno y publicar. Los puntos suman recién al publicar.
Una categoría que no se jugó se deja sin resultados: no impide publicar (provisorio, OQ-89), no suma nadie y en la
web no aparece.
Si una inscripción se confirmó con la ficha equivocada, en Confirmadas está "Volver a pendiente": borra las fichas vinculadas y se
eligen de nuevo. No borra "pagó" ni los resultados; si ya tenía uno cargado, hay que corregirlo en Resultados. Con el americano
publicado, primero se vuelve atrás la publicación (provisorio, OQ-89).
En la web, las fechas del calendario se ven siempre en `/circuito-del-parque/americanos`. Al abrir la inscripción aparecen la
página del americano, su formulario y el anuncio en el Circuito; al cerrarla se van hasta que se publican los resultados.

---

## Parque Coin (migraciones 038 y 039)

`038_parque_coin.sql` se corre a mano, después de la 037. Necesita la 024: si falta, se detiene y no crea nada.

1. Pegar el archivo entero y ejecutarlo. Va en una sola transacción y se puede correr más de una vez.
2. Correr la consulta de verificación del encabezado. Tiene que devolver una fila:
   `2, 0, 3, 16, false, false, true, false, false, true, 0`.

Crea el libro vacío y carga las reglas de 2027. No acredita nada. Sin ella el sitio y el panel andan igual.

Después, `039_parque_coin_panel.sql`, del mismo modo. Su verificación tiene que devolver
`1, true, 0, 1, false, false, true, false, true, false, true, 1, 0`. **Si más adelante se vuelve a correr la 038, hay que correr
otra vez la 039**: la 038 repone la función de canje vieja.

La 039 también impide que una ficha sea la de dos jugadores de una misma edición de Interparque. Si al correrla aparece el aviso
`OMITIDO interparque_players_edition_player_uidx` (y el anteúltimo número da 0), quitar la ficha repetida desde el panel y
volver a correrla.

**Empezar** (una sola vez, no se puede deshacer):

1. En `/panel-interparque/[edición]`, sección Fichas, elegir la ficha de cada jugador de las ediciones de 2027 y marcar los W.O. ya
   cargados. También se puede hacer después: se acredita o se corrige solo.
2. En `/panel-circuito/parque-coin`, revisar cuántas monedas se van a acreditar y a cuántos jugadores.
3. Tocar "Empezar a acreditar" y confirmar.

Desde ahí se acredita solo después de cada cambio en el panel. La sección Parque Coin compara cada vez los resultados con el libro: si algo
quedó sin acreditar (falló la última vez, o se cambiaron datos con un script o desde Supabase), lo avisa y ofrece "Volver a
acreditar". Correrla de más no duplica nada.

**Cambiar un valor** es sumar una fila desde el editor SQL, con la fecha desde la que vale (las filas no se editan ni se
borran). Por ejemplo, 30 monedas al campeón de un torneo mensual desde julio:
`insert into public.parque_coin_rules (concept, coins, valid_from) values ('monthly_champion', 30, '2027-07-01');`.
Con una fecha pasada, los torneos desde ese día se corrigen en la siguiente conciliación.

---

## Perfil de jugador

`/jugadores/[slug]`, el cara a cara (`/jugadores/[slug]/vs/[slug]`) y su buscador (`/jugadores/[slug]/vs`) están hechos y
**apagados** con un mismo interruptor: dan 404, ningún nombre lleva a ellos y no figuran en ninguna otra página ni en el sitemap. Para verlos
en una máquina propia, con datos inventados: `CIRCUITO_FIXTURES=perfiles npm run dev` (las direcciones están en `lib/fixtures/profiles.ts`).

### Qué falta antes de prenderlo

1. **Revisar los datos (corrida 13.1)**. Todavía no se hizo y nada lo tapa: sin eso, el récord y el historial de una persona
   salen mal con su nombre. `npm run audit:jugadores` (solo lee) informa qué falta: W.O. sin marcar, jugadores
   repetidos o sin vincular y partidos incompletos.
2. **Correr la migración 040** (abajo). Sin ella los perfiles se ven, pero no se puede ocultar nada.
3. Que Nico confirme lo provisorio (OQ-91 en `open-questions.md`) y diga que se publican.

### Prenderlo

En `lib/players/profiles/enabled.ts`, poner `PROFILES_PUBLISHED` en `true` y publicar esa versión. No hace falta nada más: los enlaces y el
sitemap (se renueva cada 1 h) salen solos. Para apagarlo, `false`.

### Imágenes para compartir

El resumen, el cara a cara y el título en formato historia están hechos pero **nada los muestra**, tampoco con los perfiles
prendidos: los va a generar cada jugador con su cuenta (15.x). El botón es una sola llamada:
`downloadBlob(await renderPlayerStoryJpeg(story, circuitoFontFamilies), nombre)`, con `story` de `lib/players/profiles/shareStories.ts`.

### Ocultar el récord o los títulos de alguien (migración 040)

`040_perfil_visibilidad.sql` se corre a mano, después de la 039; al principio trae la consulta que la verifica. No hay pantalla. En el editor SQL de Supabase:

```sql
insert into public.player_profile_visibility (player_id, show_record, show_titles)
select id, false, false from public.players where slug = 'perez-juan'
on conflict (player_id) do update
  set show_record = excluded.show_record, show_titles = excluded.show_titles, updated_at = now();
```

- `slug` es lo que sigue a `/jugadores/` en la dirección de su perfil. Tiene que decir `INSERT 0 1`: si dice `0 0`, no existe.
- Primero va el récord y después los títulos: `false` oculta, `true` muestra. Tiene efecto en el momento.
- El historial de partidos, el cara a cara y la posición en el Ranking son públicos siempre (D9).

## Historia del día del Circuito

Imagen para Instagram (1080×1920) con los partidos de un día. No se publica sola: se descarga y se sube a mano.

1. Cargar el día, la hora y la sede de los partidos en cada categoría. Solo se ofrecen los días con algún partido por jugar
   que tenga definidos a los dos jugadores, o a las dos parejas completas.
2. En el panel del Circuito, abrir la edición mensual, el Mid Master o el Final Master e ir a "Historia del día".
3. Elegir el día. El panel dice cuántos partidos e imágenes salen y cuántos quedaron afuera: por un lado los jugados o
   con W.O., por otro los que tienen un rival por definir o un compañero "A confirmar".
4. Descargar. Con más de 8 partidos hay un botón por imagen: subirlas en orden.

Si después cambia un horario o se confirma otro partido, hay que descargarla de nuevo. Si avisa que no se pudieron leer las sedes,
la historia sale sin la sede: conviene actualizar la página antes de descargarla.

---

## Deploy

El proyecto se despliega en [Vercel](https://vercel.com). Agregar las variables de entorno en el panel de Vercel antes del primer deploy.

### Preview de inscripción de Verano 26/27

En Vercel, el formulario de prueba se habilita únicamente cuando `VERCEL_ENV=preview`
y `VERCEL_GIT_COMMIT_REF=feat/liga-verano-inscripcion`. Usa la edición y seis categorías
de muestra, sin modificar Supabase. El envío está bloqueado en el servidor.
En producción y otras branches se sigue usando el estado real de la base.

Para revisarlo localmente desde esta branch:

```sh
LIGA_REGISTRATION_PREVIEW=1 npm run dev
```

Abrir `/ligas-invierno-verano/liga-verano-2026-2027`. También funciona la ruta
`/ligas-invierno-verano/liga-verano-2026-2027/inscripcion`. No ejecutar el seed
`004_liga_verano_2026_2027.sql` sobre la base compartida para habilitar una preview:
ese seed cambia el estado real de la edición para todos los despliegues.

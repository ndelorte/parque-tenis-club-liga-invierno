# Parque Tenis Club Web

Web institucional del Parque Tenis Club + Liga de Invierno.

Stack: Next.js 16 (App Router) · TypeScript · Tailwind CSS · shadcn/ui · Supabase · Vercel

---

## Pruebas e2e (Cypress)

Cubren el flujo del Final Master (panel + web pública). Trabajan con una edición de prueba del año **2099**, sin tocar la real.

1. Crear en Supabase Auth un usuario admin de prueba con `app_metadata: {"role":"admin"}`.
2. `cp cypress.env.example.json cypress.env.json` y completar `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` (el archivo está en `.gitignore`; la service role solo la usa Node para limpiar datos).
3. Terminal 1: `FINAL_MASTER_YEAR=2099 npm run dev` (la variable es solo para e2e, **no** setearla en Vercel).
4. Terminal 2: `npm run e2e` (o `npm run e2e:open`).

Datos de prueba: la edición `final-master-2099` y sus categorías/partidos/participantes se borran antes y después (la task rechaza años menores a 2090). Los jugadores "Zz E2E 01".."Zz E2E 12" se crean activos (el combobox solo lista activos) y al final se borran; si alguno quedó referenciado por otra tabla, se desactiva en vez de borrarse.

Riesgos aceptados (la base de pruebas es la compartida):
- Los jugadores "Zz E2E NN" existen **activos** en la base compartida durante la corrida y se borran (o desactivan si quedaron referenciados) al final.
- La edición de prueba 2099 se **publica unos segundos** durante la corrida, así que sus páginas (`/circuito-del-parque/especiales/final-master-2099`) son accesibles por URL directa en ese lapso. Sin `FINAL_MASTER_YEAR`, la landing, el redirect de `/circuito-del-parque/final-master` y el panel ignoran ediciones de años mayores al año actual, por lo que la de prueba nunca reemplaza a la real.
- El spec aborta si el server no corre con `FINAL_MASTER_YEAR=2099`.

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

Las migraciones están en `/supabase/migrations/`. Ejecutarlas en orden en el editor SQL de Supabase:

```
001_schema.sql   — tablas, FKs, índices
002_rls.sql      — Row Level Security (lectura pública, escritura solo autenticados)
```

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

## Estructura principal

```
/
├── app/                    # Next.js App Router
│   ├── liga-invierno/      # Sección pública del torneo
│   └── admin/              # Panel admin (no enlazado públicamente)
├── components/             # Componentes React
├── lib/
│   ├── supabase/           # Clientes Supabase (server, client, admin)
│   ├── data/               # Queries a Supabase (tournaments, categories, teams, series, standings)
│   └── tournament/         # Lógica pura del torneo (sin UI, con tests)
├── supabase/
│   └── migrations/         # SQL migrations
└── product/                # Documentación del producto
```

---

## Seguridad

- `.env.local` está en `.gitignore` — nunca se commitea.
- `SUPABASE_SERVICE_ROLE_KEY` solo se usa en el servidor (`lib/supabase/admin.ts`).
- La lectura de la Liga de Invierno es pública (RLS con `SELECT using (true)`).
- La escritura requiere usuario autenticado via Supabase Auth.
- Teléfonos y datos de contacto de jugadores y capitanes nunca se almacenan ni exponen.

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

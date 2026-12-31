// Datos de ejemplo para ver las pantallas del Circuito en local, sin la base
// real ni credenciales. Solo servidor (la variable no lleva NEXT_PUBLIC_).
//
// CIRCUITO_FIXTURES elige el escenario. Se activa solo con `next dev` en una
// máquina propia: cualquier entorno de Vercel (producción, vistas previas o
// `vercel env pull`), `next build`, `next start` y los tests quedan afuera
// aunque la variable esté puesta.

export const FIXTURE_SCENARIOS = {
  "en-juego": "Un torneo en juego con categorías en todas las rondas, zonas y cuadros de 8, 16 y 32.",
  inicio: "Un torneo recién empezado: ninguna categoría llegó a semifinales. Incluye un cuadro de más de 32.",
  "inscripcion-abierta": "Un torneo en juego con pocas categorías y la inscripción abierta al del mes siguiente.",
  "varias-inscripciones": "Un torneo en juego y la inscripción abierta a los de los dos meses siguientes.",
  "varios-en-juego": "Dos torneos en juego a la vez.",
  "tres-en-juego": "Dos torneos y el Final Master en juego a la vez.",
  "sin-torneo": "Ningún torneo en juego: el del mes todavía no empezó.",
  "proximo-con-inscripcion": "Ningún torneo en juego y la inscripción abierta al del mes.",
  "proximos-con-inscripcion": "Ningún torneo en juego y la inscripción abierta al del mes y al del siguiente.",
  "master-en-juego": "Mid Master y Final Master en juego, sin torneo mensual en juego.",
  americanos: "Un torneo en juego y americanos en cada estado: terminados, vencido, con resultados sin publicar e inscripción abierta.",
  "americanos-abiertos": "Un torneo en juego y la inscripción abierta al del mes siguiente y a tres americanos.",
  "sin-migracion-035": "Un torneo en juego, la inscripción abierta al del mes siguiente y la base sin las tablas de los americanos.",
  perfiles: "Los perfiles de jugador prendidos, con personas en cada estado (lib/fixtures/profiles.ts).",
  vacio: "Base sin ningún dato: estados vacíos.",
} as const

export type FixtureScenario = keyof typeof FIXTURE_SCENARIOS

// Escenario activo, o null si el modo está apagado (lo normal). Un valor
// desconocido lanza en vez de apagarse: si no, por un error de tipeo se estaría
// mirando la base real creyendo ver datos de ejemplo.
export function getFixtureScenario(): FixtureScenario | null {
  if (process.env.VERCEL || process.env.VERCEL_ENV) return null
  if (process.env.NODE_ENV !== "development") return null
  const value = process.env.CIRCUITO_FIXTURES
  if (!value) return null
  if (!Object.hasOwn(FIXTURE_SCENARIOS, value)) {
    throw new Error(
      `CIRCUITO_FIXTURES="${value}" no existe. Escenarios: ${Object.keys(FIXTURE_SCENARIOS).join(", ")}. Vacía, el modo queda apagado.`,
    )
  }
  return value as FixtureScenario
}

// Con el modo activo no se abre ninguna conexión a la base real desde el
// servidor de la app: si el panel pudiera guardar, escribiría en producción
// mientras la web muestra ejemplos.
export function assertRealDatabaseAllowed(): void {
  if (getFixtureScenario()) {
    throw new Error(
      "Datos de ejemplo activos (CIRCUITO_FIXTURES): la conexión a la base real está bloqueada. Quitá la variable para usar el panel.",
    )
  }
}

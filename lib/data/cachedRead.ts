import { unstable_cache } from "next/cache"
import { getFixtureScenario } from "@/lib/fixtures/mode"

/**
 * Guarda una lectura entre visitas, para las páginas que se arman en cada una. La renueva el
 * revalidatePath de la página que la usa, y 1 h es la red de seguridad. Un error lanza y no queda
 * guardado. No anidar: adentro de otra lectura guardada no guarda nada.
 */
export function cachedRead<A extends (string | number | undefined)[], T>(key: string, read: (...args: A) => Promise<T>): (...args: A) => Promise<T> {
  const saved = unstable_cache(read, [key], { revalidate: 3600 })
  // Los datos de ejemplo cambian con la fecha y el escenario: no se guardan.
  return (...args) => (getFixtureScenario() ? read(...args) : saved(...args))
}

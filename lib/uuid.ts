import { z } from "zod"

// SEC-13 / DAT-06: PostgREST arma los filtros `.or(...)` y `.not(..., "in", ...)`
// con texto: un id con una coma o un paréntesis agrega condiciones al filtro.
// Todo id que se interpola en uno de esos filtros pasa antes por acá.
const uuid = z.string().uuid()

export function isUuid(value: unknown): value is string {
  return uuid.safeParse(value).success
}

// Lanza si algún id no es un uuid. `label` dice de qué ids se trata (para el log).
export function assertUuids(label: string, ...ids: ReadonlyArray<string>): void {
  const bad = ids.filter((id) => !isUuid(id))
  if (bad.length > 0) throw new Error(`${label}: id inválido`)
}

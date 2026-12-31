import { panelMasterKind, type MasterKind } from "./kinds"

interface EditionLike {
  slug: string
  year: number
  status: string
}

// Edición "vigente" del Final Master (lógica pura):
//  1. con override (FINAL_MASTER_YEAR), la de ese año (o null);
//  2. si no, la más reciente que no esté `finished` y cuyo año esté entre
//     año AR - 1 y año AR (las de años MAYORES se ignoran: una edición de prueba
//     2099 en la base compartida nunca reemplaza a la real; así en enero el panel sigue mostrando el Final Master del año que
//     terminó, mientras no se marque como terminado);
//  3. si no hay, la del año AR (puede ser null).
export function pickCurrentFinalMasterEdition<T extends EditionLike>(
  editions: T[],
  options: { override: number | null; arYear: number },
  kind: MasterKind = "final",
): T | null {
  const finalMasters = editions.filter((e) => panelMasterKind(e) === kind)
  if (options.override !== null) return finalMasters.find((e) => e.year === options.override) ?? null
  const open = finalMasters
    .filter((e) => e.status !== "finished" && e.year >= options.arYear - 1 && e.year <= options.arYear)
    .sort((a, b) => b.year - a.year)
  if (open.length > 0) return open[0]
  return finalMasters.find((e) => e.year === options.arYear) ?? null
}

// Edición que muestra el PANEL (el sitio público sigue usando la de arriba).
// Igual que la vigente, pero si no hay ninguna (por ejemplo en enero, con el
// Final Master del año anterior ya finalizado y el nuevo sin crear) devuelve la
// del año anterior aunque esté `finished`: así se puede reabrir y corregir sus
// resultados. Con la edición nueva creada, vale la nueva. El Mid Master (`kind`) sigue
// el mismo criterio desde 2027.
export function pickPanelFinalMasterEdition<T extends EditionLike>(
  editions: T[],
  options: { override: number | null; arYear: number },
  kind: MasterKind = "final",
): T | null {
  const current = pickCurrentFinalMasterEdition(editions, options, kind)
  if (current || options.override !== null) return current
  return (
    editions
      .filter((e) => panelMasterKind(e) === kind && e.year === options.arYear - 1)
      .sort((a, b) => b.year - a.year)[0] ?? null
  )
}

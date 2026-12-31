// Los dos Master que se arman desde el panel con el mismo flujo (inscriptos, cuadros,
// publicar, finalizar): el Final Master y, desde 2027, el Mid Master (S8). El Mid Master
// de 2026 se cargó por fuera y conserva su pantalla.

import { usesRules2027 } from "@/lib/circuito/season"
import { FINAL_MASTER_SLUG_PREFIX } from "./categories"

export type MasterKind = "final" | "mid"

export const MASTER_KINDS: Record<MasterKind, { name: string; slugPrefix: string; path: string }> = {
  final: { name: "Final Master", slugPrefix: FINAL_MASTER_SLUG_PREFIX, path: "/panel-circuito/final-master" },
  mid: { name: "Mid Master", slugPrefix: "mid-master-", path: "/panel-circuito" },
}

export const masterSlug = (kind: MasterKind, year: number) => `${MASTER_KINDS[kind].slugPrefix}${year}`

/** Dónde se maneja una categoría de ese Master en el panel. */
export const masterCategoryPath = (kind: MasterKind, slug: string) =>
  kind === "final" ? `${MASTER_KINDS.final.path}/${slug}` : `/panel-circuito/categorias/${slug}`

/** Cuál de los dos es una edición, o null si no se arma desde el panel. */
export function panelMasterKind({ slug, year }: { slug: string; year: number }): MasterKind | null {
  if (slug.startsWith(MASTER_KINDS.final.slugPrefix)) return "final"
  return usesRules2027(year) && slug.startsWith(MASTER_KINDS.mid.slugPrefix) ? "mid" : null
}

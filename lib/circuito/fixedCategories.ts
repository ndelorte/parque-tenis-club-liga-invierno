// Categorías fijas del Circuito del Parque por temporada
// (reglas-circuito-del-parque.md). Dato puro (sin acceso a Supabase) para que
// lo puedan importar tanto componentes de servidor como de cliente —
// lib/data/circuito arrastra lib/supabase/server (next/headers), que rompe en
// componentes cliente.

import { usesRules2027 } from "./season"

export interface RankedCategory {
  name: string
  slug: string
  type: "single" | "dobles"
}

// Las 13 de 2026 (respuesta a OQ-23). También las usan los imports históricos.
export const CIRCUITO_FIXED_CATEGORIES: RankedCategory[] = [
  { name: "Caballeros Primera", slug: "caballeros-primera-single", type: "single" },
  { name: "Caballeros Intermedia", slug: "caballeros-intermedia-single", type: "single" },
  { name: "Caballeros Segunda", slug: "caballeros-segunda-single", type: "single" },
  { name: "Caballeros Tercera", slug: "caballeros-tercera-single", type: "single" },
  { name: "Caballeros +50", slug: "caballeros-mas50-single", type: "single" },
  { name: "Damas Primera", slug: "damas-primera-single", type: "single" },
  { name: "Damas Segunda", slug: "damas-segunda-single", type: "single" },
  { name: "Caballeros Primera", slug: "caballeros-primera-dobles", type: "dobles" },
  { name: "Caballeros Intermedia", slug: "caballeros-intermedia-dobles", type: "dobles" },
  { name: "Caballeros Segunda", slug: "caballeros-segunda-dobles", type: "dobles" },
  { name: "Damas Primera", slug: "damas-primera-dobles", type: "dobles" },
  { name: "Damas Segunda", slug: "damas-segunda-dobles", type: "dobles" },
  { name: "Doble Mixto Intermedia", slug: "mixto-intermedia-dobles", type: "dobles" },
]

// Las 18 de 2027 (D42), en orden fijo por nivel. Las que ya existían en 2026
// conservan nombre y slug, así siguen siendo la misma categoría.
export const CIRCUITO_CATEGORIES_2027: RankedCategory[] = [
  { name: "Caballeros Primera", slug: "caballeros-primera-single", type: "single" },
  { name: "Caballeros Intermedia", slug: "caballeros-intermedia-single", type: "single" },
  { name: "Caballeros Segunda", slug: "caballeros-segunda-single", type: "single" },
  { name: "Caballeros Tercera", slug: "caballeros-tercera-single", type: "single" },
  { name: "Caballeros +50 Primera", slug: "caballeros-mas50-primera-single", type: "single" },
  { name: "Caballeros +50 Segunda", slug: "caballeros-mas50-segunda-single", type: "single" },
  { name: "Damas Primera", slug: "damas-primera-single", type: "single" },
  { name: "Damas Intermedia", slug: "damas-intermedia-single", type: "single" },
  { name: "Damas Segunda", slug: "damas-segunda-single", type: "single" },
  { name: "Caballeros Primera", slug: "caballeros-primera-dobles", type: "dobles" },
  { name: "Caballeros Intermedia", slug: "caballeros-intermedia-dobles", type: "dobles" },
  { name: "Caballeros Segunda", slug: "caballeros-segunda-dobles", type: "dobles" },
  { name: "Damas Primera", slug: "damas-primera-dobles", type: "dobles" },
  { name: "Damas Intermedia", slug: "damas-intermedia-dobles", type: "dobles" },
  { name: "Damas Segunda", slug: "damas-segunda-dobles", type: "dobles" },
  { name: "Doble Mixto Primera", slug: "mixto-primera-dobles", type: "dobles" },
  { name: "Doble Mixto Intermedia", slug: "mixto-intermedia-dobles", type: "dobles" },
  { name: "Doble Mixto Segunda", slug: "mixto-segunda-dobles", type: "dobles" },
]

export function fixedCategoriesForYear(year: number): RankedCategory[] {
  return usesRules2027(year) ? CIRCUITO_CATEGORIES_2027 : CIRCUITO_FIXED_CATEGORIES
}

// Slug de una categoría agregada a mano: "Caballeros +50" + dobles →
// "caballeros-mas50-dobles" (mismo criterio que las fijas).
export function categorySlug(name: string, type: "single" | "dobles"): string {
  const base = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\+/g, "mas")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
  return base ? `${base}-${type}` : ""
}

// Orden fijo por nivel, con cualquier cantidad de categorías y nunca por ronda:
// primero las fijas de la temporada y, a continuación, las que se agregaron a
// mano a algún torneo (por tipo y nombre) — así una categoría nueva aparece en
// el ranking apenas suma puntos.
export function orderRankedCategories<T extends RankedCategory>(found: readonly T[], year: number): T[] {
  const levelOf = new Map(fixedCategoriesForYear(year).map((c, i) => [c.slug, i]))
  const level = (c: T) => levelOf.get(c.slug) ?? levelOf.size
  return [...found].sort(
    (a, b) =>
      level(a) - level(b) ||
      (a.type === b.type ? 0 : a.type === "single" ? -1 : 1) ||
      a.name.localeCompare(b.name, "es"),
  )
}

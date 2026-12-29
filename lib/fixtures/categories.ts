import { categorySlug } from "@/lib/circuito/fixedCategories"
import { FIXTURE_MEN, FIXTURE_WOMEN } from "./people"

// Las 18 categorías de 2027 (product/reglas-circuito-del-parque.md, "Temporada
// 2027"), en su orden por nivel. Es solo la lista de los datos de ejemplo: la
// del sitio es CIRCUITO_FIXED_CATEGORIES y todavía tiene las 13 de 2026.
// Los nombres siguen la forma de la base.
export interface FixtureCategory {
  name: string
  slug: string
  type: "single" | "dobles"
  // Inscriptos posibles, en orden de nivel: una persona o una pareja (índices
  // de la lista de jugadores: primero los hombres, después las mujeres).
  entrants: number[][]
}

const range = (from: number, count: number) => Array.from({ length: count }, (_, i) => from + i)
const singles = (from: number, count: number) => range(from, count).map((i) => [i])
const pairs = (from: number, count: number) => range(0, count).map((i) => [from + i * 2, from + i * 2 + 1])
const women = (i: number) => FIXTURE_MEN.length + i

function category(name: string, type: "single" | "dobles", entrants: number[][], slugName = name): FixtureCategory {
  return { name, slug: categorySlug(slugName, type), type, entrants }
}

const mixed = (from: number, womenFrom: number, count: number) =>
  range(0, count).map((i) => [from + i, women(womenFrom + i)])

export const FIXTURE_PLAYER_NAMES: readonly string[] = [...FIXTURE_MEN, ...FIXTURE_WOMEN]

export const FIXTURE_CATEGORIES: readonly FixtureCategory[] = [
  category("Caballeros Primera", "single", singles(0, 16)),
  category("Caballeros Intermedia", "single", singles(6, 24)),
  category("Caballeros Segunda", "single", singles(16, 32)),
  category("Caballeros Tercera", "single", singles(16, 40)),
  category("Caballeros +50 Primera", "single", singles(40, 8)),
  category("Caballeros +50 Segunda", "single", singles(46, 10)),
  category("Damas Primera", "single", singles(women(0), 8)),
  category("Damas Intermedia", "single", singles(women(4), 12)),
  category("Damas Segunda", "single", singles(women(10), 14)),
  category("Caballeros Primera", "dobles", pairs(0, 8)),
  category("Caballeros Intermedia", "dobles", pairs(8, 12)),
  category("Caballeros Segunda", "dobles", pairs(20, 16)),
  category("Damas Primera", "dobles", pairs(women(0), 5)),
  category("Damas Intermedia", "dobles", pairs(women(4), 6)),
  category("Damas Segunda", "dobles", pairs(women(8), 8)),
  category("Doble Mixto Primera", "dobles", mixed(0, 0, 8), "Mixto Primera"),
  category("Doble Mixto Intermedia", "dobles", mixed(10, 6, 10), "Mixto Intermedia"),
  category("Doble Mixto Segunda", "dobles", mixed(30, 12, 12), "Mixto Segunda"),
]

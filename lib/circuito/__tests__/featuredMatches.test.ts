import { describe, expect, it } from "vitest"
import { selectFeaturedMatches, type FeaturedCategoryInput } from "../featuredMatches"
import { CIRCUITO_CATEGORIES_2027 } from "../fixedCategories"
import { TO_CONFIRM_NAME } from "../toConfirm"
import type { DrawInput } from "@/lib/fixtures/circuitoDraw"
import { drawCategory } from "./drawCategory"

type Input = FeaturedCategoryInput & ReturnType<typeof drawCategory>

const category = (slug: string, size: number, round: number, played: number, zoneTie?: DrawInput["zoneTie"]): Input => ({
  ...CIRCUITO_CATEGORIES_2027.find((c) => c.slug === slug)!,
  drawSize: size,
  ...drawCategory(size, round, played, { zoneTie, key: slug }),
})
const summary = (categories: Input[]) =>
  selectFeaturedMatches(categories, 2027).map(({ category: c, match, label }) => {
    const known = [match.participant_a_id, match.participant_b_id].filter(Boolean).length
    return `${c.slug}: ${label} (${known})`
  })

const FIRST = "caballeros-primera-single"
const SECOND = "caballeros-segunda-single"
const LADIES = "damas-primera-single"

describe("selectFeaturedMatches: de semifinal en adelante", () => {
  it("todas las categorías, en su orden fijo, y cada partido con su ronda", () => {
    expect(summary([category(LADIES, 8, 3, 0), category(FIRST, 8, 2, 0), category(SECOND, 16, 2, 0)])).toEqual([
      `${FIRST}: Semifinales (2)`,
      `${FIRST}: Semifinales (2)`,
      `${LADIES}: Final (2)`,
    ])
  })

  it("conviven la semifinal pendiente y la final con un solo finalista", () => {
    expect(summary([category(FIRST, 8, 2, 1)])).toEqual([`${FIRST}: Semifinales (2)`, `${FIRST}: Final (1)`])
  })

  it("una semifinal con un solo jugador conocido entra; sin ninguno, no", () => {
    // Un cuarto jugado: un semifinalista. La otra semi y la final siguen vacías.
    expect(summary([category(FIRST, 8, 1, 1)])).toEqual([`${FIRST}: Semifinales (1)`])
  })

  it("'A confirmar' no es un jugador conocido", () => {
    const c = category(FIRST, 8, 1, 1)
    const semi = c.matches.find((m) => m.bracket === "main" && m.round_number === 2 && (m.participant_a_id || m.participant_b_id))!
    const placeholder = semi.participant_a_id ?? semi.participant_b_id
    const participants = c.participants.map((p) =>
      p.id === placeholder ? { ...p, player_id: null, display_name: TO_CONFIRM_NAME } : p,
    )
    const labels = selectFeaturedMatches([{ ...c, participants }], 2027).map((f) => f.label)
    expect(labels).not.toContain("Semifinales")
  })

  it("los formatos de zona también llegan a semifinales y final", () => {
    expect(summary([category(FIRST, 4, 2, 0), category(LADIES, 6, 2, 1)])).toEqual([
      `${FIRST}: Final (2)`,
      `${LADIES}: Semifinales (2)`,
    ])
  })

  it("sin tope", () => {
    const all = CIRCUITO_CATEGORIES_2027.map((c) => category(c.slug, 8, 2, 0))
    expect(selectFeaturedMatches(all, 2027)).toHaveLength(36)
  })
})

describe("selectFeaturedMatches: ninguna categoría llegó a semifinales", () => {
  it("el próximo partido del preclasificado 1 de cada categoría", () => {
    const categories = [category(LADIES, 16, 1, 0), category(FIRST, 32, 1, 0)]
    const featured = selectFeaturedMatches(categories, 2027)
    expect(featured.map((f) => [f.category.slug, f.label, f.round.label])).toEqual([
      [FIRST, "Primer preclasificado", "16avos de final"],
      [LADIES, "Primer preclasificado", "Octavos de final"],
    ])
    for (const { category: c, match } of featured) {
      expect([match.participant_a_id, match.participant_b_id]).toContain(`${c.slug}-p1`)
    }
  })

  it("un pase libre no es un partido: va el cruce siguiente, aunque espere rival", () => {
    const [featured] = selectFeaturedMatches([category(FIRST, 27, 1, 0)], 2027)
    expect(featured.match.round_number).toBe(2)
    expect(featured.match.participant_a_id).toBe(`${FIRST}-p1`)
    expect(featured.match.participant_b_id).toBeNull()
  })

  it("en una zona, el de fecha más cercana; sin fechas, el primero del cuadro", () => {
    const c = category(FIRST, 5, 1, 0)
    const mine = c.matches.filter((m) => [m.participant_a_id, m.participant_b_id].includes(`${FIRST}-p1`))
    expect(selectFeaturedMatches([c], 2027).map((f) => f.match.id)).toEqual([mine[0].id])

    const dates = new Map([[mine[2].id, "2027-06-12"], [mine[1].id, "2027-06-19"]])
    const matches = c.matches.map((m) => ({ ...m, scheduled_date: dates.get(m.id) ?? null }))
    expect(selectFeaturedMatches([{ ...c, matches }], 2027).map((f) => f.match.id)).toEqual([mine[2].id])
  })

  it("sin preclasificado 1, o ya eliminado, la categoría no aporta nada", () => {
    const c = category(FIRST, 16, 1, 0)
    const unseeded = { ...c, participants: c.participants.map((p) => ({ ...p, seed: null })) }
    expect(selectFeaturedMatches([unseeded], 2027)).toEqual([])

    const first = c.matches.find((m) => m.bracket === "main" && m.participant_a_id === `${FIRST}-p1`)!
    const lost = c.matches.map((m) => (m.id === first.id ? { ...m, winner_id: m.participant_b_id, score: "4-6 4-6" } : m))
    expect(selectFeaturedMatches([{ ...c, matches: lost }], 2027)).toEqual([])
  })

  it("empate a definir en la zona: no hay final para destacar hasta que lo define el organizador", () => {
    expect(summary([category(FIRST, 4, 1, 6, { place: 1 })])).toEqual([])
    expect(summary([category(FIRST, 4, 2, 0, { place: 1, resolved: true })])).toEqual([`${FIRST}: Final (2)`])
  })
})

describe("selectFeaturedMatches: nada para mostrar", () => {
  it("sin categorías, sin sortear o todo terminado", () => {
    expect(selectFeaturedMatches([], 2027)).toEqual([])
    expect(selectFeaturedMatches([{ ...category(FIRST, 8, 1, 0), drawSize: null, matches: [] }], 2027)).toEqual([])
    expect(selectFeaturedMatches([category(FIRST, 8, 3, 1), category(LADIES, 4, 2, 1)], 2027)).toEqual([])
  })
})

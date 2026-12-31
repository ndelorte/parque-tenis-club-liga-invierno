import { describe, expect, it } from "vitest"
import {
  americanoCategoryRows,
  americanoHref,
  americanoRegistrationFacts,
  americanoSlug,
  buildAmericanoPage,
  buildAmericanosPage,
  hasOwnPage,
  isPlannedAmericano,
  modalityText,
  modalityWithPair,
  parseAmericanoSlug,
  type PublicAmericano,
  type PublicAmericanoResult,
} from "../americanoPages"
import type { AmericanoStep } from "../americanos"
import { AMERICANOS_CALENDAR_2027 } from "../calendar2027"

const given = (over: Partial<PublicAmericano> & Pick<PublicAmericano, "date" | "kind">, ...slugs: string[]): PublicAmericano => ({
  id: `${over.kind}-${over.date}`,
  status: "upcoming",
  registration_open: false,
  registration_closes_on: null,
  winner_team: null,
  categories: slugs.map((slug) => ({ id: `id-${slug}`, slug })),
  ...over,
})
const DOBLE = { date: "2027-03-24", kind: "doble" } as const
const SINGLE = { date: "2027-03-26", kind: "single" } as const
const MIXTO = { date: "2027-04-02", kind: "mixto" } as const
const ANIVERSARIO = { date: "2027-10-03", kind: "aniversario" } as const

describe("dirección", () => {
  it("sale de la fecha y la modalidad, y vuelve a ellas", () => {
    expect(americanoSlug(DOBLE)).toBe("doble-24-marzo-2027")
    expect(americanoHref(MIXTO)).toBe("/circuito-del-parque/americanos/mixto-2-abril-2027")
    const withPage = AMERICANOS_CALENDAR_2027.filter((a) => a.kind !== "aniversario")
    for (const a of withPage) expect(parseAmericanoSlug(americanoSlug(a))).toEqual(a)
    expect(new Set(withPage.map(americanoSlug)).size).toBe(withPage.length)
  })

  it("otra forma de escribirla no es una dirección, y el Aniversario no tiene", () => {
    for (const slug of [
      "doble-24-marzo",
      "doble-024-marzo-2027",
      "doble-31-febrero-2027",
      "doble-02-abril-2027",
      "doble-24-brumario-2027",
      "triple-24-marzo-2027",
      "Doble-24-marzo-2027",
      "aniversario-3-octubre-2027",
      "",
    ])
      expect(parseAmericanoSlug(slug)).toBeNull()
  })

  it("distingue una fecha del calendario de una que no existe", () => {
    expect(isPlannedAmericano(DOBLE)).toBe(true)
    expect(isPlannedAmericano({ ...DOBLE, kind: "single" })).toBe(false)
  })
})

describe("modalidad y categorías", () => {
  it("nombra lo que se juega", () => {
    expect(modalityText(given(DOBLE, "caballeros-segunda-dobles", "caballeros-intermedia-dobles"))).toBe("Doble caballeros")
    expect(modalityText(given(SINGLE, "damas-segunda-single", "caballeros-mas50-primera-single", "caballeros-tercera-single"))).toBe(
      "Single caballeros, caballeros +50 y damas",
    )
    expect(modalityWithPair(given(MIXTO, "mixto-segunda-dobles"))).toBe("Doble mixto, en pareja")
    expect(modalityWithPair(given(SINGLE, "damas-segunda-single"))).toBe("Single damas")
    expect(modalityText(given(DOBLE))).toBe("Doble")
  })

  it("van en el orden del Circuito, con el id que tienen en el americano", () => {
    const rows = americanoCategoryRows(given(DOBLE, "damas-segunda-dobles", "caballeros-segunda-dobles", "caballeros-primera-dobles"))
    expect(rows.map((r) => r.id)).toEqual(["id-caballeros-primera-dobles", "id-caballeros-segunda-dobles", "id-damas-segunda-dobles"])
  })
})

describe("página de la temporada", () => {
  it("sin ninguno creado están las diez fechas del calendario, sin enlaces", () => {
    const { year, open, dates } = buildAmericanosPage([], 2027)
    expect(year).toBe(2027)
    expect(open).toEqual([])
    expect(dates).toHaveLength(10)
    expect(dates.map((d) => d.date)).toEqual(AMERICANOS_CALENDAR_2027.map((a) => a.date))
    expect(dates.every((d) => d.href === null && d.winner === null)).toBe(true)
    expect(dates.map((d) => [d.day, d.name, d.state]).slice(0, 2)).toEqual([
      ["24 mar", "Doble", "upcoming"],
      ["26 mar", "Single", "upcoming"],
    ])
    expect(dates.find((d) => d.date === ANIVERSARIO.date)).toMatchObject({ name: "Aniversario", state: "anniversary" })
  })

  it("cada una con su estado; solo la abierta y la publicada llevan enlace", () => {
    const created = [
      given({ ...DOBLE, status: "finished" }, "caballeros-segunda-dobles"),
      given(SINGLE, "damas-segunda-single"), // creado, sin abrir
      given({ ...MIXTO, registration_open: true, registration_closes_on: "2027-03-30" }, "mixto-segunda-dobles"),
      given({ date: "2027-04-10", kind: "single" }), // fuera del calendario
    ]
    const { open, dates } = buildAmericanosPage(created, 2027)
    expect(dates).toHaveLength(11)
    expect(dates.slice(0, 4).map((d) => [d.state, d.href])).toEqual([
      ["finished", "/circuito-del-parque/americanos/doble-24-marzo-2027"],
      ["upcoming", null],
      ["registration_open", "/circuito-del-parque/americanos/mixto-2-abril-2027"],
      ["upcoming", null],
    ])
    expect(open).toEqual([
      {
        id: created[2].id,
        weekday: "Viernes",
        day: "2 de abril",
        name: "Americano mixto",
        detail: "Inscripción abierta. Doble mixto, en pareja. Cierra el martes 30 de marzo.",
        href: "/circuito-del-parque/americanos/mixto-2-abril-2027",
      },
    ])
    // Las categorías del que no abrió no se adelantan.
    expect(JSON.stringify(dates)).not.toMatch(/damas/i)
  })

  it("los abiertos van todos arriba, por fecha", () => {
    const open = [MIXTO, SINGLE, DOBLE].map((a) => given({ ...a, registration_open: true }))
    expect(buildAmericanosPage(open, 2027).open.map((o) => o.day)).toEqual(["24 de marzo", "26 de marzo", "2 de abril"])
  })

  it("el equipo ganador del Aniversario, sin página propia", () => {
    const row = (winner_team: string | null) =>
      buildAmericanosPage([given({ ...ANIVERSARIO, status: "finished", winner_team })], 2027).dates.find((d) => d.state === "anniversary")
    expect(row("Los Lapachos")).toMatchObject({ winner: "Los Lapachos", href: null })
    expect(row(null)).toMatchObject({ winner: null, href: null })
    expect(hasOwnPage({ ...given(ANIVERSARIO), status: "finished" })).toBe(false)
  })

  it("antes de 2027 muestra la primera temporada; después, la del año si tiene fechas y si no la última", () => {
    expect(buildAmericanosPage([], 2026).year).toBe(2027)
    expect(buildAmericanosPage([], 2028).year).toBe(2027)
    const next = buildAmericanosPage([given({ date: "2028-03-20", kind: "single" })], 2028)
    expect([next.year, next.dates.length]).toEqual([2028, 1])
  })
})

describe("página de un americano", () => {
  const results = (slug: string, ...list: [AmericanoStep, ...string[]][]): PublicAmericanoResult[] =>
    list.map(([step, ...players]) => ({ categoryId: `id-${slug}`, step, players }))
  const finished = (page: ReturnType<typeof buildAmericanoPage>) => {
    if (page?.state !== "finished") throw new Error("no está publicado")
    return page
  }

  it("sin abrir, o cerrado sin publicar, no tiene; tampoco el Aniversario", () => {
    expect(buildAmericanoPage(given(DOBLE, "caballeros-segunda-dobles"), [])).toBeNull()
    expect(buildAmericanoPage(given({ ...ANIVERSARIO, status: "finished", winner_team: "Los Lapachos" }), [])).toBeNull()
  })

  it("con la inscripción abierta: datos, aviso y categorías, y nada de los resultados", () => {
    const page = buildAmericanoPage(
      given(
        { ...DOBLE, registration_open: true, registration_closes_on: "2027-03-20" },
        "caballeros-segunda-dobles",
        "caballeros-intermedia-dobles",
      ),
      results("caballeros-segunda-dobles", ["champion", "Lapacho Ciro", "Ceibo Juan"]),
    )
    expect(page).toEqual({
      state: "open",
      name: "Americano de dobles",
      facts: ["Miércoles 24 de marzo", "Doble caballeros", "Suma puntos para el Ranking y la Carrera", "Cierra el sábado 20 de marzo"],
      notice: "Se juega en pareja: alcanza con que se anote uno de los dos. La inscripción se paga en el club.",
      groups: [
        {
          title: "Doble Caballeros",
          levels: [
            { id: "id-caballeros-intermedia-dobles", label: "Intermedia" },
            { id: "id-caballeros-segunda-dobles", label: "Segunda" },
          ],
        },
      ],
    })
    const single = buildAmericanoPage(given({ ...SINGLE, registration_open: true }, "damas-segunda-single"), [])
    expect(single).toMatchObject({ notice: "La inscripción se paga en el club.", name: "Americano de single" })
  })

  it("publicado: escalones con sus puntos, y la categoría sin resultados no figura ni se cuenta", () => {
    const americano = given({ ...DOBLE, status: "finished" }, "caballeros-segunda-dobles", "damas-segunda-dobles")
    const page = finished(
      buildAmericanoPage(
        americano,
        results(
          "caballeros-segunda-dobles",
          ["semifinal", "Tala Bruno", "Ceibo Pablo"],
          ["champion", "Rivas Juan", "Salas Martín"],
          ["semifinal", "Aromo Tomás", "Sauce Iván"],
          ["runner_up", "Paz Ariel", "Sosa Emiliano"],
        ),
      ),
    )
    expect(page.facts).toEqual(["Miércoles 24 de marzo", "Doble caballeros", "1 categoría, 4 parejas"])
    expect(page.categories).toHaveLength(1)
    const [category] = page.categories
    expect([category.group, category.level, category.championPoints]).toEqual(["Doble Caballeros", "Segunda", "puntos a cada uno"])
    expect(category.steps.map((s) => [s.label, s.points, s.entrants.map((e) => e.join(" y "))])).toEqual([
      ["Campeones", 250, ["Rivas Juan y Salas Martín"]],
      ["Subcampeones", 160, ["Paz Ariel y Sosa Emiliano"]],
      ["Semifinal", 100, ["Aromo Tomás y Sauce Iván", "Tala Bruno y Ceibo Pablo"]],
    ])
  })

  it("singular y plural, y en femenino donde juegan solo damas", () => {
    const labels = (kind: "single" | "doble" | "mixto", slug: string, ...list: [AmericanoStep, ...string[]][]) => {
      const page = finished(buildAmericanoPage(given({ date: "2027-03-24", kind, status: "finished" }, slug), results(slug, ...list)))
      return [page.facts[2], page.categories[0].championPoints, ...page.categories[0].steps.map((s) => s.label)]
    }
    expect(labels("single", "caballeros-segunda-single", ["champion", "A"], ["runner_up", "B"], ["participant", "C"])).toEqual([
      "1 categoría, 3 jugadores",
      "puntos",
      "Campeón",
      "Subcampeón",
      "Participó",
    ])
    expect(labels("single", "damas-segunda-single", ["champion", "A"], ["participant", "C"], ["participant", "D"])).toEqual([
      "1 categoría, 3 jugadores",
      "puntos",
      "Campeona",
      "Participaron",
    ])
    expect(labels("doble", "damas-segunda-dobles", ["champion", "A", "B"], ["runner_up", "C", "D"])).toEqual([
      "1 categoría, 2 parejas",
      "puntos a cada una",
      "Campeonas",
      "Subcampeonas",
    ])
    expect(labels("mixto", "mixto-segunda-dobles", ["champion", "A", "B"])).toEqual(["1 categoría, 1 pareja", "puntos a cada uno", "Campeones"])
  })
})

describe("datos del formulario", () => {
  it("abierta, con el cierre si está cargado; cerrada, sin nombrar las categorías", () => {
    const open = given({ ...DOBLE, registration_open: true, registration_closes_on: "2027-03-20" }, "caballeros-segunda-dobles")
    expect(americanoRegistrationFacts(open)).toEqual([
      "Miércoles 24 de marzo",
      "Doble caballeros",
      "Suma puntos para el Ranking",
      "Cierra el sábado 20 de marzo",
    ])
    expect(americanoRegistrationFacts({ ...open, registration_open: false })).toEqual(["Miércoles 24 de marzo", "Doble"])
  })
})

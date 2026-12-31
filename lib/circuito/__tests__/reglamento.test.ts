import { describe, expect, it } from "vitest"
import { AMERICANOS_THAT_COUNT } from "../americanoPoints"
import { AMERICANO_STEPS } from "../americanos"
import { CIRCUITO_CALENDAR_2027 } from "../calendar2027"
import { CIRCUITO_CATEGORIES_2027 } from "../fixedCategories"
import { CIRCUITO_FORMAT_SPEC } from "../formatSpec"
import { pointsForInstance, type CircuitoInstance } from "../pointsTable"
import { REGLAMENTO, REGLAMENTO_INTRO } from "../reglamento"
import { categoryFullName } from "../tournamentLanding"

const section = (id: string) => REGLAMENTO.find((s) => s.id === id)!
const rows = (id: string) => section(id).table!.rows
const allText = [REGLAMENTO_INTRO, JSON.stringify(REGLAMENTO)].join(" ")

describe("reglamento: coincide con las reglas del código", () => {
  it("categorías 2027, en el orden fijo", () => {
    const listed = rows("categorias").flatMap(([mode, levels]) => levels.split(", ").map((level) => `${mode} ${level}`))
    expect(listed).toEqual(CIRCUITO_CATEGORIES_2027.map(categoryFullName))
  })

  it("calendario 2027, con los Grand Slam marcados", () => {
    const month = (n: number) => new Intl.DateTimeFormat("es-AR", { month: "long" }).format(new Date(2027, n - 1, 15))
    const expected = Array.from({ length: 12 }, (_, i) => [
      month(i + 1),
      CIRCUITO_CALENDAR_2027.filter((t) => t.month === i + 1)
        .map((t) => (t.isGrandSlam ? `${t.name} (Grand Slam)` : t.name))
        .join(" y "),
    ])
    expect(rows("calendario").map(([name, tournaments]) => [name.toLowerCase(), tournaments])).toEqual(expected)
  })

  it("puntos de cada instancia", () => {
    const instances: CircuitoInstance[] = [
      "champion",
      "runner_up",
      "semifinalist",
      "quarterfinalist",
      "round_of_16",
      "round_of_32_plus",
    ]
    expect(rows("puntos").map(([, normal, grandSlam]) => [Number(normal), Number(grandSlam)])).toEqual(
      instances.map((i) => [pointsForInstance(i, false), pointsForInstance(i, true)]),
    )
  })

  it("puntos de los americanos y cuántos cuentan", () => {
    const text = section("puntos").rules.find((r) => r.term === "Americanos")!.text
    const numbers = [...text.matchAll(/\d+/g)].map(Number)
    expect(numbers).toEqual([...AMERICANO_STEPS.map((s) => s.points), AMERICANOS_THAT_COUNT])
  })

  it("un formato por cada tramo de inscriptos", () => {
    const label = ({ minN, maxN }: { minN: number; maxN: number | null }) =>
      maxN === null ? `${minN} o más` : minN === maxN ? `${minN}` : `${minN} o ${maxN}`
    expect(rows("formato").map(([n]) => n)).toEqual(CIRCUITO_FORMAT_SPEC.drawRules.map(label))
  })
})

describe("reglamento: lo que no se publica", () => {
  it("sin notas internas, temas abiertos ni temas fuera de la web", () => {
    const banned = /\bOQ-|\bD\d{2}\b|a definir|pendiente|parque coin|sponsor|premio|ascen|online|panel|\.ts\b/i
    expect(allText.match(banned)).toBeNull()
  })

  it("sin el mínimo de inscriptos ni el motivo del repechaje (los sacó el dueño)", () => {
    expect(allText).not.toMatch(/mínimo de inscriptos|menos de \d+ inscriptos|no se juega ese mes|al menos dos partidos/i)
    expect(section("categorias").rules).toEqual([])
    expect(section("repechaje").rules.find((r) => r.term === "Puntos")?.text).toBe("No da puntos.")
  })
})

describe("reglamento: estructura", () => {
  it("anclas únicas y válidas, y tablas con todas sus celdas", () => {
    const ids = REGLAMENTO.map((s) => s.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const id of ids) expect(id).toMatch(/^[a-z][a-z-]*$/)
    for (const { table } of REGLAMENTO) {
      for (const row of table?.rows ?? []) expect(row).toHaveLength(table!.columns.length)
    }
  })
})

it("puntos por W.O., pase libre y zonas: lo que hace el cálculo de 2027", () => {
  const text = (id: string, term: string) => section(id).rules.find((r) => r.term === term)?.text
  expect(text("partidos", "W.O.")).toContain("Quien no se presenta a su primer partido no suma puntos; en las zonas, alcanza con jugar uno. Tampoco quien no jugó ningún partido.")
  expect(text("puntos", "Torneo en juego")).toMatch(/sin jugar y pierde su primer partido suma los de la ronda a la que llegó/)
  expect(text("puntos", "Torneo en juego")).toContain("con 5 inscriptos, al terminar")
  expect(text("partidos", "W.O.")).toContain("Tampoco quien no jugó ningún partido.")
  expect(text("masters", "En dobles")).toContain("hasta completar 8 parejas")
})

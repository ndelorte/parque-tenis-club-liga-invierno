import { describe, expect, it } from "vitest"
import { buildRegistrationsPanel } from "../panel"

const categories = [
  { id: "seg", name: "Caballeros Segunda", slug: "segunda", type: "single" as const, draw_size: 8 },
  { id: "dob", name: "Caballeros Segunda", slug: "segunda-dobles", type: "dobles" as const, draw_size: null },
]
const players = [
  { id: "ana", displayName: "Salas Ana" },
  { id: "bea", displayName: "Rivas Bea" },
]
const participants = [
  { id: "x1", category_id: "seg", player_id: "ana", player_2_id: null, display_name: "Salas Ana" },
  { id: "x2", category_id: "seg", player_id: null, player_2_id: null, display_name: "A confirmar" },
]
type Registration = Parameters<typeof buildRegistrationsPanel>[0]["registrations"][number]
const registration = (id: string, playerName: string, ...entries: Partial<Registration["entries"][number]>[]): Registration => ({
  id,
  playerName,
  contactPhone: "11 5555 0142",
  createdAt: "2027-01-21T13:32:00Z",
  entries: entries.map((e, i) => ({
    id: `${id}-${i}`,
    categoryId: "seg",
    partnerName: null,
    status: "pending" as const,
    paid: false,
    participantId: null,
    ...e,
  })),
})
const build = (registrations: Registration[], titles = new Map<string, Map<string, number>>()) =>
  buildRegistrationsPanel({ registrations, categories, participants, players, titles })

describe("panel de inscripciones", () => {
  it("ordena las categorías del envío como el torneo, cuenta por estado y sugiere por persona sin elegir a nadie", () => {
    const model = build([
      registration("r1", "Ana Salas", { categoryId: "dob", partnerName: "Rivas" }, { categoryId: "seg" }),
      registration("r2", "Otra Persona", { status: "rejected" }),
    ])
    expect(model.counts).toEqual({ pending: 2, confirmed: 0, rejected: 1 })
    const [first, second] = model.registrations
    expect(first.entries.map((e) => [e.categoryId, e.names])).toEqual([
      ["seg", "Ana Salas"],
      ["dob", "Ana Salas / Rivas"],
    ])
    expect(first.suggestions.players).toEqual([players[0]])
    expect(first.entries[1].partnerSuggestions.players).toEqual([players[1]])
    expect(second.suggestions).toEqual({ players: [], tooMany: false })
  })

  it("cada categoría dice cuántos inscriptos tiene (también los cargados a mano) y si ya se sorteó", () => {
    expect(build([]).categories.map((c) => [c.name, c.participants, c.hasBracket])).toEqual([
      ["Single Caballeros Segunda", 2, true],
      ["Doble Caballeros Segunda", 0, false],
    ])
  })

  it("marca la pareja repetida y la persona repetida, con el nombre de la otra", () => {
    const { registrations } = build([
      registration("r1", "Salas Ana", {}, { categoryId: "dob", partnerName: "Rivas Bea" }),
      registration("r2", "Ana Salas", {}),
      registration("r3", "Bea Rivas", { categoryId: "dob", partnerName: "Ana Salas" }),
    ])
    expect(registrations.map((r) => r.entries.map((e) => e.duplicates))).toEqual([
      [["Ana Salas"], ["Bea Rivas / Ana Salas"]],
      [["Salas Ana"]],
      [["Salas Ana / Rivas Bea"]],
    ])
  })

  it("aviso de ascenso: con 2 títulos en esa categoría, en la lista y en la ya confirmada", () => {
    const titles = new Map([["segunda", new Map([["ana", 2], ["bea", 1]])]])
    const model = build([registration("r1", "Ana", { status: "confirmed", participantId: "x1" })], titles)
    expect(model.categories.map((c) => c.promotionIds)).toEqual([["ana"], []])
    expect(model.registrations[0].entries[0]).toMatchObject({ participantName: "Salas Ana", promoted: ["Salas Ana"] })
  })

  it("confirmada sin vínculo con un inscripto: avisa; sin la migración 031 no lo sabe y no avisa", () => {
    const missing = (participantId: string | null | undefined, status: "confirmed" | "pending" = "confirmed") =>
      build([registration("r1", "Ana", { status, participantId })]).registrations[0].entries[0].participantMissing
    expect(missing(null)).toBe(true)
    expect(missing(undefined)).toBe(false)
    expect(missing("x1")).toBe(false)
    expect(missing(null, "pending")).toBe(false)
  })
})

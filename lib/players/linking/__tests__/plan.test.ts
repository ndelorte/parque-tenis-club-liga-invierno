import { describe, expect, it } from "vitest"
import { resolveName } from "../match"
import { planInterparqueLinks, planMidMasterLinks, type MidMasterRow } from "../plan"

const players = [
  { id: "p1", displayName: "Pérez Juan" },
  { id: "p2", displayName: "Gómez Martín" },
  { id: "p3", displayName: "Rodríguez Hernán" },
  { id: "p4", displayName: "Lopez Ana" },
  { id: "p5", displayName: "Ana López" },
]
const categories = [
  { id: "s", type: "single", label: "Single" },
  { id: "d", type: "double", label: "Dobles" },
]
const row = (id: string, name: string, extra: Partial<MidMasterRow> = {}): MidMasterRow => ({
  id,
  name,
  category_id: "s",
  player_id: null,
  player_2_id: null,
  ...extra,
})
const plan = (participants: MidMasterRow[], decisions?: Parameters<typeof planMidMasterLinks>[0]["decisions"]) =>
  planMidMasterLinks({ participants, categories, players, decisions })
const written = (p: ReturnType<typeof plan>) => p.changes.map((c) => [c.rowId, c.column, c.playerId])

describe("resolveName", () => {
  it("mismo nombre sin importar orden, tildes ni mayúsculas", () => {
    expect(resolveName("JUAN perez", players)).toMatchObject({ kind: "same", player: { id: "p1" } })
  })
  it("parecido, varias y ninguna", () => {
    expect(resolveName("Hernan Rodrigues", players).kind).toBe("similar")
    expect(resolveName("Ana Lopez", players).kind).toBe("multiple")
    expect(resolveName("Nadie Conocido", players).kind).toBe("none")
  })
})

describe("planMidMasterLinks", () => {
  it("vincula la única coincidencia por mismo nombre; el resto va al informe", () => {
    const result = plan([row("a", "Juan Perez"), row("b", "Hernan Rodrigues"), row("c", "Ana Lopez"), row("e", "Nadie Acá")])
    expect(written(result)).toEqual([["a", "player_id", "p1"]])
    expect(result.issues.map((i) => [i.rowId, i.kind])).toEqual([["b", "review"], ["c", "multiple"], ["e", "none"]])
    expect(result.issues[0].detail).toContain("p3")
  })

  it("empareja cada jugador de una pareja y deja 'A confirmar' sin vincular", () => {
    const result = plan([
      row("a", "Juan Perez / Martin Gomez", { category_id: "d" }),
      row("b", "Hernan Rodriguez / A confirmar", { category_id: "d" }),
    ])
    expect(written(result)).toEqual([["a", "player_id", "p1"], ["a", "player_2_id", "p2"], ["b", "player_id", "p3"]])
    expect(result.issues).toEqual([])
  })

  it("excluye los bye", () => {
    const result = plan([row("a", "bye"), row("b", "Bye"), row("c", "A Confirmar")])
    expect(result).toEqual({ changes: [], issues: [], excluded: 3 })
  })

  it("respeta el índice único: ni contra un vínculo puesto ni entre dos propuestas", () => {
    const taken = plan([row("a", "Otro", { player_id: "p1" }), row("b", "Juan Perez")])
    expect(taken.changes).toEqual([])
    expect(taken.issues.map((i) => i.kind)).toEqual(["conflict"])

    const twice = plan([row("a", "Juan Perez"), row("b", "Perez Juan")])
    expect(twice.changes).toEqual([])
    expect(twice.issues.map((i) => i.kind)).toEqual(["conflict", "conflict"])
  })

  it("el mismo jugador sí puede estar en dos categorías", () => {
    expect(plan([row("a", "Juan Perez"), row("b", "Juan Perez / X Y", { category_id: "d" })]).changes).toHaveLength(2)
  })

  it("no pisa vínculos puestos, tampoco con una decisión", () => {
    const result = plan([row("a", "Juan Perez", { player_id: "p2" })], [{ targetId: "a", playerId: "p1", player2Id: null }])
    expect(result.changes).toEqual([])
    expect(result.issues.map((i) => i.kind)).toEqual(["decision"])
  })

  it("aplica decisiones, con prioridad sobre el nombre, y rechaza ids inexistentes", () => {
    const result = plan(
      [row("a", "Juancito"), row("b", "Juan Perez"), row("c", "Otro Mas")],
      [
        { targetId: "a", playerId: "p1", player2Id: null },
        { targetId: "c", playerId: "zz", player2Id: null },
        { targetId: "nope", playerId: "p2", player2Id: null },
      ],
    )
    expect(written(result)).toEqual([["a", "player_id", "p1"]])
    expect(result.issues.map((i) => [i.rowId, i.kind])).toEqual([["c", "decision"], ["nope", "decision"], ["b", "conflict"]])
  })
})

describe("planInterparqueLinks", () => {
  it("vincula en cada edición y lista a quien no tiene ficha", () => {
    const result = planInterparqueLinks({
      players,
      rows: [
        { id: "a", edition_id: "e1", name: "Juan Pérez", label: "Edición 1", player_id: null },
        { id: "b", edition_id: "e2", name: "Juan Pérez", label: "Edición 2", player_id: null },
        { id: "c", edition_id: "e1", name: "Sin Ficha", label: "Edición 1", player_id: null },
        { id: "d", edition_id: "e1", name: "Martin Gomez", label: "Edición 1", player_id: "p9" },
      ],
    })
    expect(result.changes.map((c) => c.rowId)).toEqual(["a", "b"])
    expect(result.issues.map((i) => [i.rowId, i.kind])).toEqual([["c", "none"]])
  })

  it("la misma ficha no queda dos veces en una edición, tampoco si ya estaba vinculada", () => {
    const row = (id: string, name: string, player_id: string | null = null) => ({ id, edition_id: "e1", name, label: "Edición 1", player_id })
    const twice = planInterparqueLinks({ players, rows: [row("a", "Juan Pérez"), row("b", "Pérez Juan")] })
    expect(twice.changes).toEqual([])
    expect(twice.issues.map((i) => [i.rowId, i.kind])).toEqual([["a", "conflict"], ["b", "conflict"]])
    expect(twice.issues[0].detail).toContain("quedaría repetido en la edición")

    const taken = planInterparqueLinks({ players, rows: [row("a", "Juan Pérez"), row("b", "Otro Nombre", "p1")] })
    expect(taken.changes).toEqual([])
    expect(taken.issues.map((i) => [i.rowId, i.kind])).toEqual([["a", "conflict"]])
  })
})

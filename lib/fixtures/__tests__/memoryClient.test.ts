import { describe, expect, it } from "vitest"
import { createMemoryClient, MISSING_TABLE, type FixtureTables } from "../memoryClient"

const tables: FixtureTables = {
  players: [
    { id: "p1", display_name: "Uno" },
    { id: "p2", display_name: "Dos" },
  ],
  circuito_editions: [
    { id: "e1", slug: "a-1", year: 2026, month: 3 },
    { id: "e2", slug: "b-1", year: 2027, month: 1 },
  ],
  circuito_categories: [{ id: "c1", slug: "primera", name: "Primera" }],
  circuito_ranking_points: [
    { id: "r1", player_id: "p1", category_id: "c1", edition_id: "e1", points: 100 },
    { id: "r2", player_id: "p2", category_id: "c1", edition_id: "e2", points: 50 },
    { id: "r3", player_id: "p1", category_id: "c1", edition_id: "e2", points: 0 },
    { id: "r4", player_id: "p9", category_id: "c1", edition_id: "e2", points: null },
  ],
}
const db = createMemoryClient(tables)
const ids = (result: { data: unknown }) => (result.data as { id: string }[]).map((r) => r.id)
const points = () => db.from("circuito_ranking_points").select("*")

describe("cliente en memoria", () => {
  it("aplica los filtros y, como en SQL, null no cumple ninguna comparación", async () => {
    expect(ids(await points().eq("player_id", "p1"))).toEqual(["r1", "r3"])
    expect(ids(await points().neq("points", 100))).toEqual(["r2", "r3"])
    expect(ids(await points().gt("points", 0))).toEqual(["r1", "r2"])
    expect(ids(await points().gte("points", 50).lte("points", 50))).toEqual(["r2"])
    expect(ids(await points().lt("points", 100))).toEqual(["r2", "r3"])
    expect(ids(await points().is("points", null))).toEqual(["r4"])
    expect(ids(await points().not("points", "is", null))).toEqual(["r1", "r2", "r3"])
    expect(ids(await points().in("id", ["r1", "r4"]))).toEqual(["r1", "r4"])
    expect(ids(await points().not("id", "in", "(r1,r4)"))).toEqual(["r2", "r3"])
    expect(ids(await points().or("player_id.eq.p2,id.in.(r3,r4)"))).toEqual(["r2", "r3", "r4"])
    expect(ids(await db.from("circuito_editions").select("*").like("slug", "a-%"))).toEqual(["e1"])
    expect(ids(await db.from("circuito_editions").select("*").not("slug", "like", "a-%"))).toEqual(["e2"])
  })

  it("ordena con los nulos donde los pone Postgres y pagina", async () => {
    expect(ids(await points().order("points"))).toEqual(["r3", "r2", "r1", "r4"])
    expect(ids(await points().order("points", { ascending: false }))).toEqual(["r4", "r1", "r2", "r3"])
    expect(ids(await points().order("points", { ascending: false, nullsFirst: false }))).toEqual(["r1", "r2", "r3", "r4"])
    expect(ids(await points().order("id").range(1, 2))).toEqual(["r2", "r3"])
    expect(ids(await points().order("id").limit(1))).toEqual(["r1"])
  })

  it("embebe relaciones y filtra por ellas", async () => {
    const { data } = await db
      .from("circuito_ranking_points")
      .select("points, players(display_name), circuito_editions!inner(year)")
      .eq("circuito_editions.year", 2027)
      .order("id")
    expect(data).toEqual([
      { points: 50, players: { display_name: "Dos" }, circuito_editions: { year: 2027 } },
      { points: 0, players: { display_name: "Uno" }, circuito_editions: { year: 2027 } },
      { points: null, players: null, circuito_editions: { year: 2027 } },
    ])
  })

  it("embebe listas, alias y la relación que dice la columna", async () => {
    const liga = createMemoryClient({
      teams: [{ id: "t1", name: "Uno" }, { id: "t2", name: "Dos" }],
      rounds: [{ id: "f1" }, { id: "f2" }],
      series: [{ id: "s1", round_id: "f1", home_team_id: "t1", away_team_id: "t2" }],
    })
    const { data } = await liga
      .from("rounds")
      .select("id, series(id, home_team:teams!home_team_id(name), away_team:teams!away_team_id(name), court_matches(id))")
    expect(data).toEqual([
      { id: "f1", series: [{ id: "s1", home_team: { name: "Uno" }, away_team: { name: "Dos" }, court_matches: [] }] },
      { id: "f2", series: [] },
    ])
  })

  it("single y maybeSingle", async () => {
    const editions = () => db.from("circuito_editions").select("id")
    expect(await editions().eq("id", "e1").maybeSingle()).toMatchObject({ data: { id: "e1" }, error: null })
    expect(await editions().eq("id", "x").maybeSingle()).toMatchObject({ data: null, error: null })
    expect((await editions().eq("id", "x").single()).error?.code).toBe("PGRST116")
    expect((await editions().maybeSingle()).error?.code).toBe("PGRST116")
  })

  it("cuenta filas y corta en 1000, como PostgREST", async () => {
    const many = createMemoryClient({ t: Array.from({ length: 1200 }, (_, id) => ({ id })) })
    expect(((await many.from("t").select("id")).data as unknown[]).length).toBe(1000)
    expect(((await many.from("t").select("id").range(1000, 1999)).data as unknown[]).length).toBe(200)
    expect(await many.from("t").select("id", { count: "exact", head: true })).toEqual({ data: null, error: null, count: 1200 })
  })

  it("una columna que no existe da el error de Postgres y una tabla sin ejemplos, vacío", async () => {
    expect((await db.from("players").select("telefono")).error?.code).toBe("42703")
    expect((await db.from("players").select("*").eq("telefono", 1)).error?.code).toBe("42703")
    expect(await db.from("tournaments").select("*").eq("status", "active")).toMatchObject({ data: [], error: null })
  })

  it("lo que no está soportado falla en vez de ignorarse", async () => {
    expect(() => db.from("players").select("a->b")).toThrow(/no soportado/)
    await expect(Promise.resolve(points().or("id.fts.x"))).rejects.toThrow(/operador no soportado/)
    await expect(Promise.resolve(points().eq("circuito_editions.year", 2027))).rejects.toThrow(/!inner/)
    await expect(Promise.resolve(db.from("players").select("teams(name)"))).rejects.toThrow(/relación no soportada/)
  })

  it("una tabla que no existe da el error de la API, no una lista vacía", async () => {
    const { data, error } = await createMemoryClient({ players: MISSING_TABLE }).from("players").select("*")
    expect(data).toBeNull()
    expect(error).toMatchObject({ code: "PGRST205" })
  })

  it("no se puede escribir, y lo leído no comparte memoria con los datos", async () => {
    for (const op of ["insert", "update", "upsert", "delete"] as const) {
      expect(() => db.from("players")[op]()).toThrow(/solo lectura/)
    }
    const { data } = await db.from("players").select("*")
    ;(data as { display_name: string }[])[0].display_name = "Otro"
    expect(tables.players[0].display_name).toBe("Uno")
  })
})

/* eslint-disable @typescript-eslint/no-explicit-any -- base de datos simulada mínima, solo para este test */
import { describe, it, expect, vi } from "vitest"

type Row = Record<string, any>
const state = vi.hoisted(() => ({ tables: {} as Record<string, Row[]>, nextId: 0, failInserts: 0 }))

vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({}) }))
vi.mock("../circuito/ranking", () => ({ recalculateAndPersistCircuitRanking: async () => {} }))
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => {
    const builder = (table: string) => {
      let op: "select" | "update" | "delete" | "insert" = "select"
      let payload: any
      let single = false
      let sort: ((a: Row, b: Row) => number) | null = null
      let max = Infinity
      const filters: Array<(r: Row) => boolean> = []
      const run = () => {
        const rows = state.tables[table]
        if (op === "insert") {
          if (state.failInserts > 0) return state.failInserts--, { data: null, error: { message: "sin conexión" } }
          for (const r of payload) rows.push({ id: `${table}-${++state.nextId}`, score: null, winner_id: null, is_walkover: false, scheduled_date: null, ...r })
          return { data: null, error: null }
        }
        const matched = rows.filter((r) => filters.every((f) => f(r)))
        if (op === "update") matched.forEach((r) => Object.assign(r, payload))
        if (op === "delete") state.tables[table] = rows.filter((r) => !matched.includes(r))
        // Copias, como las devuelve la base: nadie ve cambios posteriores sin releer.
        const result = (sort ? [...matched].sort(sort) : matched).slice(0, max).map((r) => ({ ...r }))
        return { data: single ? (result[0] ?? null) : result, error: null }
      }
      const api: any = {
        select: () => api,
        insert: (p: Row[]) => ((op = "insert"), (payload = p), api),
        update: (p: Row) => ((op = "update"), (payload = p), api),
        delete: () => ((op = "delete"), api),
        eq: (c: string, v: any) => (filters.push((r) => r[c] === v), api),
        in: (c: string, v: any[]) => (filters.push((r) => v.includes(r[c])), api),
        order: (c: string, o?: { ascending?: boolean }) => ((sort = (a, b) => (o?.ascending === false ? b[c] - a[c] : a[c] - b[c])), api),
        limit: (n: number) => ((max = n), api),
        maybeSingle: () => ((single = true), api),
        then: (res: any, rej: any) => Promise.resolve(run()).then(res, rej),
      }
      return api
    }
    return { from: builder }
  },
}))

import { generateBracket } from "@/lib/circuito/generateBracket"
import { CIRCUITO_FORMAT_SPEC } from "@/lib/circuito/formatSpec"
import { repechajeSyncState } from "@/lib/circuito/repechajeSync"
import { ensureRepechajeStructure, insertCircuitoBracket, syncCircuitoBracketSlots, toBracketSlotMatch } from "../circuito/bracket"
import { LostScheduleError } from "@/lib/circuito/matchSchedule"
import { isFreePass, scheduleGroups, shownSchedule, type MatchSlotRow } from "@/lib/circuito/scheduleEditor"
import { rebuildCircuitoRepechaje, refreshRepechajeStructure, submitCircuitoMatchResult } from "../circuito/matches"
import { createAdminClient } from "@/lib/supabase/admin"

describe("refreshRepechajeStructure", () => {
  it("20 inscriptos, primeros partidos decididos con un repechaje armado con huecos: lo deja como cuadro entre los perdedores", async () => {
    const n = 20
    const participants = Array.from({ length: n }, (_, i) => ({ id: `p${i + 1}`, category_id: "c1", seed: i + 1 }))
    state.tables = {
      circuito_categories: [{ id: "c1", draw_size: n }],
      circuito_participants: participants,
      circuito_matches: [],
    }
    const db = createAdminClient() as any
    await insertCircuitoBracket(db, "c1", "main", generateBracket(participants.map((p) => ({ id: p.id, seed: p.seed })), CIRCUITO_FORMAT_SPEC))
    await ensureRepechajeStructure(db, "c1")
    await syncCircuitoBracketSlots(db, "c1", "single_elimination")

    // Se juegan 1ª y 2ª ronda SIN sincronizar el repechaje (como quedó en producción
    // con la versión anterior): solo se avanzan los ganadores del principal.
    for (const round of [1, 2]) {
      for (const m of state.tables.circuito_matches.filter((x) => x.bracket === "main" && x.round_number === round)) {
        if (m.participant_a_id && m.participant_b_id && !m.winner_id) {
          Object.assign(m, { winner_id: m.participant_a_id, score: "6-0 6-0", status: "played" })
        }
      }
      // avanza lugares del principal (sin tocar el repechaje)
      const rep = state.tables.circuito_matches.filter((x) => x.bracket === "repechaje").map((x) => ({ ...x }))
      await syncCircuitoBracketSlots(db, "c1", "single_elimination")
      // restablece el repechaje como estaba (huecos viejos)
      state.tables.circuito_matches.filter((x) => x.bracket === "repechaje").forEach((x, i) => Object.assign(x, rep[i]))
    }

    await refreshRepechajeStructure("c1")

    const r1 = state.tables.circuito_matches.filter((m) => m.bracket === "repechaje" && m.round_number === 1)
    const withBoth = r1.filter((m) => m.participant_a_id && m.participant_b_id)
    const empty = r1.filter((m) => !m.participant_a_id && !m.participant_b_id)
    expect(empty).toHaveLength(0) // ningún "por definir vs por definir" en la 1ª ronda
    const placed = r1.flatMap((m) => [m.participant_a_id, m.participant_b_id]).filter(Boolean)
    expect(placed.length).toBeGreaterThan(1)
    // cada partido con un solo jugador es un pase libre ya resuelto: el jugador está en la 2ª ronda
    const r2 = state.tables.circuito_matches.filter((m) => m.bracket === "repechaje" && m.round_number === 2).flatMap((m) => [m.participant_a_id, m.participant_b_id])
    for (const m of r1) {
      if (!(m.participant_a_id && m.participant_b_id)) expect(r2).toContain(m.participant_a_id ?? m.participant_b_id)
    }
    expect(withBoth.length).toBeLessThanOrEqual(r1.length)
  })
})

// Ninguna página corrige el repechaje al abrirse: cada acción del panel tiene
// que dejarlo al día por sí sola, también al corregir un resultado ya cargado.
describe("las acciones dejan el repechaje al día", () => {
  async function draw(n: number) {
    const participants = Array.from({ length: n }, (_, i) => ({
      id: `p${i + 1}`,
      category_id: "c1",
      seed: i + 1,
      player_id: `pl${i + 1}`,
      player_2_id: null,
      display_name: `Jugador ${i + 1}`,
    }))
    state.tables = {
      circuito_categories: [{ id: "c1", draw_size: n }],
      circuito_participants: participants,
      circuito_matches: [],
    }
    await insertCircuitoBracket(createAdminClient() as any, "c1", "main", generateBracket(participants, CIRCUITO_FORMAT_SPEC))
    await refreshRepechajeStructure("c1")
  }
  const matches = () => state.tables.circuito_matches
  const match = (bracket: string, round: number, position: number) =>
    matches().find((m) => m.bracket === bracket && m.round_number === round && m.position === position)!
  const win = (m: Row, winnerId: string) => {
    expect([m.participant_a_id, m.participant_b_id]).toContain(winnerId)
    return submitCircuitoMatchResult(m.id, winnerId === m.participant_a_id ? "6-0 6-0" : "0-6 0-6", false)
  }
  const syncState = () =>
    repechajeSyncState(
      "single_elimination",
      state.tables.circuito_participants.map((p) => ({ id: p.id, seed: p.seed })),
      (matches() as any[]).map(toBracketSlotMatch),
      new Set(),
      CIRCUITO_FORMAT_SPEC,
    )

  it("8 inscriptos: al corregir un primer partido, el finalista del repechaje que dependía de él sale de la final", async () => {
    await draw(8)
    await win(match("main", 1, 1), "p5")
    expect(syncState()).toBe("up_to_date")
    await win(match("main", 1, 0), "p8")
    expect(syncState()).toBe("up_to_date")
    await win(match("repechaje", 1, 0), "p4")
    expect(syncState()).toBe("up_to_date")
    const final = () => [match("repechaje", 2, 0).participant_a_id, match("repechaje", 2, 0).participant_b_id]
    expect(final()).toContain("p4")

    await win(match("main", 1, 0), "p1")

    expect(syncState()).toBe("up_to_date")
    const semi = match("repechaje", 1, 0)
    expect([semi.participant_a_id, semi.participant_b_id].sort()).toEqual(["p4", "p8"])
    expect(semi.winner_id).toBeNull()
    expect(final()).toEqual([null, null])
  })

  it.each([9, 10, 11, 12])("%i inscriptos (con byes): cargas y correcciones al azar, siempre al día", async (n) => {
    // Azar reproducible (LCG).
    let seed = n
    const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648
    const pick = <T,>(xs: T[]) => xs[Math.floor(random() * xs.length)]

    let corrections = 0
    for (let run = 0; run < 15; run++) {
      await draw(n)
      for (let step = 0; step < 30; step++) {
        const playable = matches().filter((m) => m.participant_a_id && m.participant_b_id)
        const played = playable.filter((m) => m.winner_id)
        const pending = playable.filter((m) => !m.winner_id)
        const correct = played.length > 0 && (pending.length === 0 || random() < 0.3)
        const m = pick(correct ? played : pending)
        if (correct) corrections++
        const winnerId = correct
          ? m.winner_id === m.participant_a_id ? m.participant_b_id : m.participant_a_id
          : pick([m.participant_a_id, m.participant_b_id])
        await win(m, winnerId)
        expect(syncState(), `cuadro ${run}, carga ${step}`).toBe("up_to_date")
      }
      await rebuildCircuitoRepechaje("c1")
      expect(syncState(), `cuadro ${run}, repechaje rehecho`).toBe("up_to_date")
    }
    expect(corrections).toBeGreaterThan(0)
  })

  // H2: cargar un resultado no borra el día ni la hora; si el repechaje se achica, se avisa antes.
  const schedules = () =>
    matches().filter((m) => m.scheduled_date).map((m) => `${m.scheduled_date} ${m.scheduled_time} ${m.venue_id}`).sort()
  const scheduleAll = () =>
    matches().forEach((m, i) =>
      Object.assign(m, { scheduled_date: `2027-02-${String(i + 1).padStart(2, "0")}`, scheduled_time: "18:00:00", venue_id: "ducilo" }),
    )

  it.each([9, 11, 13, 16])("%i inscriptos, todo programado: solo se pierde lo que se avisó", async (n) => {
    let seed = n
    const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648
    let warned = 0
    for (let run = 0; run < 12; run++) {
      await draw(n)
      scheduleAll()
      for (;;) {
        const pending = matches().filter((m) => m.participant_a_id && m.participant_b_id && !m.winner_id)
        if (pending.length === 0) break
        const m = pending[Math.floor(random() * pending.length)]
        const score = random() < 0.5 ? "6-0 6-0" : "0-6 0-6"
        const before = structuredClone(state.tables)
        const lost = await submitCircuitoMatchResult(m.id, score, false).then(
          () => 0,
          (e) => {
            expect(e).toBeInstanceOf(LostScheduleError)
            expect(state.tables).toEqual(before) // avisó sin cambiar nada
            return e.matches.length as number
          },
        )
        if (lost > 0) {
          warned++
          await submitCircuitoMatchResult(m.id, score, false, true)
        }
        expect(before.circuito_matches.filter((x) => x.scheduled_date).length - schedules().length).toBe(lost)
        expect(syncState()).toBe("up_to_date")
      }
    }
    if (n === 9) expect(warned).toBeGreaterThan(0)
  })

  // Con el repechaje programado de antemano, los primeros partidos dejan pases libres en él.
  it("10 inscriptos: lo programado en un pase libre sigue en el panel y no se muestra como partido", async () => {
    await draw(10)
    scheduleAll()
    const firstMatches = () => matches().filter((m) => m.bracket === "main" && m.participant_a_id && m.participant_b_id && !m.winner_id && m.round_number <= 2)
    for (let next = firstMatches()[0]; next; next = firstMatches()[0]) await submitCircuitoMatchResult(next.id, "6-0 6-0", false, true)

    const rows = matches() as MatchSlotRow[]
    const scheduled = rows.filter((m) => m.scheduled_date)
    const freePasses = scheduled.filter((m) => isFreePass(m, rows))
    expect(freePasses.length).toBeGreaterThan(0)
    const items = scheduleGroups(rows, "single_elimination", {}).flatMap((g) => g.matches)
    expect(items.map((i) => i.id)).toEqual(expect.arrayContaining(scheduled.map((m) => m.id)))
    expect(items.filter((i) => i.freePass).map((i) => i.id).sort()).toEqual(freePasses.map((m) => m.id).sort())
    expect(freePasses.map((m) => shownSchedule(m, rows))).toEqual(freePasses.map(() => null))
  })

  it("la final del repechaje conserva su día cuando el cuadro se achica", async () => {
    await draw(9)
    scheduleAll()
    const lastRound = () => Math.max(...matches().filter((m) => m.bracket === "repechaje").map((m) => m.round_number))
    const rounds = lastRound()
    const { scheduled_date } = match("repechaje", rounds, 0)
    for (let i = 0; i < 20; i++) {
      const next = matches().find((m) => m.bracket === "main" && m.participant_a_id && m.participant_b_id && !m.winner_id)
      if (next) await submitCircuitoMatchResult(next.id, "6-0 6-0", false, true)
    }
    expect(lastRound()).toBeLessThan(rounds)
    expect(match("repechaje", lastRound(), 0)).toMatchObject({ scheduled_date, scheduled_time: "18:00", venue_id: "ducilo", status: "scheduled" })
  })

  it("rehacer el repechaje avisa si hay partidos programados, y no toca el cuadro principal", async () => {
    await draw(8)
    const [first] = matches().filter((m) => m.bracket === "main")
    first.scheduled_date = "2027-02-01"
    await rebuildCircuitoRepechaje("c1") // en el repechaje no hay nada programado
    match("repechaje", 1, 0).scheduled_date = "2027-02-05"
    const before = structuredClone(state.tables)
    await expect(rebuildCircuitoRepechaje("c1")).rejects.toThrow(LostScheduleError)
    expect(state.tables).toEqual(before)
    await rebuildCircuitoRepechaje("c1", true)
    expect(schedules()).toHaveLength(1)
  })
})

// Se borra y se vuelve a insertar, sin transacción: lo programado no se puede perder en silencio.
describe("si falla el armado del repechaje después de borrarlo", () => {
  const repechaje = () => state.tables.circuito_matches.filter((m) => m.bracket === "repechaje")
  const db = () => createAdminClient() as any

  // El repechaje tiene un partido de más: al ponerlo al día cambia de forma.
  async function outdated() {
    const participants = Array.from({ length: 8 }, (_, i) => ({ id: `p${i + 1}`, category_id: "c1", seed: i + 1, player_id: `pl${i + 1}`, player_2_id: null, display_name: `Jugador ${i + 1}` }))
    state.tables = { circuito_categories: [{ id: "c1", draw_size: 8 }], circuito_participants: participants, circuito_matches: [] }
    await insertCircuitoBracket(db(), "c1", "main", generateBracket(participants, CIRCUITO_FORMAT_SPEC))
    await ensureRepechajeStructure(db(), "c1")
    const [first] = repechaje()
    state.tables.circuito_matches.push({ ...first, id: "de-mas", position: 9 })
    Object.assign(first, { scheduled_date: "2027-02-05", scheduled_time: "18:00:00", venue_id: "ducilo" })
    return structuredClone(repechaje())
  }

  it("lo borrado vuelve a quedar como estaba", async () => {
    const before = await outdated()
    state.failInserts = 1
    await expect(ensureRepechajeStructure(db(), "c1")).rejects.toThrow("El repechaje quedó como estaba.")
    expect(repechaje()).toEqual(before)
  })

  it("si tampoco se puede reponer, dice qué estaba programado, y «Actualizar repechaje» lo rehace", async () => {
    await outdated()
    state.failInserts = 2
    const result = await refreshRepechajeStructure("c1", true)
    expect(result).toMatchObject({ ok: false, failed: true })
    expect(result.message).toMatch(/tocá «Actualizar repechaje».*Semifinal, partido 1: Viernes 5 de febrero, 18:00 h \(ducilo\)/)
    expect(await refreshRepechajeStructure("c1")).toMatchObject({ ok: true })
    expect(repechaje().length).toBeGreaterThan(0)
  })
})

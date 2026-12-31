import { describe, expect, it } from "vitest"
import {
  americanoDateText,
  americanoEntrants,
  americanoTitle,
  categoryOptions,
  championWarning,
  EMPTY_DRAFT,
  focusAfterRemoving,
  hasUnsavedResults,
  publishWarnings,
  repeatedPlayers,
  resultRow,
  resultRows,
  STEP_OPTIONS,
  toResults,
  withDraft,
} from "../americanoPanel"
import { americanoList, moveAmericano } from "../americanoSeason"
import { AMERICANOS_CALENDAR_2027 } from "../calendar2027"

const player = (id: string, displayName = id.toUpperCase()) => ({ id, displayName })
const created = (date: string, kind: "single" | "doble", over: object = {}) =>
  ({ id: `${kind}-${date}`, date, kind, status: "upcoming" as const, registration_open: false, ...over })

describe("lista del año", () => {
  it("sin nada creado muestra las 10 fechas del calendario, para crear", () => {
    const rows = americanoList(AMERICANOS_CALENDAR_2027, [])
    expect(rows.map(({ date, kind }) => ({ date, kind }))).toEqual(AMERICANOS_CALENDAR_2027)
    expect(rows.every((r) => r.id === null && r.state === "not_created")).toBe(true)
  })

  it("cada uno con su estado, y los cargados a mano en su lugar", () => {
    const rows = americanoList(AMERICANOS_CALENDAR_2027.slice(0, 3), [
      created("2027-03-28", "doble"),
      created("2027-03-24", "doble", { status: "finished", registration_open: true }),
      created("2027-03-26", "single", { registration_open: true }),
    ])
    expect(rows.map((r) => [r.date, r.state, r.id !== null])).toEqual([
      ["2027-03-24", "finished", true],
      ["2027-03-26", "registration_open", true],
      ["2027-03-28", "upcoming", true],
      ["2027-04-02", "not_created", false],
    ])
  })

  // Qué queda en la lista: con id los creados, y del calendario los que faltan crear.
  const rowsAt = (...americanos: ReturnType<typeof created>[]) => {
    const rows = americanoList(AMERICANOS_CALENDAR_2027, americanos)
    const at = (date: string) => rows.filter((r) => r.date === date).map((r) => r.id !== null)
    return { total: rows.length, at }
  }
  const DOBLE = "2027-03-24"
  const OTHER = "2027-05-25" // otro doble del calendario

  it("uno que cambió de fecha se ve solo en la nueva, y el total no cambia", () => {
    const { total, at } = rowsAt(created("2027-03-31", "doble", { calendar_date: DOBLE }))
    expect([total, at("2027-03-31"), at(DOBLE)]).toEqual([10, [true], []])
    const back = rowsAt(created(DOBLE, "doble", { calendar_date: DOBLE }))
    expect([back.total, back.at(DOBLE)]).toEqual([10, [true]])
  })

  it("en el lugar que dejó otro no se repite ninguno", () => {
    const { total, at } = rowsAt(
      created(OTHER, "doble", { calendar_date: DOBLE }),
      created("2027-06-01", "doble", { calendar_date: OTHER }),
    )
    expect([total, at(DOBLE), at(OTHER), at("2027-06-01")]).toEqual([10, [], [true], [true]])
  })

  it("uno a mano en la fecha que dejó libre el movido es uno más", () => {
    const { total, at } = rowsAt(
      created("2027-03-31", "doble", { calendar_date: DOBLE }),
      created(DOBLE, "doble", { calendar_date: null }),
    )
    expect([total, at(DOBLE)]).toEqual([11, [true]])
  })

  it("sin la migración 037 la fecha original vuelve a figurar sin crear", () => {
    const { total, at } = rowsAt(created("2027-03-31", "doble"))
    expect([total, at(DOBLE)]).toEqual([11, [false]])
  })

  it("al mover, conserva su fecha original; el que no es del calendario toma la que esté libre", () => {
    const move = (from: string, calendar_date: string | null, to: string, ...others: ReturnType<typeof created>[]) =>
      moveAmericano(AMERICANOS_CALENDAR_2027, { date: from, kind: "doble", calendar_date }, others, to)
    const kept = { ok: true, calendarDate: DOBLE }
    expect(move(DOBLE, DOBLE, "2027-03-31")).toEqual(kept)
    expect(move("2027-03-31", DOBLE, "2027-04-07")).toEqual(kept)
    expect(move("2027-03-31", DOBLE, DOBLE)).toEqual(kept)
    expect(move(DOBLE, null, "2027-03-31")).toEqual(kept) // creado antes de guardar el dato
    // A la fecha de otro del calendario: no, salvo que ese ya se haya creado y movido.
    expect(move(DOBLE, DOBLE, OTHER)).toEqual({ ok: false, error: expect.stringContaining("todavía sin crear") })
    expect(move(DOBLE, DOBLE, OTHER, created("2027-06-01", "doble", { calendar_date: OTHER }))).toEqual(kept)
    expect(move(DOBLE, DOBLE, "2027-06-20")).toEqual(kept) // ahí hay un single
    // Uno cargado a mano.
    expect(move("2027-03-31", null, "2027-04-07")).toEqual({ ok: true, calendarDate: null })
    expect(move("2027-03-31", null, OTHER)).toEqual({ ok: true, calendarDate: OTHER })
    expect(move("2027-03-31", null, DOBLE, created("2027-04-07", "doble", { calendar_date: DOBLE }))).toEqual({ ok: true, calendarDate: null })
  })

  it("textos", () => {
    expect(americanoTitle("mixto")).toBe("Americano de Mixto")
    expect(americanoTitle("aniversario")).toBe("Americano Aniversario")
    expect(americanoDateText("2027-03-26")).toBe("Viernes 26 de marzo de 2027")
  })
})

describe("categoryOptions", () => {
  const SEGUNDA = "caballeros-segunda-single"
  const DAMAS = "damas-segunda-single"
  const single = {
    kind: "single" as const,
    date: "2027-03-26",
    status: "upcoming" as "upcoming" | "finished",
    categories: [{ id: "c1", slug: SEGUNDA, results: [{}] }, { id: "c2", slug: DAMAS, results: [] }],
  }
  const locks = (americano: typeof single, registrations = new Map<string, number>()) =>
    Object.fromEntries(categoryOptions(americano, registrations).map((o) => [o.slug, [o.selected, o.locked]]))

  it("ofrece las de la modalidad y dice por qué no se puede sacar una", () => {
    const options = locks(single, new Map([["c1", 3], ["c2", 1]]))
    expect(options[SEGUNDA]).toEqual([true, "Tiene 3 inscripciones y resultados: no se puede sacar."])
    expect(options[DAMAS]).toEqual([true, "Tiene 1 inscripción: no se puede sacar."])
    expect(options["caballeros-tercera-single"]).toEqual([false, null])
    expect(Object.keys(options).some((slug) => slug.endsWith("dobles"))).toBe(false)
    expect(locks(single)[DAMAS]).toEqual([true, null])
    expect(categoryOptions(single, new Map())[0].name).toMatch(/^Single /)
  })

  it("si no se pudieron leer las inscripciones, ninguna de las elegidas se puede sacar; agregar sí", () => {
    const options = Object.fromEntries(categoryOptions(single, null).map((o) => [o.slug, [o.selected, o.locked]]))
    expect(options[SEGUNDA]).toEqual([true, "Tiene resultados: no se puede sacar."])
    expect(options[DAMAS]).toEqual([true, "No se pudieron leer sus inscripciones: por ahora no se puede sacar."])
    expect(options["caballeros-tercera-single"]).toEqual([false, null])
  })

  it("publicado, solo las suyas: no se agregan", () => {
    expect(Object.keys(locks({ ...single, status: "finished" }))).toEqual([SEGUNDA, DAMAS])
  })
})

it("americanoEntrants: solo los confirmados, una vez por pareja, con el nombre de la ficha", () => {
  const entry = (over: object) => ({ categoryId: "c", partnerName: "Beatriz", status: "confirmed", playerIds: ["ana", "bea"], ...over })
  const entrants = americanoEntrants(
    [
      { playerName: "Anita", entries: [entry({}), entry({ categoryId: "d", playerIds: ["ana", "caro"] })] },
      { playerName: "Beatriz", entries: [entry({ playerIds: ["bea", "ana"] })] },
      { playerName: "Dana", entries: [entry({ status: "pending", playerIds: [] }), entry({ status: "rejected", playerIds: [] })] },
    ],
    [player("ana", "Salas Ana"), player("bea", "Rivas Bea")],
  )
  expect(entrants.map((e) => [e.categoryId, ...e.players.map((p) => p.displayName)])).toEqual([
    ["c", "Salas Ana", "Rivas Bea"],
    ["d", "Salas Ana", "Beatriz"], // la ficha de Caro está dada de baja
  ])
})

describe("resultados", () => {
  it("sin poder leer a los confirmados, no afirma que alguien no se inscribió", () => {
    const saved = [{ step: "champion" as const, players: [player("ana")] }]
    expect(resultRows(null, saved)).toMatchObject([{ key: "ana", registered: true, step: "champion" }])
    expect(resultRows([], saved)).toMatchObject([{ registered: false }])
  })

  it("al sacar un renglón el foco sigue en el de al lado", () => {
    const rows = ["ana", "bea", "caro"].map((id) => resultRow([player(id)]))
    expect(focusAfterRemoving(rows, "bea")).toBe("caro")
    expect(focusAfterRemoving(rows, "caro")).toBe("bea")
    expect(focusAfterRemoving(rows.slice(0, 1), "ana")).toBeNull()
  })

  const ana = [player("ana")]
  const bea = [player("bea")]
  const caro = [player("caro")]
  const saved = [{ step: "champion" as const, players: bea }, { step: "semifinal" as const, players: caro }]
  const rows = resultRows([{ players: ana }, { players: bea }], saved)

  it("junta los confirmados con lo guardado, sin repetir, por nombre", () => {
    expect(rows.map((r) => [r.name, r.registered, r.step])).toEqual([
      ["ANA", true, null],
      ["BEA", true, "champion"],
      ["CARO", false, "semifinal"],
    ])
    const pair = resultRows([{ players: [...ana, ...bea] }], [{ step: "champion", players: [...bea, ...ana] }])
    expect(pair.map((r) => [r.name, r.registered, r.players])).toEqual([["BEA / ANA", true, [...bea, ...ana]]])
  })

  it("los cambios van encima; sin escalón no se guarda, y un inscripto no se saca de la lista", () => {
    const shown = withDraft(rows, {
      steps: { ana: "champion", bea: null, dana: "participant" },
      added: [resultRow([player("dana")]), resultRow(caro)],
      removed: ["caro", "ana"],
    })
    expect(shown.map((r) => [r.key, r.step])).toEqual([["ana", "champion"], ["bea", null], ["dana", "participant"]])
    expect(toResults(shown)).toEqual([
      { step: "champion", playerIds: ["ana"] },
      { step: "participant", playerIds: ["dana"] },
    ])
  })

  it("sabe si hay cambios sin guardar, también si se vuelve a lo que estaba", () => {
    const unsaved = (draft: object) => hasUnsavedResults(rows, withDraft(rows, { ...EMPTY_DRAFT, ...draft }))
    expect(unsaved({})).toBe(false)
    expect(unsaved({ steps: { bea: "champion" } })).toBe(false)
    expect(unsaved({ steps: { bea: "runner_up" } })).toBe(true)
    expect(unsaved({ added: [resultRow([player("dana")])] })).toBe(false) // sin escalón
    expect(unsaved({ removed: ["caro"] })).toBe(true)
  })

  it("avisa si no hay campeón o hay más de uno, y no si todavía no se cargó nada", () => {
    const warning = (...steps: ("champion" | "participant" | null)[]) =>
      championWarning(steps.map((step, i) => resultRow([player(`p${i}`)], { step })))
    expect(warning("champion", "participant")).toBeNull()
    expect(warning(null, null)).toBeNull()
    expect(warning("participant")).toBe("No hay ningún campeón.")
    expect(warning("champion", "champion")).toBe("Hay 2 campeones.")
  })

  it("antes de publicar avisa qué categorías quedaron sin resultados, también con confirmados", () => {
    const champion = resultRow([player("p1")], { step: "champion" })
    const confirmed = resultRow([player("p2")], { registered: true })
    expect(
      publishWarnings([
        { name: "Caballeros", rows: [champion, confirmed] },
        { name: "Damas", rows: [confirmed] },
        { name: "Mixto", rows: [] },
        { name: "Quinta", rows: [resultRow([player("p3")], { step: "participant" })] },
      ]),
    ).toEqual([
      "Damas: sin resultados, no suma nadie.",
      "Mixto: sin resultados, no suma nadie.",
      "Quinta: no hay ningún campeón.",
    ])
  })

  it("nombra a quien figura en dos parejas con escalón", () => {
    const first = resultRow([...ana, ...bea], { step: "champion" })
    expect(repeatedPlayers([first, resultRow([...caro, ...ana], { step: "participant" })])).toEqual(["ANA"])
    expect(repeatedPlayers([first, resultRow([...caro, ...ana])])).toEqual([])
  })

  it("cada escalón dice sus puntos", () => {
    expect(STEP_OPTIONS[0]).toEqual({ id: "champion", label: "Campeón: 250 puntos" })
  })
})

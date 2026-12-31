import { describe, expect, it } from "vitest"
import { buildAnnualRanking } from "@/lib/circuito/buildAnnualRanking"
import { masterQualifiers } from "@/lib/circuito/masterQualifiers"
import { masterCallUps, type LoadedPair } from "../callUps"

// Carrera de un solo torneo, con los puntos de cada jugador: p1, p2, …
const race = (points: number[]) =>
  buildAnnualRanking(
    points.map((p, i) => ({
      playerId: `p${i + 1}`,
      playerName: `Jugador ${String(i + 1).padStart(2, "0")}`,
      editionId: "e",
      editionName: "Argentina Open",
      month: 2,
      points: p,
    })),
  ).entries
const twelve = race([120, 110, 100, 90, 80, 70, 60, 50, 40, 30, 20, 10])
const called = (entries: ReturnType<typeof race>, pairs: LoadedPair[] = []) => masterCallUps(entries, pairs).called.map((c) => c.playerId)
const first = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`)

describe("masterCallUps (S9)", () => {
  it("sin parejas cargadas, los mismos 8 que muestra la web", () => {
    expect(called(twelve)).toEqual(masterQualifiers(twelve).qualified.map((e) => e.playerId))
    expect(called(race([100, 50]))).toEqual(["p1", "p2"])
    expect(masterCallUps([], [])).toEqual({ called: [], tiedAtCut: [], freePlaces: 0 })
  })

  it("los dos de una pareja entre los 8: se convoca al noveno", () => {
    const result = masterCallUps(twelve, [["p2", "p5"]])
    expect(result.called.map((c) => c.playerId)).toEqual(first(9))
    expect(result.called.filter((c) => c.partnerId).map((c) => [c.playerId, c.partnerId])).toEqual([["p2", "p5"], ["p5", "p2"]])
  })

  it("dos parejas así: hasta el décimo", () => {
    expect(called(twelve, [["p1", "p8"], ["p3", "p4"]])).toEqual(first(10))
  })

  it("si el convocado de más también es pareja de uno de los 8, sigue el siguiente", () => {
    // p1 y p2 ocupan un lugar; p9 juega con p3, que ya tenía el suyo.
    expect(called(twelve, [["p1", "p2"], ["p3", "p9"]])).toEqual(first(10))
  })

  it("una pareja con alguien que no está entre los 8, o a confirmar, ocupa el lugar de uno", () => {
    const result = masterCallUps(twelve, [["p1", "p11"], ["p2", "nadie"], ["p3", null]])
    expect(result.called.map((c) => c.playerId)).toEqual(first(8))
    expect(result.called.map((c) => c.loaded)).toEqual([true, true, true, false, false, false, false, false])
    expect(result.called.every((c) => c.partnerId === null)).toBe(true)
  })

  it("si no hay más en la Carrera, quedan menos de 8", () => {
    expect(called(race([80, 70, 60, 50, 40, 30, 20, 10]), [["p1", "p2"]])).toEqual(first(8))
  })

  it("un empate total en el corte lo define el organizador", () => {
    const tied = race([100, 90, 80, 70, 60, 50, 40, 30, 30, 20])
    expect(masterCallUps(tied, [])).toMatchObject({
      freePlaces: 1,
      tiedAtCut: [{ playerId: "p8", position: 8 }, { playerId: "p9", position: 8 }],
    })
    expect(called(tied)).toEqual(first(7))
    // Con dos de los 8 en pareja hay lugar para los dos empatados.
    expect(masterCallUps(tied, [["p1", "p2"]])).toMatchObject({ freePlaces: 0, tiedAtCut: [] })
    expect(called(tied, [["p1", "p2"]])).toEqual(first(9))
  })

  it("en el empate, quien es pareja de un convocado no disputa el lugar", () => {
    const tied = race([100, 90, 80, 70, 60, 50, 40, 30, 30, 30])
    const result = masterCallUps(tied, [["p1", "p9"]])
    expect(result.called.map((c) => c.playerId)).toEqual([...first(7), "p9"])
    expect(result.tiedAtCut.map((c) => c.playerId)).toEqual(["p8", "p10"])
    expect(result.freePlaces).toBe(1)
  })
})

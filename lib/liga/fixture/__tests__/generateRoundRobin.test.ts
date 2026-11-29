import { describe, it, expect } from "vitest"
import { fixtureTotals, generateRoundRobin, type FixtureLegs } from "../generateRoundRobin"

const teams = (n: number) => Array.from({ length: n }, (_, i) => `t${i + 1}`)
const pairKey = (a: string, b: string) => [a, b].sort().join("|")

describe.each([2, 3, 4, 5, 6, 7])("round-robin con %i equipos", (n) => {
  const ids = teams(n)
  const odd = n % 2 === 1
  const roundsPerLeg = odd ? n : n - 1

  describe("solo ida", () => {
    const rounds = generateRoundRobin(ids, 1)

    it("tiene la cantidad de fechas correcta, numeradas y con nombre", () => {
      expect(rounds).toHaveLength(roundsPerLeg)
      expect(rounds.map((r) => r.number)).toEqual(Array.from({ length: roundsPerLeg }, (_, i) => i + 1))
      expect(rounds.map((r) => r.name)).toEqual(rounds.map((r) => `Fecha ${r.number}`))
    })

    it("cada par se enfrenta exactamente una vez", () => {
      const seen = new Map<string, number>()
      for (const r of rounds) {
        for (const s of r.series) {
          const k = pairKey(s.homeTeamId, s.awayTeamId)
          seen.set(k, (seen.get(k) ?? 0) + 1)
        }
      }
      expect(seen.size).toBe((n * (n - 1)) / 2)
      expect([...seen.values()].every((c) => c === 1)).toBe(true)
    })

    it("ningún equipo juega dos veces en una fecha ni contra sí mismo", () => {
      for (const r of rounds) {
        const playing = r.series.flatMap((s) => [s.homeTeamId, s.awayTeamId])
        expect(new Set(playing).size).toBe(playing.length)
        for (const s of r.series) expect(s.homeTeamId).not.toBe(s.awayTeamId)
      }
    })

    it("usa solo los equipos recibidos", () => {
      const all = new Set(rounds.flatMap((r) => r.series.flatMap((s) => [s.homeTeamId, s.awayTeamId])))
      expect([...all].sort()).toEqual([...ids].sort())
    })

    it(odd ? "un equipo queda libre en cada fecha, no juega y rota parejo" : "sin libres con cantidad par", () => {
      if (!odd) {
        expect(rounds.every((r) => r.byeTeamId === null)).toBe(true)
        expect(rounds.every((r) => r.series.length === n / 2)).toBe(true)
        return
      }
      const freeCount = new Map<string, number>()
      for (const r of rounds) {
        expect(r.byeTeamId).not.toBeNull()
        const playing = r.series.flatMap((s) => [s.homeTeamId, s.awayTeamId])
        expect(playing).not.toContain(r.byeTeamId)
        expect(playing).toHaveLength(n - 1)
        freeCount.set(r.byeTeamId!, (freeCount.get(r.byeTeamId!) ?? 0) + 1)
      }
      expect(freeCount.size).toBe(n)
      expect([...freeCount.values()].every((c) => c === 1)).toBe(true)
    })

    it("cada equipo juega una serie por rival (n-1 partidos)", () => {
      for (const id of ids) {
        const played = rounds.flatMap((r) => r.series).filter((s) => s.homeTeamId === id || s.awayTeamId === id)
        expect(played).toHaveLength(n - 1)
      }
    })

    it("reparte local y visitante parejo (diferencia de a lo sumo 1)", () => {
      for (const id of ids) {
        const series = rounds.flatMap((r) => r.series)
        const home = series.filter((s) => s.homeTeamId === id).length
        const away = series.filter((s) => s.awayTeamId === id).length
        expect(Math.abs(home - away)).toBeLessThanOrEqual(1)
      }
    })
  })

  describe("ida y vuelta", () => {
    const rounds = generateRoundRobin(ids, 2)

    it("tiene el doble de fechas, correlativas", () => {
      expect(rounds).toHaveLength(roundsPerLeg * 2)
      expect(rounds.map((r) => r.number)).toEqual(Array.from({ length: roundsPerLeg * 2 }, (_, i) => i + 1))
    })

    it("la vuelta espeja la ida: mismos cruces con local y visitante invertidos", () => {
      for (let i = 0; i < roundsPerLeg; i++) {
        const ida = rounds[i]
        const vuelta = rounds[roundsPerLeg + i]
        expect(vuelta.series).toEqual(ida.series.map((s) => ({ homeTeamId: s.awayTeamId, awayTeamId: s.homeTeamId })))
        expect(vuelta.byeTeamId).toBe(ida.byeTeamId)
      }
    })

    it("cada cruce ordenado (local, visitante) aparece exactamente una vez", () => {
      const seen = new Map<string, number>()
      for (const r of rounds) {
        for (const s of r.series) {
          const k = `${s.homeTeamId}>${s.awayTeamId}`
          seen.set(k, (seen.get(k) ?? 0) + 1)
        }
      }
      expect(seen.size).toBe(n * (n - 1))
      expect([...seen.values()].every((c) => c === 1)).toBe(true)
    })

    it("cada equipo es local y visitante la misma cantidad de veces", () => {
      const series = rounds.flatMap((r) => r.series)
      for (const id of ids) {
        const home = series.filter((s) => s.homeTeamId === id).length
        const away = series.filter((s) => s.awayTeamId === id).length
        expect(home).toBe(away)
        expect(home + away).toBe((n - 1) * 2)
      }
    })

    it("ningún equipo juega dos veces en una fecha", () => {
      for (const r of rounds) {
        const playing = r.series.flatMap((s) => [s.homeTeamId, s.awayTeamId])
        expect(new Set(playing).size).toBe(playing.length)
      }
    })

    it(odd ? "cada equipo queda libre dos veces" : "sin libres", () => {
      const freeCount = new Map<string, number>()
      for (const r of rounds) if (r.byeTeamId) freeCount.set(r.byeTeamId, (freeCount.get(r.byeTeamId) ?? 0) + 1)
      if (odd) {
        expect(freeCount.size).toBe(n)
        expect([...freeCount.values()].every((c) => c === 2)).toBe(true)
      } else {
        expect(freeCount.size).toBe(0)
      }
    })
  })

  it.each<FixtureLegs>([1, 2])("fixtureTotals coincide con lo generado (%i vuelta/s)", (legs) => {
    const rounds = generateRoundRobin(ids, legs)
    expect(fixtureTotals(n, legs)).toEqual({
      rounds: rounds.length,
      series: rounds.reduce((acc, r) => acc + r.series.length, 0),
    })
  })
})

describe("generateRoundRobin: casos concretos y errores", () => {
  it("2 equipos, ida: una fecha con una serie", () => {
    expect(generateRoundRobin(["a", "b"], 1)).toEqual([
      { number: 1, name: "Fecha 1", series: [{ homeTeamId: "a", awayTeamId: "b" }], byeTeamId: null },
    ])
  })

  it("el orden recibido define el resultado (es determinista)", () => {
    expect(generateRoundRobin(teams(5), 2)).toEqual(generateRoundRobin(teams(5), 2))
  })

  it("5 equipos (Mixto B), ida y vuelta: 10 fechas y 20 series", () => {
    expect(fixtureTotals(5, 2)).toEqual({ rounds: 10, series: 20 })
  })

  it("6 equipos, ida y vuelta: 10 fechas y 30 series", () => {
    expect(fixtureTotals(6, 2)).toEqual({ rounds: 10, series: 30 })
  })

  it("rechaza menos de 2 equipos", () => {
    expect(() => generateRoundRobin([], 1)).toThrow()
    expect(() => generateRoundRobin(["a"], 1)).toThrow()
  })

  it("rechaza equipos repetidos", () => {
    expect(() => generateRoundRobin(["a", "b", "a"], 1)).toThrow()
  })

  it("rechaza una cantidad de vueltas inválida", () => {
    expect(() => generateRoundRobin(["a", "b"], 3 as unknown as FixtureLegs)).toThrow()
  })

  it("no modifica la lista recibida", () => {
    const ids = teams(5)
    const copy = [...ids]
    generateRoundRobin(ids, 2)
    expect(ids).toEqual(copy)
  })
})

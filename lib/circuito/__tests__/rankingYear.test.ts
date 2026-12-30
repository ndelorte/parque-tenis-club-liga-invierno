import { describe, expect, it } from "vitest"
import {
  CIRCUITO_FIRST_YEAR,
  isViewingPastRankingYear,
  rankingHref,
  rankingMeta,
  rankingNeighborYears,
  resolveRankingYear,
} from "../rankingYear"

const BASE = "/circuito-del-parque/ranking"

describe("resolveRankingYear", () => {
  it("sin parámetro o inválido: el año actual", () => {
    for (const p of [undefined, "", "abc", "2026.5", "2026.0", " 2026", "1999", "2999", "-1", "0", "02026", ["2026", "2027"]]) {
      expect(resolveRankingYear(p, 2027, 2026), JSON.stringify(p)).toBe(2027)
    }
  })
  it("un año entre el primero con datos y el actual: el pedido", () => {
    expect(resolveRankingYear("2026", 2027, 2026)).toBe(2026)
    expect(resolveRankingYear("2027", 2027, 2026)).toBe(2027)
  })
  it("un año anterior al primero con datos o futuro cae al actual", () => {
    expect(resolveRankingYear("2025", 2027, 2026)).toBe(2027)
    expect(resolveRankingYear("2028", 2027, 2026)).toBe(2027)
  })
  it("el primer año por defecto es 2026", () => {
    expect(CIRCUITO_FIRST_YEAR).toBe(2026)
    expect(resolveRankingYear("2025", 2026)).toBe(2026)
  })
})

describe("rankingNeighborYears", () => {
  it("el primer año no tiene anterior; el actual no tiene siguiente", () => {
    expect(rankingNeighborYears(2026, 2026, 2026)).toEqual({ previous: null, next: null })
  })
  it("en enero 2027 el actual ofrece el 2026", () => {
    expect(rankingNeighborYears(2027, 2027, 2026)).toEqual({ previous: 2026, next: null })
  })
  it("el año anterior ofrece volver al actual", () => {
    expect(rankingNeighborYears(2026, 2027, 2026)).toEqual({ previous: null, next: 2027 })
    expect(rankingNeighborYears(2027, 2028, 2026)).toEqual({ previous: 2026, next: 2028 })
  })
})

describe("rankingHref", () => {
  it("el año actual va sin anio", () => {
    expect(rankingHref(BASE, 2027, 2027)).toBe(BASE)
    expect(rankingHref(BASE, 2027, 2027, { categoria: "single-1" })).toBe(`${BASE}?categoria=single-1`)
  })
  it("un año anterior lleva anio y conserva la categoría", () => {
    expect(rankingHref(BASE, 2026, 2027)).toBe(`${BASE}?anio=2026`)
    expect(rankingHref(BASE, 2026, 2027, { categoria: "single-1" })).toBe(`${BASE}?anio=2026&categoria=single-1`)
  })
  it("la Carrera del año lleva tabla; la de un año anterior, solo anio", () => {
    expect(rankingHref(BASE, 2027, 2027, { tab: "carrera" })).toBe(`${BASE}?tabla=carrera`)
    expect(rankingHref(BASE, 2027, 2027, { tab: "carrera", categoria: "a" })).toBe(`${BASE}?tabla=carrera&categoria=a`)
    expect(rankingHref(BASE, 2026, 2027, { tab: "carrera" })).toBe(`${BASE}?anio=2026`)
  })
})

describe("isViewingPastRankingYear", () => {
  it("solo con un ?anio= válido y distinto del actual", () => {
    expect(isViewingPastRankingYear("2026", 2027, 2026)).toBe(true)
    expect(isViewingPastRankingYear("2027", 2027, 2026)).toBe(false)
    expect(isViewingPastRankingYear(null, 2027, 2026)).toBe(false)
    expect(isViewingPastRankingYear(undefined, 2027, 2026)).toBe(false)
    expect(isViewingPastRankingYear("abc", 2027, 2026)).toBe(false)
    expect(isViewingPastRankingYear("2025", 2027, 2026)).toBe(false)
  })
})

describe("rankingMeta", () => {
  it("el corte de los 8 solo en la Carrera, que lleva el año", () => {
    const ranking = rankingMeta("ranking", 2027, 2027)
    expect(ranking.title).toBe("Ranking | Circuito del Parque")
    expect(ranking.description).not.toContain("Final Master")
    expect(rankingMeta("carrera", 2027, 2027).description).toContain("clasifican al Final Master")
    const past = rankingMeta("carrera", 2026, 2027)
    expect(past.title).toBe("Carrera 2026 | Circuito del Parque")
    expect(past.description).toContain("clasificaron al Final Master")
  })
})

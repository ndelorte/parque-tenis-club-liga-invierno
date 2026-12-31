import { afterEach, describe, expect, it, vi } from "vitest"
import { categoryWhen, matchWhen } from "../matchWhen"
import type { MatchSlotRow } from "../scheduleEditor"
import { DEFAULT_VENUE, footerVenues, shownVenue, venueList, type Venue } from "../venues"

const DUCILO: Venue = { id: "ducilo", name: "Ducilo", address: "Calle 151 esquina 5", mapUrl: "https://mapa.test/ducilo" }
const VENUES = venueList([DUCILO])

afterEach(() => vi.restoreAllMocks())

describe("matchWhen", () => {
  it("día abreviado y entero, hora sin cero adelante, sede y el texto para lector de pantalla", () => {
    expect(matchWhen({ date: "2027-01-09", time: "09:00", venueId: "ducilo" }, VENUES)).toEqual({
      shortDay: "Sáb 9",
      day: "Sábado 9",
      time: "9:00",
      venue: DUCILO,
      spoken: "Sábado 9 de enero, 9:00, en Ducilo",
    })
    expect(matchWhen({ date: "2027-01-13", time: "20:30", venueId: null }, VENUES)).toMatchObject({ shortDay: "Mié 13", time: "20:30" })
  })

  it("sin sede elegida es en Parque Tenis, también sin la migración (la lista trae solo esa)", () => {
    for (const venues of [VENUES, venueList([])])
      expect(matchWhen({ date: "2027-01-09", time: "10:00", venueId: null }, venues)).toMatchObject({
        venue: DEFAULT_VENUE,
        spoken: "Sábado 9 de enero, 10:00, en Parque Tenis",
      })
  })

  it("día sin hora: el día y la sede. Sede sin día: nada", () => {
    expect(matchWhen({ date: "2027-01-09", time: null, venueId: null }, VENUES)).toMatchObject({
      day: "Sábado 9",
      time: null,
      spoken: "Sábado 9 de enero, en Parque Tenis",
    })
    expect(matchWhen({ date: null, time: null, venueId: "ducilo" }, VENUES)).toBeNull()
  })

  it("si no se pudieron leer las sedes, no afirma ninguna", () => {
    for (const venueId of [null, "ducilo"])
      expect(matchWhen({ date: "2027-01-09", time: "10:00", venueId }, null)).toMatchObject({
        time: "10:00",
        venue: null,
        spoken: "Sábado 9 de enero, 10:00",
      })
  })
})

describe("sedes para la web", () => {
  it("una sede que no está en la lista no se muestra como Parque Tenis, y queda en el log", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {})
    expect(shownVenue(VENUES, "otra")).toBeNull()
    expect(log).toHaveBeenCalledOnce()
  })

  it("al pie van todas, salvo en los torneos de 2026 ya jugados y si no se pudieron leer", () => {
    expect(footerVenues(VENUES, { year: 2027, status: "active" })).toEqual(VENUES)
    expect(footerVenues(VENUES, { year: 2027, status: "finished" })).toEqual(VENUES)
    expect(footerVenues(VENUES, { year: 2026, status: "active" })).toEqual(VENUES)
    expect(footerVenues(VENUES, { year: 2026, status: "finished" })).toEqual([])
    expect(footerVenues(null, { year: 2027, status: "active" })).toEqual([])
  })
})

describe("categoryWhen", () => {
  const row = (id: string, over: Partial<MatchSlotRow>): MatchSlotRow => ({
    id, bracket: "main", round_number: 1, position: 0, zone: null, participant_a_id: "a", participant_b_id: "b",
    winner_id: null, score: null, scheduled_date: "2027-01-09", scheduled_time: "10:00:00", ...over,
  })

  it("los programados sin jugar, tengan rivales o no", () => {
    const when = categoryWhen(
      [
        row("listo", {}),
        row("sin-rivales", { round_number: 2, participant_a_id: null, participant_b_id: null }),
        row("jugado", { winner_id: "a", score: "6-0 6-0" }),
        row("sin-dia", { scheduled_date: null, scheduled_time: null, venue_id: "ducilo" }),
      ],
      VENUES,
    )
    expect([...when.keys()]).toEqual(["listo", "sin-rivales"])
    expect(when.get("listo")?.time).toBe("10:00")
  })

  it("un pase libre no figura como programado, en el cuadro ni en el repechaje", () => {
    const rows = [
      row("pase", { participant_b_id: null }),
      row("pase-rep", { bracket: "repechaje", participant_a_id: null }),
      row("espera-rival", { bracket: "repechaje", position: 1, participant_a_id: "c", participant_b_id: null }),
      row("siguiente", { bracket: "repechaje", round_number: 2, participant_a_id: "b", participant_b_id: null }),
    ]
    expect([...categoryWhen(rows, VENUES).keys()]).toEqual(["espera-rival", "siguiente"])
  })
})

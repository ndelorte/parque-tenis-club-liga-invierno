import { describe, expect, it } from "vitest"
import { editionChip } from "../editionChip"

const t = (status: "active" | "upcoming" | "finished", registration_open = false) => ({ status, registration_open })

describe("editionChip", () => {
  it("finalizada, aunque el flag de inscripción haya quedado tildado", () => {
    expect(editionChip(t("finished", true), false, "finished")).toEqual({ label: "Finalizada", tone: "finished", cta: "Ver podio" })
  })
  it("inscripción abierta", () => {
    expect(editionChip(t("active", true), true, "registration")).toEqual({ label: "Inscripción abierta", tone: "upcoming", cta: "Inscribí tu equipo" })
    expect(editionChip(t("upcoming", true), true)).toMatchObject({ label: "Inscripción abierta" })
  })
  it("próxima sin inscripción", () => {
    expect(editionChip(t("upcoming"), false)).toEqual({ label: "Próxima", tone: "upcoming", cta: "Ver edición" })
  })
  it("inscripción cerrada y cuadros sin sortear: no dice En juego", () => {
    expect(editionChip(t("active", false), false, "drawing")).toEqual({ label: "Armando los cuadros", tone: "upcoming", cta: "Ver equipos inscriptos" })
  })
  it("cierre vencido con el flag todavía tildado: los equipos no son públicos", () => {
    expect(editionChip(t("active", true), false, "drawing")).toEqual({ label: "Armando los cuadros", tone: "upcoming", cta: "Ver edición" })
  })
  it("con fixture: en juego", () => {
    expect(editionChip(t("active"), false, "playing")).toEqual({ label: "En juego", tone: "active", cta: "Ver tabla y fixture" })
  })
  it("sin etapa conocida, una edición activa figura en juego", () => {
    expect(editionChip(t("active"), false)).toMatchObject({ label: "En juego", tone: "active" })
  })
})

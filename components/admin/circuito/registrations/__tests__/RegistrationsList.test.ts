import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"
import type { RegistrationStatus } from "@/lib/circuito/registration/types"

// Qué se puede hacer con una inscripción según su estado. La lista abre en Pendientes: para
// dibujar otra pestaña sin navegador se cambia el valor inicial de ese estado.
const tab = vi.hoisted(() => ({ current: "pending" }))
vi.mock("react", async (original) => {
  const react = await original<typeof import("react")>()
  return { ...react, useState: (initial: unknown) => react.useState(initial === "pending" ? tab.current : initial) }
})
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
vi.mock("@/app/actions/circuito", () => ({}))
vi.mock("@/app/actions/circuito-americanos", () => ({}))
vi.mock("@/app/actions/circuito-registrations", () => ({}))

import { buildRegistrationsPanel } from "@/lib/circuito/registration/panel"
import { RegistrationsList } from "../RegistrationsList"
import type { RegistrationEvent } from "../registrationEvent"

const statuses: RegistrationStatus[] = ["pending", "confirmed", "rejected"]
const model = buildRegistrationsPanel({
  registrations: statuses.map((status) => ({
    id: `r-${status}`,
    playerName: `Persona ${status}`,
    contactPhone: "11 5555 0101",
    createdAt: "2027-03-01T10:00:00Z",
    entries: [{ id: `e-${status}`, categoryId: "c", partnerName: null, status, paid: false, participantId: null }],
  })),
  categories: [{ id: "c", slug: "caballeros-segunda-single", name: "Single Caballeros Segunda", type: "single", draw_size: null }],
  participants: [],
  players: [],
  titles: new Map(),
})
const render = (type: RegistrationEvent["type"], status: RegistrationStatus) => {
  tab.current = status
  return renderToStaticMarkup(createElement(RegistrationsList, { event: { type, id: "x", slug: "s" }, model, players: [] }))
}

describe("Volver a pendiente", () => {
  it("está solo en las confirmadas de un americano, y dice de quién es", () => {
    const html = render("americano", "confirmed")
    expect(html).toContain('Volver a pendiente<span class="sr-only"> la inscripción de Persona confirmed en Single Caballeros Segunda</span>')
    expect(html.match(/Volver a pendiente/g)).toHaveLength(1)
    for (const status of ["pending", "rejected"] as const) {
      expect(render("americano", status)).toContain(`Persona ${status}`)
      expect(render("americano", status)).not.toContain("Volver a pendiente")
    }
  })

  it("en un torneo mensual no está en ningún estado", () => {
    for (const status of statuses) {
      expect(render("monthly", status)).toContain(`Persona ${status}`)
      expect(render("monthly", status)).not.toContain("Volver a pendiente")
    }
  })
})

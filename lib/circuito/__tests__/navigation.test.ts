import { describe, expect, it } from "vitest"
import { NAV_LINKS } from "@/lib/site"
import { circuitoNavLinks, clubNavLinks, menuMidMaster } from "../navigation"

type Slugs = { midMasterSlug: string | null; finalMasterSlug: string | null }
const slugs: Slugs = { midMasterSlug: "mid-master-2027", finalMasterSlug: "final-master-2027" }

function currents(pathname: string, over: Partial<Slugs> = {}) {
  const links = circuitoNavLinks({ pathname, ...slugs, ...over })
  return Object.fromEntries(links.filter((l) => l.current).map((l) => [l.label, l.current]))
}

describe("circuitoNavLinks", () => {
  it("lista Torneos, Ranking, Final Master, Mid Master y Reglamento, en ese orden", () => {
    const links = circuitoNavLinks({ pathname: "/circuito-del-parque", ...slugs })
    expect(links.map((l) => l.label)).toEqual(["Torneos", "Ranking", "Final Master", "Mid Master", "Reglamento"])
    expect(links.map((l) => l.href)).toEqual([
      "/circuito-del-parque/torneos",
      "/circuito-del-parque/ranking",
      "/circuito-del-parque/especiales/final-master-2027",
      "/circuito-del-parque/especiales/mid-master-2027",
      "/circuito-del-parque/reglamento",
    ])
  })

  it("sin edición de Mid Master no hay link (no hay página a la cual ir)", () => {
    const links = circuitoNavLinks({ pathname: "/circuito-del-parque", midMasterSlug: null, finalMasterSlug: null })
    expect(links.map((l) => l.label)).toEqual(["Torneos", "Ranking", "Final Master", "Reglamento"])
    expect(links[2].href).toBe("/circuito-del-parque/final-master")
  })

  it("marca una sola sección, y distingue la página de lo que contiene", () => {
    expect(currents("/circuito-del-parque")).toEqual({})
    expect(currents("/circuito-del-parque/torneos")).toEqual({ Torneos: "page" })
    expect(currents("/circuito-del-parque/torneos/us-open-2026")).toEqual({ Torneos: "true" })
    expect(currents("/circuito-del-parque/torneos/us-open-2026/primera")).toEqual({ Torneos: "true" })
    expect(currents("/circuito-del-parque/ranking")).toEqual({ Ranking: "page" })
    expect(currents("/circuito-del-parque/reglamento")).toEqual({ Reglamento: "page" })
    expect(currents("/circuito-del-parque/final-master")).toEqual({ "Final Master": "true" })
    expect(currents("/circuito-del-parque/final-master", { finalMasterSlug: null })).toEqual({ "Final Master": "page" })
  })

  it("marca los especiales, también una edición anterior del Final Master", () => {
    expect(currents("/circuito-del-parque/especiales/final-master-2027")).toEqual({ "Final Master": "page" })
    expect(currents("/circuito-del-parque/especiales/final-master-2026/categorias/primera")).toEqual({ "Final Master": "true" })
    expect(currents("/circuito-del-parque/especiales/mid-master-2027")).toEqual({ "Mid Master": "page" })
    expect(currents("/circuito-del-parque/especiales/mid-master-2027/categorias/primera")).toEqual({ "Mid Master": "true" })
    expect(currents("/circuito-del-parque/especiales/mid-master-2026")).toEqual({})
  })
})

describe("menuMidMaster", () => {
  const edition = (slug: string, year: number, status: string) => ({ slug, year, status })

  it("prefiere la edición en juego; si no hay, la última terminada", () => {
    const finished = [edition("mid-master-2025", 2025, "finished"), edition("mid-master-2026", 2026, "finished")]
    expect(menuMidMaster(finished)?.slug).toBe("mid-master-2026")
    expect(menuMidMaster([...finished, edition("mid-master-2024", 2024, "active")])?.slug).toBe("mid-master-2024")
  })

  it("no enlaza borradores ni el Final Master", () => {
    expect(menuMidMaster([edition("mid-master-2027", 2027, "upcoming"), edition("final-master-2026", 2026, "finished")])).toBeNull()
    expect(menuMidMaster([])).toBeNull()
  })
})

describe("clubNavLinks", () => {
  it("conserva los links del sitio y marca el Circuito como sección", () => {
    const links = clubNavLinks("/circuito-del-parque/ranking")
    expect(links.map(({ label, href }) => ({ label, href }))).toEqual(NAV_LINKS)
    expect(links.filter((l) => l.current)).toEqual([
      { label: "Circuito del Parque", href: "/circuito-del-parque", current: "true" },
    ])
    expect(clubNavLinks("/circuito-del-parque").find((l) => l.current)?.current).toBe("page")
  })

  it("los links a partes de la home nunca son la página actual", () => {
    expect(clubNavLinks("/").every((l) => l.current === undefined)).toBe(true)
  })
})

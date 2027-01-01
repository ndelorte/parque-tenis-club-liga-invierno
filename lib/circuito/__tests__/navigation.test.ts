import { describe, expect, it } from "vitest"
import { NAV_LINKS } from "@/lib/site"
import { circuitoNavLinks, clubNavLinks, menuMidMaster } from "../navigation"

type Slugs = { midMasterSlug: string | null; finalMasterSlug: string | null }
const slugs: Slugs = { midMasterSlug: "mid-master-2027", finalMasterSlug: "final-master-2027" }

function currents(pathname: string, over: Partial<Slugs> = {}) {
  const links = circuitoNavLinks({ pathname, ...slugs, ...over })
  return Object.fromEntries(links.filter((l) => l.current).map((l) => [l.label, l.current]))
}

const labels = (links: ReturnType<typeof circuitoNavLinks>, width: "wide" | "narrow") =>
  links.filter((l) => !l.only || l.only === width).map((l) => l.label)

describe("circuitoNavLinks", () => {
  it("Americanos va entre Ranking y Final Master; en celular los dos Master se juntan en uno", () => {
    const links = circuitoNavLinks({ pathname: "/circuito-del-parque", ...slugs })
    expect(labels(links, "wide")).toEqual(["Torneos", "Ranking", "Americanos", "Final Master", "Mid Master"])
    expect(labels(links, "narrow")).toEqual(["Torneos", "Ranking", "Americanos", "Master"])
    expect(links.map((l) => l.href)).toEqual([
      "/circuito-del-parque/torneos",
      "/circuito-del-parque/ranking",
      "/circuito-del-parque/americanos",
      "/circuito-del-parque/especiales/final-master-2027",
      "/circuito-del-parque/especiales/mid-master-2027",
      "/circuito-del-parque/master",
    ])
  })

  it("sin edición de Mid Master no hay link (no hay página a la cual ir)", () => {
    const links = circuitoNavLinks({ pathname: "/circuito-del-parque", midMasterSlug: null, finalMasterSlug: null })
    expect(labels(links, "wide")).toEqual(["Torneos", "Ranking", "Americanos", "Final Master"])
    expect(labels(links, "narrow")).toEqual(["Torneos", "Ranking", "Americanos", "Master"])
    expect(links[3].href).toBe("/circuito-del-parque/final-master")
  })

  it("marca una sola sección, y distingue la página de lo que contiene", () => {
    expect(currents("/circuito-del-parque")).toEqual({})
    expect(currents("/circuito-del-parque/torneos")).toEqual({ Torneos: "page" })
    expect(currents("/circuito-del-parque/torneos/us-open-2026")).toEqual({ Torneos: "true" })
    expect(currents("/circuito-del-parque/torneos/us-open-2026/primera")).toEqual({ Torneos: "true" })
    expect(currents("/circuito-del-parque/ranking")).toEqual({ Ranking: "page" })
    expect(currents("/circuito-del-parque/americanos")).toEqual({ Americanos: "page" })
    expect(currents("/circuito-del-parque/americanos/doble-24-marzo-2027")).toEqual({ Americanos: "true" })
    expect(currents("/circuito-del-parque/reglamento")).toEqual({}) // va en el pie, no en el menú
  })

  // Cada ancho muestra uno solo: el del Master que se está viendo, o "Master".
  it("en las páginas de un Master marca también la entrada de celular", () => {
    const master = { Master: "true" }
    expect(currents("/circuito-del-parque/master")).toEqual({ Master: "page" })
    expect(currents("/circuito-del-parque/final-master")).toEqual({ "Final Master": "true", ...master })
    expect(currents("/circuito-del-parque/final-master", { finalMasterSlug: null })).toEqual({ "Final Master": "page", ...master })
    const at = (slug: string) => currents(`/circuito-del-parque/especiales/${slug}`)
    expect(at("final-master-2027")).toEqual({ "Final Master": "page", ...master })
    // También una edición anterior del Final Master.
    expect(at("final-master-2026/categorias/primera")).toEqual({ "Final Master": "true", ...master })
    expect(at("mid-master-2027")).toEqual({ "Mid Master": "page", ...master })
    expect(at("mid-master-2027/categorias/primera")).toEqual({ "Mid Master": "true", ...master })
    expect(at("mid-master-2026")).toEqual(master)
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

  it("los perfiles de jugador son parte del Circuito", () => {
    for (const path of ["/jugadores/ejemplo", "/jugadores/ejemplo/vs/otro"]) {
      expect(clubNavLinks(path).filter((l) => l.current)).toEqual([
        { label: "Circuito del Parque", href: "/circuito-del-parque", current: "true" },
      ])
    }
  })

  it("los links a partes de la home nunca son la página actual", () => {
    expect(clubNavLinks("/").every((l) => l.current === undefined)).toBe(true)
  })
})

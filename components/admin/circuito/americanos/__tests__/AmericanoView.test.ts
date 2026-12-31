import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }))
vi.mock("@/app/actions/circuito", () => ({}))
vi.mock("@/app/actions/circuito-americanos", () => ({}))
vi.mock("@/app/actions/circuito-registrations", () => ({}))
vi.mock("@/lib/data/circuito/monthlyTitles", () => ({}))
vi.mock("@/lib/data/circuito/participants", () => ({}))
vi.mock("@/lib/data/circuito/registrations", () => ({}))

import { americanoList } from "@/lib/circuito/americanoSeason"
import { AMERICANOS_CALENDAR_2027 } from "@/lib/circuito/calendar2027"
import { MIGRATION_036_MESSAGE } from "@/lib/circuito/pendingMigrations"
import { buildAmericanoPanelExamples, EXAMPLE_AMERICANOS } from "@/lib/fixtures/americanoPanel"
import { AmericanoList } from "../AmericanoList"
import { AmericanoView } from "../AmericanoView"

const examples = buildAmericanoPanelExamples()
const render = (name: string) => renderToStaticMarkup(createElement(AmericanoView, examples[name]))
/** El botón con ese texto, para ver si está deshabilitado. */
const button = (html: string, text: string) => html.match(/<button[^>]*>.*?<\/button>/g)!.find((b) => b.includes(text))!

describe("lista de americanos", () => {
  const html = renderToStaticMarkup(createElement(AmericanoList, { rows: americanoList(AMERICANOS_CALENDAR_2027, EXAMPLE_AMERICANOS) }))
  it("cada fecha con su modalidad y su estado; las que faltan se pueden crear", () => {
    for (const text of ["Finalizado", "Próximo", "Inscripción abierta", "Sin crear", "Sábado 17 de abril de 2027"]) expect(html).toContain(text)
    expect(html.match(/<li>/g)).toHaveLength(11)
    expect(html.match(/<button/g)).toHaveLength(6)
    expect(html).toContain("Americano de Doble, Lunes 16 de agosto de 2027")
  })
  it("uno que cambió de fecha está solo en la nueva: la original no se ofrece para crear", () => {
    expect(html).toContain("Domingo 30 de mayo de 2027")
    expect(html).not.toContain("25 de mayo")
  })
})

describe("un americano", () => {
  it("sin categorías no se puede abrir la inscripción ni publicar, y dice qué falta", () => {
    const html = render("nuevo")
    expect(html).toContain("Faltan las categorías: elegilas y guardalas antes de abrir la inscripción.")
    expect(button(html, "Abrir la inscripción")).toContain('aria-disabled="true"')
    expect(html).toContain("Todavía no hay categorías")
    expect(button(html, "Publicar resultados")).toMatch(/ disabled=""/)
  })

  it("con la inscripción abierta: pendientes con su contacto y la posible repetida, sin aviso de ascenso ni de pocos", () => {
    const html = render("abierta")
    expect(html).toContain("Cerrar la inscripción")
    expect(html).toContain("11 5555 0101")
    expect(html).toContain("Posible persona repetida")
    expect(html).toMatch(/Tiene \d+ inscripciones: no se puede sacar\./)
    expect(html).not.toMatch(/títulos|ascenso|con menos de/)
    expect(html).not.toContain("/panel-circuito/mensual")
    expect(html).toContain("La web la anuncia y recibe inscripciones hasta que la cierres acá.")
    expect(html).toMatch(/href="\/circuito-del-parque\/inscripcion\/americano\/single-10-abril-2027"[^>]*>Ver el formulario/)
  })

  it("al cerrar avisa qué categorías quedaron con menos de 4 parejas confirmadas", () => {
    const html = render("cerrada")
    expect(html).toContain("con menos de 4 parejas confirmadas")
    expect(html).toMatch(/Doble Damas Segunda: <span[^>]*>1</)
    expect(html).not.toMatch(/Doble Caballeros Segunda: <span/)
    expect(html).toContain("Abrila para que la web la anuncie y reciba inscripciones.")
    expect(html).not.toContain("Ver el formulario")
  })

  it("los confirmados ya están en los resultados, con los puntos de cada escalón, y avisa si no hay campeón", () => {
    const html = render("jugado")
    expect(html).toContain("8 de 30 con escalón")
    expect(html).toContain("Campeón: 250 puntos")
    expect(html).toContain("No hay ningún campeón. Es solo un aviso")
    // La otra categoría no tiene resultados: no impide publicar.
    expect(html).not.toContain("Faltan resultados")
    expect(button(html, "Publicar resultados")).not.toMatch(/ disabled=""/)
  })

  it("publicado: se corrigen los resultados, no la fecha ni las categorías", () => {
    const html = render("publicado")
    expect(html).toContain("volvé atrás la publicación")
    expect(html).toContain("Volver atrás la publicación")
    expect(html).toContain("lo que guardes cambia enseguida el Ranking y la Carrera")
    expect(html).toContain("no se le agregan categorías")
    expect(html).toContain("No se inscribió")
    expect(html).toContain("El americano ya está publicado: no recibe inscripciones.")
  })

  it("el Aniversario es solo la fecha y el equipo ganador", () => {
    for (const name of ["aniversario", "aniversario-publicado"]) {
      const html = render(name)
      expect(html).toContain("Equipo ganador")
      expect(html).not.toMatch(/Inscripciones|Categorías|Guardar resultados/)
    }
    expect(render("aniversario")).toContain("Se carga desde el día en que se juega.")
    expect(render("aniversario-publicado")).toContain('value="Los Lapachos del Fondo"')
  })

  it("sin la migración 036 lo dice, y si no se pudieron leer las inscripciones el resto anda igual", () => {
    expect(render("sin-036")).toContain(MIGRATION_036_MESSAGE)
    const html = render("sin-lectura")
    expect(html).toContain("No se pudieron leer las inscripciones")
    expect(html).toContain("Guardar categorías")
    expect(html).toContain("Publicación")
    // Resultados no afirma que no hay confirmados, ni se ofrece sacar una categoría ya elegida.
    expect(html).toContain("No se pudieron leer los confirmados")
    expect(html).not.toMatch(/Sin confirmados|No hay parejas confirmadas|No se inscribió/)
    expect(html.match(/<input type="checkbox"[^>]*checked=""[^>]*>/g)!.every((input) => input.includes("disabled"))).toBe(true)
  })
})

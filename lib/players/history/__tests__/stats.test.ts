import { describe, expect, it } from "vitest"
import {
  calcularPalmares,
  calcularRachas,
  calcularRecord,
  caraACara,
  etiquetaTorneo,
  filtrarPartidos,
  rivalesFrecuentes,
  unirHistoriales,
} from "../stats"
import { ordenarPartidos } from "../order"
import { instancia } from "../adapters/shared"
import type { Contexto, HistorialJugador, Jugador, Logro, Partido } from "../types"

// Datos ficticios.
const jugador = (playerId: string | null, nombre = playerId ?? "Sin Ficha"): Jugador => ({ playerId, nombre })
const contexto: Contexto = {
  competencia: "circuito",
  modalidad: "single",
  torneo: { id: "t1", nombre: "Abierto de Prueba", anio: 2026 },
  categoria: { id: "c1", nombre: "Categoría X" },
  cuadro: "principal",
  instancia: instancia("cuartos", "Cuartos de final"),
  fecha: { valor: "2026-05", precision: "mes" },
}
function partido(id: string, extra: Partial<Partido> = {}): Partido {
  return {
    ...contexto,
    id,
    ladoPropio: [jugador("yo")],
    ladoRival: [jugador("otra")],
    marcador: "6-1 6-1",
    posicionEnMarcador: 1,
    secuencia: { ronda: null, posicion: null },
    resultado: "ganado",
    esWO: false,
    marcadorIncompleto: false,
    ...extra,
  }
}
const mes = (valor: string) => ({ fecha: { valor, precision: "mes" as const } })
const dobles = (propio: string[], rival: string[]) => ({
  modalidad: "dobles" as const,
  ladoPropio: propio.map((p) => jugador(p)),
  ladoRival: rival.map((p) => jugador(p)),
})

describe("récord y filtros", () => {
  const lista = [
    partido("1"),
    partido("2", { resultado: "perdido", competencia: "liga", ...dobles(["yo", "x"], ["y", "z"]) }),
    partido("3", { ladoRival: [jugador(null)] }),
  ]

  it("R3: separado en single y dobles, y total; sin ficha también cuenta", () => {
    expect(calcularRecord(lista)).toEqual({
      single: { ganados: 2, perdidos: 0 },
      dobles: { ganados: 0, perdidos: 1 },
      total: { ganados: 2, perdidos: 1 },
    })
  })

  it("R5: un WO no cuenta aunque llegue en la lista", () => {
    expect(calcularRecord([partido("w", { esWO: true })]).total).toEqual({ ganados: 0, perdidos: 0 })
  })

  it("R1: filtra por competencia, modalidad y año", () => {
    expect(filtrarPartidos(lista, { competencia: "liga" }).map((p) => p.id)).toEqual(["2"])
    expect(filtrarPartidos(lista, { modalidad: "single" }).map((p) => p.id)).toEqual(["1", "3"])
    expect(filtrarPartidos(lista, { anio: 2025 })).toEqual([])
  })
})

describe("cara a cara (R2)", () => {
  const lista = [
    partido("s"),
    partido("d", { resultado: "perdido", ...dobles(["yo", "x"], ["otra", "z"]) }),
    partido("j", dobles(["yo", "otra"], ["y", "z"])),
    partido("n", { ladoRival: [jugador(null, "otra")] }),
  ]

  it("suma single y dobles en lados opuestos; los compañeros van aparte", () => {
    const c = caraACara(lista, "otra")
    expect(c.partidos.map((p) => p.id)).toEqual(["d", "s"])
    expect(c.record.total).toEqual({ ganados: 1, perdidos: 1 })
    expect(c.juntos.map((p) => p.id)).toEqual(["j"])
  })

  it("rivales más frecuentes: solo con ficha", () => {
    expect(rivalesFrecuentes(lista, 1)).toEqual([{ playerId: "otra", nombre: "otra", partidos: 2, ganados: 1, perdidos: 1 }])
  })
})

describe("orden (R7) y rachas", () => {
  it("más reciente primero; en el mismo mes y torneo, la ronda más avanzada", () => {
    const lista = [
      partido("viejo", mes("2026-04")),
      partido("cuartos"),
      partido("final", { instancia: instancia("final", "Final") }),
      partido("dia", { fecha: { valor: "2026-05-10", precision: "dia" } }),
      partido("nuevo", mes("2026-06")),
      partido("sin-mes", { fecha: { valor: "2026", precision: "anio" } }),
    ]
    const esperado = ["nuevo", "dia", "final", "cuartos", "viejo", "sin-mes"]
    expect(ordenarPartidos(lista).map((p) => p.id)).toEqual(esperado)
    expect(ordenarPartidos([...lista].reverse()).map((p) => p.id)).toEqual(esperado)
    expect(unirHistoriales([{ partidos: lista, logros: [], rondas: [] }]).partidos.map((p) => p.id)).toEqual(esperado)
  })

  it("R7: en la misma categoría el repechaje es posterior al cuadro principal, sea cual sea la ronda", () => {
    const rep = { cuadro: "repechaje" as const }
    const lista = [
      partido("p-octavos", { instancia: instancia("octavos", "Octavos de final") }),
      partido("p-cuartos", { resultado: "perdido" }),
      partido("r-octavos", { ...rep, instancia: instancia("octavos", "Octavos de final") }),
      partido("r-cuartos", { ...rep, resultado: "perdido" }),
      partido("otra-cat", { categoria: { id: "c2", nombre: "Categoría Y" }, instancia: instancia("final", "Final") }),
    ]
    const esperado = ["r-cuartos", "r-octavos", "p-cuartos", "p-octavos", "otra-cat"]
    expect(ordenarPartidos(lista).map((p) => p.id)).toEqual(esperado)
    expect(ordenarPartidos([...lista].reverse()).map((p) => p.id)).toEqual(esperado)
    // Jugado: gana octavos, pierde cuartos, gana y pierde en el repechaje.
    expect(calcularRachas(lista.slice(0, 4))).toEqual({
      actual: { resultado: "perdido", cantidad: 1 },
      mejorVictorias: 1,
    })
  })

  it("R7: con la misma instancia decide la ronda de la fuente, después la posición y al final el id", () => {
    const zona = (id: string, ronda: number | null, posicion: number | null, resultado: Partido["resultado"]) =>
      partido(id, { instancia: instancia("zona", "Zona A"), secuencia: { ronda, posicion }, resultado })
    // Los ids van al revés que las rondas: el orden no depende de ellos.
    const lista = [
      zona("a", 1, 0, "ganado"),
      zona("b", 2, 0, "ganado"),
      zona("c", 3, 0, "perdido"),
      zona("d", 3, 1, "perdido"),
      zona("e", null, null, "ganado"),
      zona("f", null, null, "ganado"),
    ]
    const esperado = ["d", "c", "b", "a", "e", "f"]
    expect(ordenarPartidos(lista).map((p) => p.id)).toEqual(esperado)
    expect(ordenarPartidos([...lista].reverse()).map((p) => p.id)).toEqual(esperado)
    expect(calcularRachas(lista).actual).toEqual({ resultado: "perdido", cantidad: 2 })
  })

  it("racha actual y mejor racha de victorias", () => {
    const lista = ["ganado", "ganado", "ganado", "perdido", "ganado", "perdido", "perdido"].map((r, i) =>
      partido(String(i), { resultado: r as Partido["resultado"], ...mes(`2026-0${i + 1}`) }),
    )
    expect(calcularRachas(lista)).toEqual({ actual: { resultado: "perdido", cantidad: 2 }, mejorVictorias: 3 })
    expect(calcularRachas([])).toEqual({ actual: null, mejorVictorias: 0 })
  })
})

describe("palmarés", () => {
  const logro = (tipo: Logro["tipo"]): Logro => ({
    tipo,
    competencia: contexto.competencia,
    modalidad: contexto.modalidad,
    torneo: contexto.torneo,
    categoria: contexto.categoria,
    fecha: contexto.fecha,
    porEquipo: false,
  })
  const historial = (logros: Logro[], rondas: Contexto[] = [contexto]): HistorialJugador => ({ partidos: [], logros, rondas })

  it("R8: títulos y finales, con año, torneo y categoría; sin mejor ronda", () => {
    const p = calcularPalmares(historial([logro("campeon"), logro("finalista")]))
    expect(p.titulos).toHaveLength(1)
    expect(p.finales).toHaveLength(1)
    expect(p.titulos[0]).toMatchObject({ torneo: { anio: 2026, nombre: "Abierto de Prueba" }, categoria: { nombre: "Categoría X" } })
    expect(p.mejorRonda).toBeNull()
  })

  it("R8: sin títulos ni finales, la mejor ronda del cuadro principal", () => {
    const semi = { ...contexto, instancia: instancia("semifinal", "Semifinales") }
    const repechaje = { ...contexto, cuadro: "repechaje" as const, instancia: instancia("final", "Final") }
    expect(calcularPalmares(historial([], [contexto, semi, repechaje])).mejorRonda).toBe(semi)
    expect(calcularPalmares(historial([], [])).mejorRonda).toBeNull()
  })

  it("A1: el campeón de repechaje se lista aparte y por defecto no es título", () => {
    const h = historial([logro("campeon_repechaje")])
    const porDefecto = calcularPalmares(h)
    expect(porDefecto.titulos).toEqual([])
    expect(porDefecto.campeonRepechaje).toHaveLength(1)
    expect(porDefecto.mejorRonda).toBe(contexto)

    const contando = calcularPalmares(h, { repechajeCuentaComoTitulo: true })
    expect(contando.titulos).toHaveLength(1)
    expect(contando.campeonRepechaje).toHaveLength(1)
    expect(contando.mejorRonda).toBeNull()
  })

  it("R4: el repechaje va etiquetado junto al torneo", () => {
    expect(etiquetaTorneo({ torneo: contexto.torneo, cuadro: "repechaje" })).toBe("Abierto de Prueba (repechaje)")
  })
})

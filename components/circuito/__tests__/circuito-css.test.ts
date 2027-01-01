import { readFileSync } from "fs"
import { join } from "path"
import { describe, expect, it } from "vitest"

// La identidad del Circuito no puede salir del Circuito (la home también usa
// data-identity="circuito") y sus colores tienen que leerse en los dos modos.

const read = (file: string) =>
  readFileSync(join(process.cwd(), "components/circuito", file), "utf-8").replace(/\/\*[\s\S]*?\*\//g, "")
const css = read("circuito.css")
const globals = readFileSync(join(process.cwd(), "app/globals.css"), "utf-8")
const SCOPE = '.circuito[data-identity="circuito"]'

interface Rule {
  selector: string
  body: string
}

// Reglas de primer nivel; adentro de @media y @layer se mira un nivel más.
function rules(source: string): Rule[] {
  const result: Rule[] = []
  let depth = 0
  let start = 0
  let open = 0
  for (let i = 0; i < source.length; i++) {
    if (source[i] === "{" && depth++ === 0) open = i
    if (source[i] === "}" && --depth === 0) {
      const selector = source.slice(start, open).trim()
      const body = source.slice(open + 1, i)
      if (/^@(media|layer)/.test(selector)) result.push(...rules(body))
      else if (!selector.startsWith("@keyframes")) result.push({ selector, body })
      start = i + 1
    }
  }
  return result
}

const all = rules(css)
const torneo = rules(read("torneo.css"))
const cuadro = rules(read("cuadro.css"))
const zonas = rules(read("zonas.css"))
const ranking = rules(read("ranking.css"))
const master = rules(read("master.css"))
const reglamento = rules(read("reglamento.css"))
const inscripcion = rules(read("inscripcion.css"))
const americanos = rules(read("americanos.css"))
const paginaMaster = rules(read("pagina-master.css"))
const perfil = rules(read("perfil.css"))
const pie = rules(read("pie.css"))

function tokens(selector: string, source = all): Record<string, string> {
  const found = source.filter((r) => r.selector.split(",").some((s) => s.trim() === selector))
  return Object.assign({}, ...found.map((r) => Object.fromEntries([...r.body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2]]))))
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

const light = tokens(SCOPE)
const dark = { ...light, ...tokens(`.dark ${SCOPE}`) }
const darkBlock = { ...light, ...tokens(`${SCOPE} .dark`) }

describe("circuito.css", () => {
  it("toda regla está acotada al contenedor del Circuito", () => {
    expect(all.length).toBeGreaterThan(5)
    expect(torneo.length).toBeGreaterThan(1)
    expect(cuadro.length).toBeGreaterThan(0)
    expect(zonas.length).toBeGreaterThan(0)
    expect(ranking.length).toBeGreaterThan(0)
    expect(master.length).toBeGreaterThan(0)
    expect(reglamento.length).toBeGreaterThan(0)
    expect(inscripcion.length).toBeGreaterThan(0)
    expect(americanos.length).toBeGreaterThan(0)
    expect(paginaMaster.length).toBeGreaterThan(0)
    expect(perfil.length).toBeGreaterThan(0)
    expect(pie.length).toBeGreaterThan(0)
    const loose = [...all, ...torneo, ...cuadro, ...zonas, ...ranking, ...master, ...reglamento, ...inscripcion, ...americanos, ...paginaMaster, ...perfil, ...pie].flatMap((r) => r.selector.split(",")).filter((s) => !s.includes(SCOPE))
    expect(loose).toEqual([])
  })

  it("usa los colores de la identidad", () => {
    expect(light).toMatchObject({
      "--background": "#f4f6f2",
      "--muted-foreground": "#4f5f55",
      "--clay": "#d4622a",
      "--accent": "#af5122",
      "--board": "#1c3a2a",
      "--brand": "#2c5a41",
      "--ring": "#af5122",
    })
    expect(dark).toMatchObject({
      "--background": "#0e1a13",
      "--surface": "#13241a",
      "--foreground": "#eef1ec",
      "--muted-foreground": "#a7b4aa",
      "--clay": "#d4622a",
      "--ring": "#d4e04a",
    })
  })

  it.each([
    ["claro", light],
    ["oscuro", dark],
  ])("modo %s: texto 4,5:1, controles y foco 3:1", (_name, t) => {
    const low: string[] = []
    const check = (fg: string, bg: string, min: number) => {
      const value = contrast(t[fg], t[bg])
      if (value < min) low.push(`${fg} sobre ${bg}: ${value.toFixed(2)}`)
    }
    for (const bg of ["--background", "--surface", "--card"]) {
      for (const fg of ["--foreground", "--muted-foreground", "--accent-dark"]) check(fg, bg, 4.5)
      for (const fg of ["--border-strong", "--draw-line", "--ring", "--court-net"]) check(fg, bg, 3)
    }
    check("--cdp-tinta", "--background", 4.5)
    for (const bg of ["--board", "--court-net"]) check("--board-foreground", bg, 4.5)
    check("--accent-foreground", "--accent", 4.5)
    check("--brand-foreground", "--brand", 4.5)
    expect(low).toEqual([])
  })

  it("sobre la franja de polvo, el foco llega a 3:1 en los dos modos", () => {
    const clay = globals.match(/--court-clay:\s*(#[0-9a-f]{6})/)![1]
    expect(tokens(`${SCOPE} .court-stripe-header`)["--ring"]).toBe("var(--board-foreground)")
    for (const t of [light, dark]) expect(contrast(t["--board-foreground"], clay)).toBeGreaterThanOrEqual(3)
  })

  it("la barra del club y el menú, siempre oscuros, se leen en los dos modos", () => {
    for (const bg of [light["--cdp-barra"], light["--cdp-menu"], dark["--cdp-barra"], dark["--cdp-menu"]]) {
      expect(contrast(darkBlock["--foreground"], bg)).toBeGreaterThanOrEqual(4.5)
      expect(contrast(darkBlock["--muted-foreground"], bg)).toBeGreaterThanOrEqual(4.5)
      expect(contrast(darkBlock["--ring"], bg)).toBeGreaterThanOrEqual(3)
      expect(contrast(darkBlock["--clay"], bg)).toBeGreaterThanOrEqual(3)
    }
    // Sección actual del menú y "Saltar al contenido": noche sobre polvo.
    expect(contrast("#0e1a13", light["--clay"])).toBeGreaterThanOrEqual(4.5)
  })

  it("landing de torneo: textos sobre zócalo, tablero y polvo, 4,5:1", () => {
    const own = tokens(SCOPE, torneo)
    const socles = [own["--cdp-zocalo"], tokens(`.dark ${SCOPE}`, torneo)["--cdp-zocalo"], light["--board"], own["--cdp-noche"]]
    for (const bg of socles) {
      expect(contrast(darkBlock["--foreground"], bg)).toBeGreaterThanOrEqual(4.5)
      expect(contrast(darkBlock["--muted-foreground"], bg)).toBeGreaterThanOrEqual(4.5)
      expect(contrast(own["--cdp-suave"], bg)).toBeGreaterThanOrEqual(4.5)
      expect(contrast(darkBlock["--ring"], bg)).toBeGreaterThanOrEqual(3)
    }
    for (const plane of [own, { ...own, ...tokens(`.dark ${SCOPE}`, torneo) }]) {
      expect(contrast(plane["--cdp-plano-tinta"], plane["--cdp-plano"])).toBeGreaterThanOrEqual(4.5)
      for (const mark of ["--cdp-plano-flecha", "--cdp-plano-foco"])
        expect(contrast(plane[mark], plane["--cdp-plano"])).toBeGreaterThanOrEqual(3)
    }
    expect(contrast(own["--cdp-noche"], light["--clay"])).toBeGreaterThanOrEqual(4.5)
    for (const t of [light, dark])
      for (const bg of ["--accent", "--brand"]) expect(contrast("#ffffff", t[bg])).toBeGreaterThanOrEqual(4.5)
  })
  it("cuadro: textos 4,5:1 y borde del partido por jugarse 3:1 en los dos modos", () => {
    const own = tokens(SCOPE, torneo)
    for (const t of [light, dark]) {
      // Ganador: blanco y cal atenuada sobre verde club. Etiqueta "Campeón": blanco sobre tablero.
      for (const fg of ["#ffffff", own["--cdp-suave"]]) expect(contrast(fg, t["--brand"])).toBeGreaterThanOrEqual(4.5)
      for (const fg of ["--cdp-tinta", "--muted-foreground"])
        expect(contrast(t[fg], t["--surface"])).toBeGreaterThanOrEqual(4.5)
      for (const bg of ["--surface", "--background"]) expect(contrast(t["--clay"], t[bg])).toBeGreaterThanOrEqual(3)
    }
    expect(contrast("#ffffff", "#1c3a2a")).toBeGreaterThanOrEqual(4.5)
  })

  it("día, hora y sede: textos 4,5:1, el renglón en polvo (texto grande) y los bordes 3:1", () => {
    const own = tokens(SCOPE, torneo)
    for (const t of [light, dark]) {
      expect(contrast(own["--cdp-noche"], t["--clay"])).toBeGreaterThanOrEqual(4.5) // otra sede
      expect(contrast(t["--foreground"], t["--surface"])).toBeGreaterThanOrEqual(4.5) // Parque Tenis
      expect(contrast(t["--draw-line"], t["--surface"])).toBeGreaterThanOrEqual(3)
    }
    // Destacados, sobre el zócalo de cada modo. 3:1 vale desde 18,66 px en negrita.
    for (const bg of [own["--cdp-zocalo"], tokens(`.dark ${SCOPE}`, torneo)["--cdp-zocalo"]]) {
      expect(contrast(darkBlock["--clay"], bg)).toBeGreaterThanOrEqual(3)
      expect(contrast(darkBlock["--muted-foreground"], bg)).toBeGreaterThanOrEqual(3)
    }
    const sizes = [...read("torneo.css").matchAll(/\.cdp-cuando \{[^}]*?font(?:-size)?: (?:(\d+) )?(\d+)px/g)]
    expect(sizes.map((m) => Number(m[2]))).toEqual([26, 20])
    expect(sizes[0][1]).toBe("800")
  })

  it("americanos: el 250 (texto grande) 3:1 y los planos de campeones y del desglose 4,5:1", () => {
    const own = tokens(SCOPE, torneo)
    for (const t of [light, dark]) {
      expect(contrast(t["--accent"], t["--background"])).toBeGreaterThanOrEqual(3)
      expect(contrast("#ffffff", t["--brand"])).toBeGreaterThanOrEqual(4.5) // etiqueta "Americano"
    }
    for (const bg of ["#1c3a2a", own["--cdp-noche"]]) expect(contrast("#ffffff", bg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(own["--cdp-suave"], "#1c3a2a")).toBeGreaterThanOrEqual(4.5)
  })

  it("ranking: textos 4,5:1; flechas, barras y foco 3:1 en los dos modos", () => {
    const own = tokens(SCOPE, torneo)
    const leader = tokens(`${SCOPE} .cdp-torneo.cdp-k`, ranking)["--cdp-lider"]
    // El 1: blanco, cal atenuada y foco de pelota sobre tablero.
    for (const fg of ["#ffffff", own["--cdp-suave"], "#d4e04a"]) expect(contrast(fg, leader)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(own["--cdp-suave"], own["--cdp-noche"])).toBeGreaterThanOrEqual(4.5) // franja de meses
    for (const t of [light, dark]) {
      for (const bg of ["--background", "--surface"])
        for (const fg of ["--cdp-tinta", "--muted-foreground"]) expect(contrast(t[fg], t[bg])).toBeGreaterThanOrEqual(4.5)
      // Pestaña activa, bandera del 1 y corte: noche sobre polvo. Fila señalada: blanco sobre polvo oscuro.
      expect(contrast(own["--cdp-noche"], t["--clay"])).toBeGreaterThanOrEqual(4.5)
      expect(contrast("#ffffff", t["--accent"])).toBeGreaterThanOrEqual(4.5)
      expect(contrast(t["--clay"], t["--background"])).toBeGreaterThanOrEqual(3)
    }
  })

  it("inscripción: textos 4,5:1; campos, casillas, números de paso y foco 3:1 en los dos modos", () => {
    const own = tokens(SCOPE, torneo)
    // Botón de la franja: cal sobre noche.
    expect(contrast("#eef1ec", own["--cdp-noche"])).toBeGreaterThanOrEqual(4.5)
    for (const t of [light, dark]) {
      expect(contrast(own["--cdp-noche"], t["--clay"])).toBeGreaterThanOrEqual(4.5) // banderas
      for (const bg of [t["--accent"], "#8f3f18"]) expect(contrast("#ffffff", bg)).toBeGreaterThanOrEqual(4.5) // botón
      for (const bg of ["--background", "--surface"]) {
        for (const fg of ["--cdp-tinta", "--foreground", "--muted-foreground"]) expect(contrast(t[fg], t[bg])).toBeGreaterThanOrEqual(4.5)
        for (const fg of ["--accent", "--ring"]) expect(contrast(t[fg], t[bg])).toBeGreaterThanOrEqual(3)
      }
    }
  })

  it("perfil: textos 4,5:1 en los dos modos; el foco sobre el partido ganado, 3:1", () => {
    const own = tokens(SCOPE, torneo)
    for (const t of [light, dark]) {
      expect(contrast(t["--accent"], t["--background"])).toBeGreaterThanOrEqual(3) // récord total: texto grande
      // Filtro elegido, y el otro sobre su plano.
      expect(contrast(t["--background"], t["--cdp-tinta"])).toBeGreaterThanOrEqual(4.5)
      expect(contrast(t["--foreground"], t["--surface"])).toBeGreaterThanOrEqual(4.5)
      expect(contrast(own["--cdp-noche"], t["--clay"])).toBeGreaterThanOrEqual(4.5) // "Campeón"
      for (const fg of ["#ffffff", own["--cdp-suave"]])
        for (const bg of ["--brand", "--board"]) expect(contrast(fg, t[bg])).toBeGreaterThanOrEqual(4.5)
      expect(contrast("#ffffff", t["--accent"])).toBeGreaterThanOrEqual(4.5) // "Ganó"
      expect(contrast("#d4e04a", t["--brand"])).toBeGreaterThanOrEqual(3)
      // Cara a cara: el marcador grande sobre el tablero, y el campo del buscador.
      for (const fg of [t["--clay"], "#ffffff", own["--cdp-suave"]]) expect(contrast(fg, "#1c3a2a")).toBeGreaterThanOrEqual(3)
      for (const bg of ["--surface", "--background"]) expect(contrast(t["--muted-foreground"], t[bg])).toBeGreaterThanOrEqual(4.5)
    }
  })

  it("Master: el título sobre la foto, 3:1; sobre el tablero, 4,5:1", () => {
    // Peor caso bajo el título: blanco puro en la foto, con el velo al 62 %.
    const veil = "#" + [14, 26, 19].map((v) => Math.round(v * 0.62 + 255 * 0.38).toString(16).padStart(2, "0")).join("")
    expect(contrast(darkBlock["--foreground"], veil)).toBeGreaterThanOrEqual(3)
    for (const bg of ["#1c3a2a", "#0e1a13"]) expect(contrast(darkBlock["--foreground"], bg)).toBeGreaterThanOrEqual(4.5)
    // Clasificados: el campeón va en blanco sobre verde club.
    for (const t of [light, dark]) expect(contrast("#ffffff", t["--brand"])).toBeGreaterThanOrEqual(4.5)
  })
})

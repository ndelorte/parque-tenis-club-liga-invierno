/**
 * Historial de un jugador por consola, para revisar a ojo contra el sitio.
 * Solo lectura, con la clave pública. No escribe archivos.
 *
 * Uso:
 *   npm run preview:historial -- --player <id o texto del nombre> [--vs <id o nombre>]
 */

import * as dotenv from "dotenv"
dotenv.config({ path: ".env.local", quiet: true })

import { createReadClient, readAll, run } from "./lib/maintenance"
import { parseArgs } from "./lib/utils"
import { getPlayerHistory } from "../lib/data/players/history"
import {
  calcularPalmares,
  calcularRachas,
  calcularRecord,
  caraACara,
  etiquetaTorneo,
  rivalesFrecuentes,
  type Record3,
} from "../lib/players/history/stats"
import type { Contexto, Jugador, Logro, Partido } from "../lib/players/history/types"

interface Ficha {
  id: string
  display_name: string
}

const sinTildes = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim()

function buscar(fichas: Ficha[], texto: string): Ficha {
  const porId = fichas.find((f) => f.id === texto)
  if (porId) return porId
  const buscado = sinTildes(texto)
  const exactas = fichas.filter((f) => sinTildes(f.display_name) === buscado)
  const palabras = buscado.split(/\s+/)
  const parecidas = exactas.length
    ? exactas
    : fichas.filter((f) => palabras.every((p) => sinTildes(f.display_name).includes(p)))
  if (parecidas.length === 1) return parecidas[0]
  if (parecidas.length === 0) throw new Error(`No hay ningún jugador que coincida con "${texto}"`)
  const lista = parecidas.slice(0, 20).map((f) => `  ${f.id}  ${f.display_name}`)
  throw new Error(`Hay ${parecidas.length} jugadores que coinciden con "${texto}". Pasá el id:\n${lista.join("\n")}`)
}

const nombres = (lado: Jugador[]) => lado.map((j) => j.nombre).join(" / ") || "(sin datos)"

const donde = (c: Contexto | Logro) =>
  [c.fecha.valor, c.competencia, etiquetaTorneo(c), c.categoria?.nombre, c.modalidad].filter(Boolean).join(" · ")

function linea(p: Partido): string {
  const companero = p.modalidad === "dobles" ? ` (con ${nombres(p.ladoPropio)})` : ""
  const incompleto = p.marcadorIncompleto ? " [marcador incompleto]" : ""
  return `  ${p.resultado === "ganado" ? "G" : "P"}  ${donde(p)} · ${p.instancia.etiqueta} · vs ${nombres(p.ladoRival)}${companero} · ${p.marcador} [games propios: ${p.posicionEnMarcador}.º]${incompleto}`
}

function record(r: Record3): string {
  const marca = (m: { ganados: number; perdidos: number }) => `${m.ganados}-${m.perdidos}`
  return `single ${marca(r.single)} · dobles ${marca(r.dobles)} · total ${marca(r.total)}`
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (typeof args.player !== "string") throw new Error("Uso: --player <id o nombre> [--vs <id o nombre>]")
  if (args.vs === true) throw new Error("Falta el jugador después de --vs")

  const fichas = await readAll<Ficha>(createReadClient(), "players", "id, display_name")
  const jugador = buscar(fichas, args.player)
  const rival = typeof args.vs === "string" ? buscar(fichas, args.vs) : null
  const historial = await getPlayerHistory(jugador.id)
  const { partidos } = historial

  console.log(`\n${jugador.display_name} (${jugador.id})`)
  console.log(`\nHistorial (${partidos.length} partidos)`)
  partidos.forEach((p) => console.log(linea(p)))

  console.log(`\nRécord: ${record(calcularRecord(partidos))}`)
  const rachas = calcularRachas(partidos)
  const actual = rachas.actual ? `${rachas.actual.cantidad} ${rachas.actual.resultado}(s)` : "sin partidos"
  console.log(`Racha actual: ${actual} · mejor racha de victorias: ${rachas.mejorVictorias}`)

  const palmares = calcularPalmares(historial)
  console.log("\nPalmarés")
  const logros = (titulo: string, lista: Logro[]) => {
    console.log(`  ${titulo}: ${lista.length}`)
    lista.forEach((l) => console.log(`    ${donde(l)}${l.porEquipo ? " (por equipo)" : ""}`))
  }
  logros("Títulos", palmares.titulos)
  logros("Finales perdidas", palmares.finales)
  logros("Campeón de repechaje", palmares.campeonRepechaje)
  if (palmares.mejorRonda) {
    console.log(`  Mejor ronda: ${palmares.mejorRonda.instancia.etiqueta} (${donde(palmares.mejorRonda)})`)
  }

  console.log("\nRivales más frecuentes")
  rivalesFrecuentes(partidos).forEach((r) => console.log(`  ${r.nombre}: ${r.partidos} (${r.ganados}-${r.perdidos})`))

  if (rival) {
    const cruce = caraACara(partidos, rival.id)
    console.log(`\nCara a cara con ${rival.display_name}: ${record(cruce.record)}`)
    cruce.partidos.forEach((p) => console.log(linea(p)))
    console.log(`\nJugaron juntos: ${cruce.juntos.length}`)
    cruce.juntos.forEach((p) => console.log(linea(p)))
  }
}

run(main)

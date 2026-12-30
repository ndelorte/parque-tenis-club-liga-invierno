import type { CSSProperties } from "react"
import Link from "next/link"
import { Flecha } from "./flecha"
import { Escena } from "./torneo-hero"
import { displayWidthEm, roundLines } from "@/lib/circuito/displayText"
import type { ActiveTournamentRow, TournamentRow } from "@/lib/circuito/seasonTournaments"

/** Primera pantalla con el año al lado del título: "Torneos 2027", "Ranking 2027". */
export function TituloAnual({ word, year }: { word: string; year: number }) {
  const words = [word, String(year)]
  const style = {
    "--ancho": displayWidthEm(words.join(" ")),
    "--ancho-celular": Math.max(...words.map(displayWidthEm)),
  } as CSSProperties
  return (
    <Escena
      className="cdp-p-escena"
      style={style}
      title={
        <>
          <span>{words[0]}</span> <span>{words[1]}</span>
        </>
      }
    />
  )
}

function Ronda({ label, isFinal }: { label: string; isFinal: boolean }) {
  const [first, second] = roundLines(label)
  const width = Math.max(displayWidthEm(first), displayWidthEm(second ?? ""))
  return (
    <span className="cdp-p-ronda" data-final={isFinal || undefined} style={{ "--ancho": width } as CSSProperties}>
      <span className="sr-only">{label}</span>
      <span aria-hidden="true">
        {first}
        {second && (
          <>
            {/* "Semifinales" es una sola palabra: en celular va de corrido. */}
            {first !== "Semi" && " "}
            <br />
            {second}
          </>
        )}
      </span>
    </span>
  )
}

/** Torneos en juego, todos del mismo tamaño. */
export function TorneosActivos({ tournaments }: { tournaments: ActiveTournamentRow[] }) {
  if (tournaments.length === 0) return null
  const style = { "--ancho": Math.max(...tournaments.map((t) => displayWidthEm(t.name))) } as CSSProperties
  return (
    <section aria-labelledby="t-activos">
      <h2 id="t-activos" className="sr-only">
        En juego
      </h2>
      <ul className="cdp-p-activos" style={style}>
        {tournaments.map((t) => (
          <li key={t.id}>
            <Link href={t.href}>
              {t.round && <Ronda label={t.round} isFinal={t.isFinal} />}{" "}
              <span className="cdp-p-nombre">
                <span>{t.name}</span>
              </span>{" "}
              <span className="cdp-p-dato">{t.detail}</span>{" "}
              <span className="cdp-p-ir">
                Ver torneo
                <Flecha />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Los demás torneos del año, con mes y estado. */
export function TorneosDelAnio({
  tournaments,
  year,
  title,
}: {
  tournaments: TournamentRow[]
  year: number
  title: string
}) {
  return (
    <section className="cdp-p-resto" aria-labelledby="t-resto">
      <h2 id="t-resto">{title}</h2>
      {tournaments.length === 0 ? (
        <p>Todavía no hay torneos cargados para {year}.</p>
      ) : (
        <ol className="cdp-compacta" style={{ "--filas": Math.ceil(tournaments.length / 2) } as CSSProperties}>
          {tournaments.map((t) => {
            const content = (
              <>
                <span className="cdp-f-ronda" data-peso={t.isGrandSlam ? "grand-slam" : "mes"}>
                  {t.monthName}
                </span>{" "}
                <span className="cdp-f-nombre">{t.name}</span>{" "}
                <span className="cdp-f-estado">
                  {t.isGrandSlam && <b>Grand Slam</b>} <span>{t.statusText}</span>
                </span>
              </>
            )
            return <li key={t.id}>{t.href ? <Link href={t.href}>{content}</Link> : <div>{content}</div>}</li>
          })}
        </ol>
      )}
    </section>
  )
}

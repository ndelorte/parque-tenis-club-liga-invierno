import type { CSSProperties } from "react"
import Link from "next/link"
import { balancedLines, displayWidthEm } from "@/lib/circuito/displayText"
import type { HeadToHead } from "@/lib/players/profiles/headToHead"
import { profilePath, type ProfileName } from "@/lib/players/profiles/links"
import { BuscarRival, FilaPartido, Marca, markWidthEm, recordStyle, Seccion } from "./partes-jugador"

// Cortes de perfil.css: hasta ese ancho de pantalla, en px, los nombres van uno debajo del otro.
const STACK_CUTS = [930, 1040, 1210, 1320, 1439]

// Se apilan solo si lado a lado quedarían más chicos que los títulos de sección (84 px). La cuenta
// da la pantalla más angosta en la que entran dos renglones de `width` em a 84 px (168) junto al
// tablero (15vw por em de marcador) y lo fijo: márgenes, separaciones y relleno (292).
function stackedUntil(width: number, markWidth: number) {
  if (width <= 2.2) return // un nombre corto va siempre al lado
  if (width > 4.5) return "siempre" // uno muy largo, nunca: tampoco en celular
  const fitsFrom = (168 * width + 292) / (1 - 0.15 * markWidth)
  return STACK_CUTS.find((cut) => fitsFrom <= cut) ?? 1439
}

// "Salas perdió", a 23 px, con el relleno y el borde de la etiqueta.
const labelWidthPx = (label: string) => Math.ceil(displayWidthEm(label) * 24.5 + 34)

interface Props extends HeadToHead {
  player: ProfileName
  rival: ProfileName
  rivalSearch: string // adónde va el buscador
}

/** Cara a cara entre dos jugadores. Recibe todo armado (lib/players/profiles/headToHead.ts). */
export function PaginaCaraACara({ player, rival, rivalSearch, total, split, summary, last, meetings }: Props) {
  const names = [player, rival].map(({ name }) => balancedLines(name))
  const width = Math.max(...names.flat().map(displayWidthEm))
  const markWidth = markWidthEm(total)
  const style = { "--ancho": width, "--ancho-marca": markWidth } as CSSProperties
  return (
    <main className="cdp-torneo cdp-i cdp-j">
      <section aria-labelledby="titulo">
        <div className="cdp-i-cabecera">
          <p className="cdp-i-bandera">
            <span>Cara a cara</span>
          </p>
          <h1 id="titulo" className="sr-only">
            {player.name} contra {rival.name}
          </h1>
          <div className="cdp-j-duelo" data-apilado={stackedUntil(width, markWidth)} style={style}>
            <Lado slug={player.slug} lines={names[0]} />
            <p className="cdp-j-tablero">
              <Marca {...total} />
            </p>
            <Lado slug={rival.slug} lines={names[1]} />
          </div>
          <p className="cdp-j-resumen">{summary}</p>
        </div>
      </section>
      {last ? (
        <>
          <section className="cdp-j-seccion cdp-j-partes" aria-label="Por modalidad">
            <ul className="cdp-j-record" style={recordStyle(split)}>
              {split.map(({ label, won, lost }) => (
                <li key={label}>
                  <span>{label}</span>
                  <Marca won={won} lost={lost} />
                </li>
              ))}
              <li>
                <span>Último cruce</span>
                <LastMeeting text={last} />
              </li>
            </ul>
          </section>
          <Seccion id="cruces" title="Los cruces">
            <ol className="cdp-j-partidos cdp-j-cruces" style={{ "--etiqueta": `${Math.max(...meetings.map((m) => labelWidthPx(m.label)))}px` } as CSSProperties}>
              {meetings.map(({ id, tournament, people, ...row }) => (
                <FilaPartido key={id} {...row}>
                  {tournament}
                  {people && <small>{people}</small>}
                </FilaPartido>
              ))}
            </ol>
          </Seccion>
        </>
      ) : (
        <section className="cdp-j-seccion cdp-j-vacio cdp-j-primer">
          <p>Primer cruce</p>
          <p>Todavía no jugaron entre sí. Cuando se crucen, el partido va a aparecer acá.</p>
        </section>
      )}
      <section className="cdp-j-seccion cdp-j-otro">
        <BuscarRival action={rivalSearch} label={`Comparar a ${player.name} con otro jugador`} />
      </section>
    </main>
  )
}

function Lado({ slug, lines }: { slug: string; lines: string[] }) {
  return (
    <p className="cdp-j-lado">
      <Link href={profilePath(slug)} prefetch={false}>
        <span>{lines[0]}</span>
        {lines[1] && (
          <>
            {" "}
            <span>{lines[1]}</span>
          </>
        )}
      </Link>
    </p>
  )
}

// "Marzo 2027": en celular, el mes y el año van en dos renglones.
function LastMeeting({ text }: { text: string }) {
  const style = { "--ancho": displayWidthEm(text), "--ancho-celular": Math.max(...text.split(" ").map(displayWidthEm)) } as CSSProperties
  return (
    <span className="cdp-j-ultimo" style={style}>
      {text}
    </span>
  )
}

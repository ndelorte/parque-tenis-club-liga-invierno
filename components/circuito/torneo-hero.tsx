import type { CSSProperties } from "react"
import Image from "next/image"
import Link from "next/link"
import { titleLayout } from "@/lib/circuito/displayText"
import type { TournamentLanding } from "@/lib/circuito/tournamentLanding"

interface Props {
  name: string
  landing: Pick<TournamentLanding, "status" | "statusText" | "facts">
}

// Primera pantalla de la landing de un torneo: título gigante, datos y foto de
// la cancha cortada en diagonal. El tamaño del título lo calcula torneo.css con
// el ancho estimado del nombre: entra siempre, sin medir en el navegador.
export function TorneoHero({ name, landing }: Props) {
  const { lines, wideEm, narrowEm, dataBelow } = titleLayout(name)
  const style = { "--ancho": wideEm, "--ancho-celular": narrowEm } as CSSProperties
  const [first, second] = lines
  const title = (
    <>
      <span>{first}</span>
      {second && (
        <>
          {" "}
          <span className="cdp-t-sangria">{second}</span>
        </>
      )}
    </>
  )

  return (
    <div className="cdp-t-escena" data-datos={dataBelow ? "abajo" : undefined} data-renglones={lines.length} style={style}>
      <div className="cdp-t-foto">
        <Image
          src="/images/circuito/cancha.jpg"
          alt="Cancha de polvo de ladrillo del club, vacía."
          fill
          preload
          sizes="(max-width: 760px) 100vw, 48vw"
        />
      </div>
      <div className="cdp-t-filo" aria-hidden="true" />
      <div className="cdp-t-portada">
        <h1 className="cdp-t-titulo">{title}</h1>
        <ul className="cdp-t-datos">
          <li data-estado={landing.status}>{landing.statusText}</li>
          {landing.facts.map((fact) => (
            <li key={fact}>{fact}</li>
          ))}
          <li className="cdp-t-volver">
            <Link href="/circuito-del-parque" className="cdp-enlace">
              Todos los torneos
            </Link>
          </li>
        </ul>
      </div>
      {/* El mismo título recortado con la forma de la foto: en modo claro cambia
          de verde a cal al cruzar el corte. */}
      <div className="cdp-t-doble" aria-hidden="true">
        <p className="cdp-t-titulo">{title}</p>
      </div>
    </div>
  )
}

import type { CSSProperties } from "react"
import Image from "next/image"
import Link from "next/link"
import { displayWidthEm, titleLines } from "@/lib/circuito/displayText"
import { TORNEOS_PATH } from "@/lib/circuito/navigation"

interface Props {
  name: string // "Final Master"
  facts: string[]
  withPhoto: boolean // la foto es del Final Master: el Mid Master no tiene propia
}

/** Primera pantalla de un Master: el título sobre la foto grupal o, sin foto, sobre el tablero. */
export function MasterHero({ name, facts, withPhoto }: Props) {
  const lines = titleLines(name)
  const style = {
    "--ancho": displayWidthEm(name),
    "--ancho-celular": Math.max(...lines.map(displayWidthEm)),
  } as CSSProperties
  return (
    <div className="cdp-m-hero dark" data-sin-foto={!withPhoto || undefined}>
      {withPhoto && (
        <div className="cdp-m-foto">
          <Image
            src="/images/circuito/final-master-2026.jpg"
            alt="Foto grupal de noche en la cancha 3: jugadores del Final Master 2026 con los trofeos del Circuito."
            fill
            preload
            // En celular la foto se recorta a lo alto: se ve a unas dos veces el ancho de la pantalla.
            sizes="(max-width: 760px) 200vw, 100vw"
          />
        </div>
      )}
      <div className="cdp-m-texto">
        <h1 style={style}>
          {lines.map((line, i) => (
            <span key={line}>
              {i > 0 && " "}
              {line}
            </span>
          ))}
        </h1>
        <div className="cdp-m-datos">
          {facts.map((fact) => (
            <p key={fact}>{fact}</p>
          ))}
          <Link href={TORNEOS_PATH} className="cdp-enlace">
            Todos los torneos
          </Link>
        </div>
      </div>
    </div>
  )
}

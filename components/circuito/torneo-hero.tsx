import type { ComponentProps, CSSProperties, ReactNode } from "react"
import Image from "next/image"
import Link from "next/link"
import { titleLayout } from "@/lib/circuito/displayText"
import { TORNEOS_PATH } from "@/lib/circuito/navigation"
import type { EntryHero } from "@/lib/circuito/seasonTournaments"
import type { TournamentLanding } from "@/lib/circuito/tournamentLanding"

interface Props {
  name: string
  landing: Pick<TournamentLanding | EntryHero, "status" | "statusText" | "facts">
  withBackLink?: boolean // "Todos los torneos" bajo los datos
  registrationHref?: string | null // botón "Inscribirme" bajo los datos
}

// Foto de la cancha cortada en diagonal, con el título encima.
export function Escena({
  title,
  children,
  className = "",
  ...rest
}: Omit<ComponentProps<"div">, "title"> & { title: ReactNode }) {
  return (
    <div {...rest} className={`cdp-t-escena ${className}`.trim()}>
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
        {children}
      </div>
      {/* El mismo título recortado con la forma de la foto: en modo claro cambia
          de verde a cal al cruzar el corte. */}
      <div className="cdp-t-doble" aria-hidden="true">
        <p className="cdp-t-titulo">{title}</p>
      </div>
    </div>
  )
}

// Primera pantalla de la landing de un torneo: título gigante, datos y foto de
// la cancha cortada en diagonal. El tamaño del título lo calcula torneo.css con
// el ancho estimado del nombre: entra siempre, sin medir en el navegador.
export function TorneoHero({ name, landing, withBackLink = true, registrationHref = null }: Props) {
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
    <Escena
      title={title}
      data-datos={dataBelow ? "abajo" : undefined}
      data-renglones={lines.length}
      style={style}
    >
      <ul className="cdp-t-datos">
        <li data-estado={landing.status}>{landing.statusText}</li>
        {landing.facts.map((fact) => (
          <li key={fact}>{fact}</li>
        ))}
        {withBackLink && (
          <li className="cdp-t-volver">
            <Link href={TORNEOS_PATH} className="cdp-enlace">
              Todos los torneos
            </Link>
          </li>
        )}
        {registrationHref && (
          <li className="cdp-t-accion">
            <Link href={registrationHref} className="cdp-boton">
              Inscribirme
            </Link>
          </li>
        )}
      </ul>
    </Escena>
  )
}

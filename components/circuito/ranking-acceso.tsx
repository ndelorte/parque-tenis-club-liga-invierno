import Image from "next/image"
import Link from "next/link"
import { Flecha } from "./flecha"

interface Props {
  title?: "Ranking" | "Carrera" // la pestaña a la que lleva
  year: number
  href: string
  text: string | null
}

/** Acceso grande al ranking o, de un año anterior, a su Carrera. */
export function RankingAcceso({ title = "Ranking", year, href, text }: Props) {
  return (
    <section className="cdp-ranking" aria-label={title}>
      <Link href={href}>
        <span className="cdp-ranking-foto">
          <Image src="/images/fondo-liga.jpeg" alt="" fill sizes="(max-width: 760px) 100vw, 48vw" />
        </span>
        <span className="cdp-ranking-filo" aria-hidden="true" />
        <span>
          <span className="cdp-grande">
            {title}
            <br />
            <span>
              {year} <Flecha />
            </span>
          </span>
          {text && <span className="cdp-grande-dato">{text}</span>}
        </span>
      </Link>
    </section>
  )
}

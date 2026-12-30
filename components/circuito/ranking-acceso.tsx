import Image from "next/image"
import Link from "next/link"
import { Flecha } from "./flecha"

/** Acceso grande al ranking del año. */
export function RankingAcceso({ year, href, text }: { year: number; href: string; text: string | null }) {
  return (
    <section className="cdp-ranking" aria-label="Ranking">
      <Link href={href}>
        <span className="cdp-ranking-foto">
          <Image src="/images/fondo-liga.jpeg" alt="" fill sizes="(max-width: 760px) 100vw, 48vw" />
        </span>
        <span className="cdp-ranking-filo" aria-hidden="true" />
        <span>
          <span className="cdp-grande">
            Ranking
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

import Link from "next/link"
import { TORNEOS_PATH } from "@/lib/circuito/navigation"
import { rankingHref } from "@/lib/circuito/rankingYear"
import { Flecha } from "./flecha"

/** Final de la página de un Master: todos los torneos y el ranking (de otro año, su Carrera). */
export function MasterCierre({ year, currentYear }: { year: number; currentYear: number }) {
  return (
    <section className="cdp-m-cierre dark" aria-label="Seguir">
      <Link href={TORNEOS_PATH}>
        <span className="cdp-grande">
          Todos los{" "}
          <span>
            torneos <Flecha />
          </span>
        </span>
      </Link>
      <p>
        <Link href={rankingHref("/circuito-del-parque/ranking", year, currentYear)} className="cdp-enlace">
          {year < currentYear ? "Carrera" : "Ranking"} {year}
        </Link>
      </p>
    </section>
  )
}

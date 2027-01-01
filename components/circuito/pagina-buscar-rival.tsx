import Link from "next/link"
import { RIVALS_LISTED, type RivalSearch } from "@/lib/players/profiles/headToHead"
import { headToHeadPath, profilePath, rivalSearchPath, type ProfileName } from "@/lib/players/profiles/links"
import { Cabecera } from "./cabecera"
import { BuscarRival, Seccion } from "./partes-jugador"

interface Props {
  player: ProfileName
  query: string
  result: RivalSearch | null // null: todavía no buscó
}

/** El buscador del cara a cara, cuando lo escrito no alcanza para saber con quién comparar. */
export function PaginaBuscarRival({ player, query, result }: Props) {
  return (
    <main className="cdp-torneo cdp-i cdp-j">
      <section aria-labelledby="titulo">
        <Cabecera flag="Cara a cara" title={player.name} facts={[]}>
          <p className="cdp-j-ranking">
            <Link href={profilePath(player.slug)} prefetch={false} className="cdp-enlace">
              Ver su perfil
            </Link>
          </p>
        </Cabecera>
      </section>
      <section className="cdp-j-seccion cdp-j-partes">
        <BuscarRival action={rivalSearchPath(player.slug)} label="Comparar con otro jugador" query={query} />
      </section>
      {result && result.found.length > 0 && (
        <Seccion id="resultados" title="¿Con quién?">
          <ul className="cdp-j-rivales">
            {result.found.map(({ slug, name }) => (
              <li key={slug}>
                <span>
                  <Link href={headToHeadPath(player.slug, slug)} prefetch={false}>
                    {name}
                  </Link>
                </span>
              </li>
            ))}
          </ul>
          {result.more && <p className="cdp-j-nota">Son los primeros {RIVALS_LISTED}. Si no está, escribí también el nombre.</p>}
        </Seccion>
      )}
      {result?.found.length === 0 && (
        <section className="cdp-j-seccion cdp-j-vacio">
          <p>Sin resultados</p>
          <p>No encontramos a otro jugador con “{query}”.</p>
        </section>
      )}
    </main>
  )
}

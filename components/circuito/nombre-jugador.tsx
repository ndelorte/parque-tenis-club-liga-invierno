import { Fragment } from "react"
import Link from "next/link"
import type { NameLinks } from "@/lib/players/profiles/links"

/** Un nombre; en dobles, cada uno lleva a su perfil. Sin `links`, solo el texto. */
export function NombreJugador({ name, links }: { name: string; links: NameLinks }) {
  if (!links) return name
  const parts = name.split("/")
  return parts.map((part, i) => {
    const href = links[i]
    return (
      <Fragment key={i}>
        {i > 0 && "/"}
        {href ? (
          <>
            {/^\s/.test(part) && " "}
            <Link href={href} prefetch={false} className="cdp-perfil" data-pareja={parts.length > 1 || undefined}>
              {part.trim()}
            </Link>
            {/\s$/.test(part) && " "}
          </>
        ) : (
          part
        )}
      </Fragment>
    )
  })
}

import type { CSSProperties } from "react"
import Link from "next/link"
import { displayWidthEm, titleLines } from "@/lib/circuito/displayText"
import type { RankedCategory } from "@/lib/circuito/fixedCategories"
import { TORNEOS_PATH } from "@/lib/circuito/navigation"
import type { OpenRegistrationRow } from "@/lib/circuito/openRegistrations"
import { groupCategories } from "@/lib/circuito/registration/form"
import { REGISTRATION_CLOSED } from "@/lib/circuito/registration/messages"
import { ClubConfirma } from "./inscripcion-confirma"
import { InscripcionForm } from "./inscripcion-form"

// Encabezado: bandera, título de un renglón (dos en celular) y datos. El tamaño lo
// calcula inscripcion.css con el ancho estimado del texto: entra siempre.
function Cabecera({ flag, title, facts }: { flag?: string; title: string; facts: string[] }) {
  const lines = titleLines(title)
  const style = {
    "--ancho": displayWidthEm(title),
    "--ancho-celular": Math.max(...lines.map(displayWidthEm)),
  } as CSSProperties
  return (
    <div className="cdp-i-cabecera" style={style}>
      {flag && (
        <p className="cdp-i-bandera">
          <span>{flag}</span>
        </p>
      )}
      <h1 id="titulo">
        <span>{lines[0]}</span>
        {lines[1] && (
          <>
            {" "}
            <span>{lines[1]}</span>
          </>
        )}
      </h1>
      {facts.length > 0 && (
        <ul className="cdp-i-datos">
          {facts.map((fact) => (
            <li key={fact}>{fact}</li>
          ))}
        </ul>
      )}
    </div>
  )
}

function Cierre({ text }: { text: string }) {
  return (
    <div className="cdp-i-cierre">
      <p>{text}</p>
      <Link href={TORNEOS_PATH} className="cdp-enlace">
        Todos los torneos
      </Link>
    </div>
  )
}

/** Formulario de un torneo. `categories: null`: la inscripción está cerrada. */
export function PaginaInscripcion({
  edition,
  facts,
  categories,
}: {
  edition: { slug: string; name: string; year: number }
  facts: string[]
  categories: (RankedCategory & { id: string })[] | null
}) {
  if (!categories) {
    return (
      <>
        <Cabecera title={edition.name} facts={facts} />
        <Cierre text={REGISTRATION_CLOSED} />
      </>
    )
  }
  return (
    <>
      <Cabecera flag="Inscripción abierta" title={edition.name} facts={facts} />
      <div className="cdp-i-cuerpo">
        <InscripcionForm
          editionSlug={edition.slug}
          categories={categories}
          groups={groupCategories(categories, edition.year)}
        />
        <aside className="cdp-i-lado" aria-labelledby="t-lado">
          <h2 id="t-lado">Cómo sigue</h2>
          <ol>
            <li>
              <p>
                <b>Mandás la inscripción.</b> Queda pendiente.
              </p>
            </li>
            <li>
              <p>
                <ClubConfirma strong />
              </p>
            </li>
            <li>
              <p>
                <b>Se arma el cuadro.</b> Te avisamos día y hora de tu primer partido.
              </p>
            </li>
          </ol>
        </aside>
      </div>
    </>
  )
}

/** Todas las inscripciones abiertas, para elegir. */
export function PaginaInscripciones({ rows }: { rows: OpenRegistrationRow[] }) {
  if (rows.length === 0) {
    return (
      <>
        <Cabecera title="Inscripciones" facts={[]} />
        <Cierre text="No hay inscripciones abiertas." />
      </>
    )
  }
  return (
    <>
      <Cabecera
        flag={rows.length === 1 ? "1 abierta" : `${rows.length} abiertas`}
        title="Inscripciones"
        facts={["Elegí en cuál te querés anotar"]}
      />
      <section aria-label="Inscripciones abiertas">
        <ul className="cdp-i-lista">
          {rows.map((row) => (
            <li key={row.id}>
              <Link href={row.href}>
                <span className="cdp-i-cuando">{row.when}</span>{" "}
                <span className="cdp-i-que" style={{ "--ancho": displayWidthEm(row.name) } as CSSProperties}>
                  <b>{row.name}</b> <span>{row.detail}</span>
                </span>{" "}
                <span className="cdp-i-ir">Inscribirme</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}

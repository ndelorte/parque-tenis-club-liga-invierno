import type { CSSProperties } from "react"
import Link from "next/link"
import { AMERICANOS_PATH } from "@/lib/circuito/americanoPages"
import { displayWidthEm, titleLines } from "@/lib/circuito/displayText"
import type { RankedCategory } from "@/lib/circuito/fixedCategories"
import { TORNEOS_PATH } from "@/lib/circuito/navigation"
import type { OpenRegistrationRow } from "@/lib/circuito/openRegistrations"
import { groupCategories } from "@/lib/circuito/registration/form"
import { REGISTRATION_CLOSED } from "@/lib/circuito/registration/messages"
import type { RegistrationTarget } from "@/lib/circuito/registration/types"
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

function Cierre({ text, type = "monthly" }: { text: string; type?: RegistrationTarget["type"] }) {
  return (
    <div className="cdp-i-cierre">
      <p>{text}</p>
      <Link href={type === "americano" ? AMERICANOS_PATH : TORNEOS_PATH} className="cdp-enlace">
        {type === "americano" ? "Todos los americanos" : "Todos los torneos"}
      </Link>
    </div>
  )
}

/** Formulario de un torneo mensual o de un americano. `categories: null`: la inscripción está cerrada. */
export function PaginaInscripcion({
  target,
  name,
  year,
  facts,
  categories,
}: {
  target: RegistrationTarget
  name: string
  year: number
  facts: string[]
  categories: (RankedCategory & { id: string })[] | null
}) {
  if (!categories) {
    return (
      <>
        <Cabecera title={name} facts={facts} />
        <Cierre text={REGISTRATION_CLOSED} type={target.type} />
      </>
    )
  }
  return (
    <>
      <Cabecera flag="Inscripción abierta" title={name} facts={facts} />
      <div className="cdp-i-cuerpo">
        <InscripcionForm target={target} categories={categories} groups={groupCategories(categories, year)} />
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

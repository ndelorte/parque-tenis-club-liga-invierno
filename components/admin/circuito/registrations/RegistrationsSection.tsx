import { Notice } from "@/components/admin/states"
import { categoriesBelowMinimum, MIN_CONFIRMED } from "@/lib/circuito/registration/minimum"
import { buildRegistrationsPanel } from "@/lib/circuito/registration/panel"
import { usesRules2027 } from "@/lib/circuito/season"
import { categoryFullName } from "@/lib/circuito/tournamentLanding"
import { getMonthlyTitles } from "@/lib/data/circuito/monthlyTitles"
import { getAllActivePlayers, getParticipantsOfCategories } from "@/lib/data/circuito/participants"
import { getCircuitoRegistrations } from "@/lib/data/circuito/registrations"
import type { CircuitoCategoryRow, CircuitoEditionRow } from "@/lib/data/circuito/types"
import { RegistrationSettings } from "./RegistrationSettings"
import { RegistrationsList } from "./RegistrationsList"

interface Props {
  edition: CircuitoEditionRow
  categories: CircuitoCategoryRow[]
}

async function load({ edition, categories }: Props) {
  const [registrations, participants] = await Promise.all([
    getCircuitoRegistrations(edition.id),
    getParticipantsOfCategories(categories.map((c) => c.id)),
  ])
  const entries = registrations.flatMap((r) => r.entries)
  const used = new Set(entries.filter((e) => e.status !== "rejected").map((e) => e.categoryId))
  const [players, titles] = await Promise.all([
    entries.length > 0 ? getAllActivePlayers() : [],
    // El aviso de ascenso es de la temporada 2027 en adelante (D46).
    getMonthlyTitles(edition, usesRules2027(edition.year) ? categories.filter((c) => used.has(c.id)).map((c) => c.slug) : []),
  ])
  return {
    model: buildRegistrationsPanel({ registrations, categories, participants, players, titles }),
    players,
    // Cuentan todos los inscriptos, también los cargados a mano (I8).
    belowMinimum:
      edition.registration_open !== undefined && usesRules2027(edition.year) && edition.status !== "finished"
        ? categoriesBelowMinimum(
            edition,
            categories,
            participants.map((p) => ({ categoryId: p.category_id, status: "confirmed" as const })),
          )
        : [],
  }
}

/** Inscripción online de un torneo mensual: abrirla, cerrarla y resolver los envíos. */
export async function RegistrationsSection(props: Props) {
  const { edition } = props
  const event = { type: "monthly" as const, id: edition.id, slug: edition.slug }
  const data = await load(props).catch(() => null)
  if (!data) console.error("No se pudo armar el panel de inscripciones del Circuito")
  return (
    <section aria-labelledby="inscripciones" className="mb-10 grid gap-5">
      <h2 id="inscripciones" className="font-heading text-2xl font-extrabold uppercase">
        Inscripciones
      </h2>
      <RegistrationSettings
        event={event}
        open={edition.registration_open}
        closesOn={edition.registration_closes_on}
        finished={edition.status === "finished"}
      />
      {data ? (
        <>
          {data.belowMinimum.length > 0 && <BelowMinimum items={data.belowMinimum} counted="Cuentan todos, también los cargados a mano." />}
          <RegistrationsList event={event} model={data.model} players={data.players} />
        </>
      ) : (
        <Notice variant="error" title="No se pudieron leer las inscripciones">
          Actualizá la página para volver a intentar.
        </Notice>
      )}
    </section>
  )
}

export function BelowMinimum({
  items,
  unit = "inscriptos",
  counted,
}: {
  items: { category: Pick<CircuitoCategoryRow, "id" | "name" | "type">; confirmed: number }[]
  unit?: string
  counted: string // qué se contó, en una frase
}) {
  return (
    <div role="status" className="rounded-lg border-l-4 border-pending bg-pending-soft px-4 py-3.5">
      <p className="font-bold">
        La inscripción está cerrada y {items.length === 1 ? "hay 1 categoría" : `hay ${items.length} categorías`} con menos de{" "}
        {MIN_CONFIRMED} {unit}
      </p>
      <ul className="mt-1.5 grid gap-x-6 text-sm sm:grid-cols-2">
        {items.map(({ category, confirmed }) => (
          <li key={category.id}>
            {categoryFullName(category)}: <span className="font-bold tabular-nums">{confirmed}</span>
          </li>
        ))}
      </ul>
      <p className="mt-1.5 text-sm">{counted} Es solo un aviso: no se cierra ni se borra nada.</p>
    </div>
  )
}

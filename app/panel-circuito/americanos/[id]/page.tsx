import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { AdminPageHeader, AdminShell } from "@/components/admin/admin-shell"
import { StateBadge } from "@/components/admin/circuito/americanos/AmericanoList"
import { AmericanoView } from "@/components/admin/circuito/americanos/AmericanoView"
import { americanoDateText, americanoTitle } from "@/lib/circuito/americanoPanel"
import { americanoState } from "@/lib/circuito/americanoSeason"
import { awardsPoints } from "@/lib/circuito/americanos"
import { getAmericanoForPanel } from "@/lib/data/circuito/americanos"
import { getAllActivePlayers } from "@/lib/data/circuito/participants"
import { getAmericanoRegistrations } from "@/lib/data/circuito/registrations"
import { getArgentinaDateKey } from "@/lib/dates/argentina"
import { isUuid } from "@/lib/uuid"

export const metadata: Metadata = { title: "Americano | Panel Circuito del Parque" }
export const dynamic = "force-dynamic"

export default async function AmericanoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const americano = isUuid(id) ? await getAmericanoForPanel(id) : null
  if (!americano) notFound()

  // El Aniversario no usa inscripciones ni fichas.
  const [registrations, players] = awardsPoints(americano.kind)
    ? await Promise.all([getAmericanoRegistrations(id).catch(() => null), getAllActivePlayers()])
    : [[], []]
  if (!registrations) console.error("No se pudieron leer las inscripciones de un americano")

  const date = americanoDateText(americano.date)
  return (
    <AdminShell panel="circuito" context="Americanos" currentSection="americanos" publicHref="/circuito-del-parque">
      <AdminPageHeader
        crumbs={[{ label: "Americanos", href: "/panel-circuito/americanos" }, { label: date }]}
        title={americanoTitle(americano.kind)}
        lede={date}
      />
      <p className="-mt-2 mb-6 flex flex-wrap items-center gap-x-4 gap-y-1">
        <StateBadge
          state={americanoState({ status: americano.status, registration_open: americano.registrationOpen })}
        />
        {awardsPoints(americano.kind) && (
          <a
            href="#resultados"
            className="inline-flex min-h-11 items-center font-semibold text-accent underline underline-offset-4"
          >
            Ir a los resultados
          </a>
        )}
      </p>
      <AmericanoView americano={americano} registrations={registrations} players={players} today={getArgentinaDateKey()} />
    </AdminShell>
  )
}

import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowRight } from "lucide-react"
import { getEditionForRegistration } from "@/lib/data/circuito/editions"
import { getCircuitoCategoriesForEdition } from "@/lib/data/circuito/categories"
import { getMonthlyDayStory } from "@/lib/data/circuito/dayStory"
import { AddCategoryForm } from "@/components/admin/circuito/AddCategoryForm"
import { DayStorySection } from "@/components/admin/circuito/DayStorySection"
import { VenueCounts } from "@/components/admin/circuito/VenueCounts"
import { RegistrationsSection } from "@/components/admin/circuito/registrations/RegistrationsSection"
import { AdminShell, AdminPageHeader } from "@/components/admin/admin-shell"

export const metadata: Metadata = { title: "Edición | Panel Circuito del Parque" }
export const dynamic = "force-dynamic"

export default async function CircuitoEditionPage({
  params,
}: {
  params: Promise<{ editionSlug: string }>
}) {
  const { editionSlug } = await params
  // Mismo estado que la web: si para ella el torneo terminó, para el panel también.
  const edition = await getEditionForRegistration(editionSlug)
  if (!edition) notFound()

  const categories = await getCircuitoCategoriesForEdition(edition.id)
  const singles = categories.filter((c) => c.type === "single")
  const dobles = categories.filter((c) => c.type === "dobles")

  return (
    <AdminShell
      panel="circuito"
      context="Mid Master y torneos mensuales"
      currentSection="mensual"
      publicHref={`/circuito-del-parque/torneos/${editionSlug}`}
    >
      <AdminPageHeader
        crumbs={[{ label: "Circuito mensual", href: "/panel-circuito/mensual" }, { label: edition.name }]}
        title={edition.name}
        lede="Resolvé las inscripciones de la web o elegí una categoría para inscribir a mano y cargar resultados."
      />
      <p className="-mt-2 mb-4">
        <a
          href="#categorias"
          className="inline-flex min-h-11 items-center font-semibold text-accent underline underline-offset-4"
        >
          Ir a las categorías
        </a>
      </p>

      <RegistrationsSection edition={edition} categories={categories} />

      <h2 id="categorias" className="scroll-mt-36 md:scroll-mt-24 font-heading text-2xl font-extrabold uppercase">
        Categorías
      </h2>

      <CategoryGroup title="Single" categories={singles} editionSlug={editionSlug} />
      <CategoryGroup title="Dobles" categories={dobles} editionSlug={editionSlug} />

      {categories.length > 0 && (
        <>
          <DayStorySection edition={edition} load={() => getMonthlyDayStory(edition, categories)} />
          <VenueCounts tournament="monthly" categoryIds={categories.map((c) => c.id)} />
        </>
      )}

      <AddCategoryForm editionId={edition.id} editionSlug={editionSlug} />
    </AdminShell>
  )
}

function CategoryGroup({
  title,
  categories,
  editionSlug,
}: {
  title: string
  categories: Array<{ id: string; name: string; slug: string; draw_size: number | null }>
  editionSlug: string
}) {
  if (categories.length === 0) return null
  return (
    <section className="mb-8">
      <h3 className="mb-2 mt-[22px] font-heading text-xl font-bold uppercase">{title}</h3>
      <ul role="list" className="divide-y divide-border overflow-hidden rounded-lg border border-border">
        {categories.map((cat) => (
          <li key={cat.id}>
            <Link
              href={`/panel-circuito/mensual/${editionSlug}/${cat.slug}`}
              className="press group flex min-h-14 items-center justify-between gap-3 bg-card px-4 py-2.5 text-foreground transition-colors hover:bg-surface focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-accent"
            >
              <span className="grid min-w-0">
                <span className="truncate font-bold">{cat.name}</span>
                <span className="text-sm text-muted-foreground">
                  {cat.draw_size ? `Cuadro generado · ${cat.draw_size} inscriptos` : "Sin cuadro todavía"}
                </span>
              </span>
              <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

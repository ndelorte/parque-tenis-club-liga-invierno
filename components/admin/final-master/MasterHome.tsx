import Link from "next/link"
import { ArrowRight, Crown } from "lucide-react"
import { AdminShell, AdminPageHeader } from "@/components/admin/admin-shell"
import { DayStorySection } from "@/components/admin/circuito/DayStorySection"
import { VenueCounts } from "@/components/admin/circuito/VenueCounts"
import { EmptyState, Notice } from "@/components/admin/states"
import { usesRules2027 } from "@/lib/circuito/season"
import { getMasterDayStory } from "@/lib/data/circuito/dayStory"
import {
  FinalMasterSchemaError,
  getFinalMasterCategorySummaries,
  getPlayedMasterCategories,
  type FinalMasterCategorySummary,
} from "@/lib/data/final-master"
import { normalizeType, type DbMmEdition } from "@/lib/data/mid-master/types"
import { FINAL_MASTER_MAX_ENTRIES } from "@/lib/final-master/draw"
import {
  FINAL_MASTER_STATUS_HINT,
  categoriesWithoutPlayedFinal,
  finalMasterStatusLabel,
  type FinalMasterStatus,
} from "@/lib/final-master/finish"
import { MASTER_KINDS, masterCategoryPath, type MasterKind } from "@/lib/final-master/kinds"
import { CreateMasterButton, FinalMasterStatusButtons } from "./FinalMasterActions"

const categoriesText = (year: number) => (usesRules2027(year) ? `las categorías que se jugaron en ${year}` : "las 10 categorías")

/** Para crearlo cuando todavía no existe. */
export function CreateMasterBox({ kind, year }: { kind: MasterKind; year: number }) {
  return (
    <div className="mb-4 grid gap-2 rounded-lg border border-border bg-card p-4">
      <p className="font-bold">
        {MASTER_KINDS[kind].name} {year}
      </p>
      <p className="text-sm text-muted-foreground">
        Todavía no está creado. Se crea como borrador con {categoriesText(year)} y no se ve en la web hasta que lo publiques.
      </p>
      <CreateMasterButton kind={kind} year={year} />
    </div>
  )
}

// Desde 2027: las que se jugaron después de crear el torneo.
async function MissingCategories({ kind, year, slugs }: { kind: MasterKind; year: number; slugs: ReadonlySet<string> }) {
  const played = await getPlayedMasterCategories(year).catch(() => null)
  if (!played) {
    return (
      <Notice variant="error" title="No se pudo verificar qué categorías se jugaron en el año" className="mb-4">
        Actualizá la página para volver a intentar.
      </Notice>
    )
  }
  const missing = played.filter((c) => !slugs.has(c.slug))
  if (missing.length === 0) return null
  return (
    <div className="mb-4 grid gap-2 rounded-lg border-l-4 border-pending bg-pending-soft p-4">
      <p className="font-bold">
        {missing.length === 1 ? "Falta una categoría que se jugó en el año" : `Faltan ${missing.length} categorías que se jugaron en el año`}
      </p>
      <ul className="list-disc pl-5 text-sm">
        {missing.map((c) => (
          <li key={c.slug}>
            {c.name} ({c.type === "single" ? "single" : "dobles"})
          </li>
        ))}
      </ul>
      <CreateMasterButton kind={kind} year={year} label="Agregar las que faltan" />
    </div>
  )
}

function CategoryCard({ kind, summary }: { kind: MasterKind; summary: FinalMasterCategorySummary }) {
  const { category, entriesCount, hasDraw, drawComplete } = summary
  const typeLabel = normalizeType(category.type) === "singles" ? "Singles" : "Dobles"
  return (
    <Link
      href={masterCategoryPath(kind, category.slug)}
      className="press group flex min-h-14 items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-2.5 text-foreground transition-colors hover:border-border-strong hover:bg-surface focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      <span className="grid min-w-0">
        <span className="text-sm text-muted-foreground">
          {typeLabel} · {entriesCount}/{FINAL_MASTER_MAX_ENTRIES} inscriptos ·{" "}
          <span className={drawComplete ? "font-semibold text-win" : hasDraw ? "font-semibold text-loss" : undefined}>
            {drawComplete ? "Cuadros armados" : hasDraw ? "Cuadros incompletos" : "Sin cuadros"}
          </span>
        </span>
        <span className="truncate font-bold">{category.name}</span>
      </span>
      <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  )
}

function Section({ kind, title, items }: { kind: MasterKind; title: string; items: FinalMasterCategorySummary[] }) {
  if (items.length === 0) return null
  return (
    <section>
      <h2 className="mb-2 mt-[22px] font-heading text-xl font-bold uppercase">{title}</h2>
      <ul role="list" className="grid gap-2 md:grid-cols-2">
        {items.map((s) => (
          <li key={s.category.id}>
            <CategoryCard kind={kind} summary={s} />
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Crear, armar, publicar y finalizar el Final Master o, desde 2027, el Mid Master. */
export async function MasterHome({
  kind,
  edition,
  newYear,
  children,
}: {
  kind: MasterKind
  edition: DbMmEdition | null
  newYear: number // el año de un torneo nuevo
  children?: React.ReactNode
}) {
  const { name } = MASTER_KINDS[kind]
  const year = edition?.year ?? newYear
  // Edición de un año anterior ya finalizada y sin la nueva creada: se ofrece
  // crear la del año actual. Con la anterior todavía abierta no, porque la nueva
  // pasaría a ser la vigente y la anterior desaparecería del panel y del sitio.
  const canCreateNewYear = !!edition && edition.status === "finished" && edition.year < newYear

  let summaries: FinalMasterCategorySummary[] = []
  let missingMigration = false
  let readError = ""
  if (edition) {
    try {
      summaries = await getFinalMasterCategorySummaries(edition.id)
    } catch (e) {
      if (e instanceof FinalMasterSchemaError) missingMigration = true
      else readError = e instanceof Error ? e.message : "No se pudieron leer las categorías."
    }
  }

  const status = (edition?.status ?? "upcoming") as FinalMasterStatus
  const statusLabel = finalMasterStatusLabel(status)
  const published = status !== "upcoming"
  const categoriesWithoutFinal = categoriesWithoutPlayedFinal(summaries)
  const singles = summaries.filter((s) => normalizeType(s.category.type) === "singles")
  const doubles = summaries.filter((s) => normalizeType(s.category.type) === "doubles")

  return (
    <AdminShell
      panel="circuito"
      context={edition ? `${name} ${year} · ${statusLabel}` : `${name} ${year}`}
      currentSection={kind === "final" ? "final-master" : "mid-master"}
      publicHref={
        edition && published
          ? `/circuito-del-parque/especiales/${edition.slug}`
          : kind === "final"
            ? "/circuito-del-parque/final-master"
            : "/circuito-del-parque"
      }
    >
      <AdminPageHeader
        title={name}
        lede="Cargá hasta 8 jugadores por categoría, armá los cuadros, publicá el torneo cuando esté listo y finalizalo cuando termine."
      />

      {!edition ? (
        <EmptyState
          title={`Todavía no hay ${name} ${year}`}
          icon={Crown}
          action={<CreateMasterButton kind={kind} year={year} />}
        >
          Se crea como borrador con {categoriesText(year)}. No se ve en la web hasta que lo publiques.
        </EmptyState>
      ) : (
        <>
          <div className="mb-4 grid gap-3 rounded-lg border border-border bg-card p-4">
            <div className="grid">
              <span className="text-sm text-muted-foreground">Estado</span>
              <span className="font-heading text-xl font-bold uppercase">{statusLabel}</span>
              <span className="text-sm text-muted-foreground">{FINAL_MASTER_STATUS_HINT[status]}</span>
            </div>
            {!missingMigration && (
              <FinalMasterStatusButtons
                editionId={edition.id}
                status={status}
                categoriesWithoutFinal={categoriesWithoutFinal}
                finalsUnknown={!!readError}
              />
            )}
          </div>

          {missingMigration && (
            <Notice variant="error" title="Falta correr la migración 018">
              Ejecutá <code>supabase/migrations/018_final_master.sql</code> en el SQL editor de Supabase y recargá.
            </Notice>
          )}
          {readError && (
            <Notice variant="error" title="No se pudieron leer las categorías">
              {readError}
            </Notice>
          )}

          {!missingMigration && !readError && summaries.length === 0 && (
            <EmptyState title="La edición no tiene categorías" icon={Crown} action={<CreateMasterButton kind={kind} year={year} />}>
              Volvé a crearla para generar {categoriesText(year)} (no duplica lo que ya existe).
            </EmptyState>
          )}

          {canCreateNewYear && <CreateMasterBox kind={kind} year={newYear} />}

          {usesRules2027(year) && status !== "finished" && !missingMigration && !readError && summaries.length > 0 && (
            <MissingCategories kind={kind} year={year} slugs={new Set(summaries.map((s) => s.category.slug))} />
          )}

          <Section kind={kind} title="Singles" items={singles} />
          <Section kind={kind} title="Dobles" items={doubles} />
          {summaries.length > 0 && (
            <>
              <DayStorySection edition={edition} load={() => getMasterDayStory(edition)} />
              <VenueCounts tournament="master" categoryIds={summaries.map((s) => s.category.id)} />
            </>
          )}
        </>
      )}
      {children}
    </AdminShell>
  )
}

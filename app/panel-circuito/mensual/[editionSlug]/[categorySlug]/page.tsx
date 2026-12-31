import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { getCircuitoEditionBySlug } from "@/lib/data/circuito/editions"
import { getCircuitoCategoryBySlug } from "@/lib/data/circuito/categories"
import { getCircuitoParticipants, getParticipantShownNames, getPlayersForSelect } from "@/lib/data/circuito/participants"
import { getCircuitoMatches } from "@/lib/data/circuito/matches"
import { getCircuitRanking } from "@/lib/data/circuito/ranking"
import { selectDrawRule } from "@/lib/circuito/generateBracket"
import { HISTORICAL_REPECHAJE_NOTE, OUTDATED_REPECHAJE_NOTE, repechajeSyncState } from "@/lib/circuito/repechajeSync"
import { toBracketSlotMatch } from "@/lib/data/circuito/bracket"
import { CIRCUITO_FORMAT_SPEC } from "@/lib/circuito/formatSpec"
import { toConfirmIds } from "@/lib/circuito/toConfirm"
import { MIGRATION_033_MESSAGE } from "@/lib/circuito/pendingMigrations"
import { categoryZones, zoneScoreProblems, zoneTies } from "@/lib/circuito/zoneTies"
import { scheduleGroups } from "@/lib/circuito/scheduleEditor"
import { buildRaceControl } from "@/lib/circuito/raceExclusions"
import { buildRace, rankingCategorySlug } from "@/lib/circuito/ranking12Months"
import { playersToPromote } from "@/lib/circuito/registration/promotion"
import { usesRules2027 } from "@/lib/circuito/season"
import type { DrawFormatKind } from "@/lib/circuito/types"
import { getDrawSeedingStatus } from "@/lib/data/circuito/drawSeeding"
import { getMonthlyTitles } from "@/lib/data/circuito/monthlyTitles"
import { getRaceExclusions } from "@/lib/data/circuito/raceExclusions"
import { getCategoryTournaments } from "@/lib/data/circuito/ranking12Months"
import type { CircuitoEditionRow } from "@/lib/data/circuito/types"
import { getVenues } from "@/lib/data/circuito/venues"
import { isTieMigrationMissing, mayHaveTies, readCategoryTieChoices } from "@/lib/data/circuito/zoneTies"
import { RaceControl } from "@/components/admin/circuito/RaceControl"
import { ParticipantsPanel } from "@/components/admin/circuito/ParticipantsPanel"
import { MatchesList } from "@/components/admin/circuito/MatchesList"
import { ScheduleSection } from "@/components/admin/circuito/ScheduleSection"
import { ZoneScoreNotices } from "@/components/admin/circuito/ZoneScoreNotices"
import { MonthlyZoneTies } from "@/components/admin/circuito/ZoneTiePicker"
import { AdminShell, AdminPageHeader } from "@/components/admin/admin-shell"
import { Notice } from "@/components/admin/states"

export const metadata: Metadata = { title: "Categoría | Panel Circuito del Parque" }
export const dynamic = "force-dynamic"

// Para qué es cada puesto de la zona.
const ZONE_PRIZES: Partial<Record<DrawFormatKind, [string, string]>> = {
  round_robin_with_final: ["pasa a la final", "pasa a la final"],
  round_robin_pure: ["campeón", "subcampeón"],
  groups_then_knockout: ["pasa a semifinales", "pasa a semifinales"],
}

async function loadSeason(edition: CircuitoEditionRow, categorySlug: string) {
  const raceSlug = rankingCategorySlug(categorySlug, edition.year)
  const [titles, tournaments, excluded] = await Promise.all([
    getMonthlyTitles(edition, [categorySlug]),
    getCategoryTournaments(raceSlug, edition),
    getRaceExclusions(raceSlug, edition.year),
  ])
  return {
    raceSlug,
    promotionIds: playersToPromote(titles, categorySlug, [...(titles.get(categorySlug)?.keys() ?? [])]),
    race: buildRaceControl(buildRace(tournaments, edition.year), excluded),
  }
}

export default async function CircuitoCategoryPage({
  params,
}: {
  params: Promise<{ editionSlug: string; categorySlug: string }>
}) {
  const { editionSlug, categorySlug } = await params
  const edition = await getCircuitoEditionBySlug(editionSlug)
  if (!edition) notFound()

  const category = await getCircuitoCategoryBySlug(edition.id, categorySlug)
  if (!category) notFound()

  const participants = await getCircuitoParticipants(category.id)
  const hasBracket = category.draw_size !== null
  const matches = hasBracket ? await getCircuitoMatches(category.id) : []
  const ranking = hasBracket ? await getCircuitRanking(edition.id, category.id) : []
  const players = await getPlayersForSelect()
  const venues = hasBracket ? await getVenues().catch(() => null) : null

  // Aviso de ascenso y Carrera de la categoría (D46, desde 2027). Si no se pueden
  // leer se avisa, y el resto del panel sigue andando.
  const season = usesRules2027(edition.year) ? await loadSeason(edition, category.slug).catch(() => null) : undefined

  // Preclasificados desde 2027. Si el Ranking no se puede leer, el sorteo mismo lo dice.
  const seeding = usesRules2027(edition.year)
    ? await getDrawSeedingStatus(category, edition, participants).catch(() => ({ canPickSeeds: false, migrationMissing: false }))
    : undefined

  const participantNames = await getParticipantShownNames(participants, category.type)
  const participantSeeds = Object.fromEntries(participants.map((p) => [p.id, p.seed]))
  const pendingIds = toConfirmIds(participants)
  const mainMatches = matches.filter((m) => m.bracket === "main")
  const repechajeMatches = matches.filter((m) => m.bracket === "repechaje")
  const format = category.draw_size ? (selectDrawRule(category.draw_size, CIRCUITO_FORMAT_SPEC)?.format ?? null) : null
  // Empates de zona que define el organizador (S5, desde 2027). Si no se pueden leer se
  // avisa: no se muestra la zona como si no hubiera ninguno.
  const hasTies = mayHaveTies(edition.year, category.draw_size)
  const tieChoices = hasTies
    ? await readCategoryTieChoices("category_id", category.id).catch(() => null)
    : []
  const zoneRules = tieChoices && { year: edition.year, tieChoices }
  const zones = hasTies && zoneRules ? categoryZones(format, matches, zoneRules) : []
  const ties = zoneTies(zones)
  const tieMigrationMissing = ties.some(({ tie }) => !tie.pickedIds) && (await isTieMigrationMissing())

  // Abrir la página no escribe: si el repechaje quedó desactualizado se avisa, y
  // se corrige con los botones del panel.
  const repechajeState = hasBracket
    ? repechajeSyncState(
        format,
        participants.map((p) => ({ id: p.id, seed: p.seed })),
        matches.map(toBracketSlotMatch),
        pendingIds,
        CIRCUITO_FORMAT_SPEC,
      )
    : "up_to_date"
  const repechajeNote =
    repechajeState === "historical_import"
      ? HISTORICAL_REPECHAJE_NOTE
      : repechajeState === "outdated"
        ? OUTDATED_REPECHAJE_NOTE
        : null

  return (
    <AdminShell
      panel="circuito"
      context="Mid Master y torneos mensuales"
      currentSection="mensual"
      publicHref={`/circuito-del-parque/torneos/${editionSlug}/${categorySlug}`}
    >
      <AdminPageHeader
        crumbs={[
          { label: "Circuito mensual", href: "/panel-circuito/mensual" },
          { label: edition.name, href: `/panel-circuito/mensual/${editionSlug}` },
          { label: category.name },
        ]}
        title={category.name}
        lede={`${category.type === "single" ? "Single" : "Dobles"}${hasBracket ? ` · ${category.draw_size} inscriptos` : ""}`}
      />

      <div className="mb-8">
        <ParticipantsPanel
          categoryId={category.id}
          categoryType={category.type}
          editionSlug={editionSlug}
          categorySlug={categorySlug}
          participants={participants}
          players={players}
          hasBracket={hasBracket}
          promotionIds={season?.promotionIds}
          seeding={seeding}
        />
      </div>

      {hasBracket && (
        <>
          {tieChoices === null && (
            <Notice variant="error" title="No se pudieron leer los empates de zona" className="mb-6">
              Actualizá la página antes de cargar un resultado o exportar la imagen.
            </Notice>
          )}
          <ZoneScoreNotices problems={zoneScoreProblems(zones)} names={participantNames} format={format} />
          {ties.length > 0 && (
            <MonthlyZoneTies
              ties={ties}
              names={participantNames}
              prizes={ZONE_PRIZES[format!]!}
              migrationMessage={tieMigrationMissing ? MIGRATION_033_MESSAGE : null}
              categoryId={category.id}
              editionSlug={editionSlug}
              categorySlug={categorySlug}
            />
          )}
          <MatchesList
            categoryId={category.id}
            part="main"
            zoneRules={zoneRules}
            matches={mainMatches}
            participantNames={participantNames}
            participantSeeds={participantSeeds}
            toConfirmIds={[...pendingIds]}
            editionSlug={editionSlug}
            categorySlug={categorySlug}
            exportTitle={edition.name}
            exportSubtitle={category.name}
            format={format}
          />

          <ScheduleSection
            groups={scheduleGroups(matches, format, participantNames)}
            venues={venues}
            editionSlug={editionSlug}
            categorySlug={categorySlug}
          />

          {ranking.length > 0 && (
            <section className="mt-8">
              <h2 className="mb-2 font-heading text-xl font-bold uppercase">
                Puntos de ranking otorgados en esta categoría
              </h2>
              <div className="overflow-hidden rounded-lg border border-border bg-card">
                {ranking.map((r) => (
                  <div key={r.playerId} className="flex items-center justify-between border-b border-border px-3 py-2 text-sm last:border-0">
                    <span className="text-foreground">{r.playerName}</span>
                    <span className="font-mono text-muted-foreground">{r.points} pts</span>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="mt-10">
            <MatchesList
              categoryId={category.id}
              part="repechaje"
              needsRebuild={repechajeState === "needs_rebuild"}
              refreshNote={repechajeNote}
              matches={repechajeMatches}
              participantNames={participantNames}
              participantSeeds={participantSeeds}
            toConfirmIds={[...pendingIds]}
              editionSlug={editionSlug}
              categorySlug={categorySlug}
            exportTitle={edition.name}
            exportSubtitle={category.name}
              format={format}
            />
          </section>
        </>
      )}

      {season && (
        <RaceControl
          race={season.race}
          raceSlug={season.raceSlug}
          year={edition.year}
          editionSlug={editionSlug}
          categorySlug={categorySlug}
        />
      )}
      {season === null && (
        <Notice variant="error" title="No se pudo leer la Carrera ni los avisos de ascenso" className="mt-10">
          Actualizá la página para volver a intentar.
        </Notice>
      )}
    </AdminShell>
  )
}

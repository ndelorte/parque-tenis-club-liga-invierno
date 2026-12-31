import { notFound } from "next/navigation"
import { resolveMasterZoneTieAction } from "@/app/actions/mid-master"
import { AdminShell, AdminPageHeader } from "@/components/admin/admin-shell"
import { VenuesNotice } from "@/components/admin/circuito/VenueCounts"
import { ZoneScoreNotices } from "@/components/admin/circuito/ZoneScoreNotices"
import { ZoneTiePicker } from "@/components/admin/circuito/ZoneTiePicker"
import { KnockoutAdmin } from "@/components/admin/mid-master/KnockoutAdmin"
import { ZoneAdmin } from "@/components/admin/mid-master/ZoneAdmin"
import { Notice } from "@/components/admin/states"
import type { AnnualRankingEntry } from "@/lib/circuito/buildAnnualRanking"
import { MIGRATION_033_MESSAGE } from "@/lib/circuito/pendingMigrations"
import { usesRules2027 } from "@/lib/circuito/season"
import { getPlayersForSelect } from "@/lib/data/circuito/participants"
import { getVenues } from "@/lib/data/circuito/venues"
import { isTieMigrationMissing } from "@/lib/data/circuito/zoneTies"
import { FinalMasterSchemaError, getFinalMasterEntries, getMasterRace } from "@/lib/data/final-master"
import { getMmCategoryAdminData, getMmCategoryBySlug, normalizeGroupName } from "@/lib/data/mid-master"
import { normalizeType, type DbMmEdition } from "@/lib/data/mid-master/types"
import { masterCallUps } from "@/lib/final-master/callUps"
import { isPlayedMatch } from "@/lib/final-master/draw"
import { buildFinalMasterExport } from "@/lib/final-master/exportImage"
import { FINAL_MASTER_FINISHED_LOCK_MESSAGE, finalMasterStatusLabel } from "@/lib/final-master/finish"
import { MASTER_KINDS, type MasterKind } from "@/lib/final-master/kinds"
import { stripPendingSuffix } from "@/lib/final-master/partner"
import { playfair } from "@/lib/fonts/playfair"
import { masterScoreProblems, masterZoneTies } from "@/lib/mid-master/masterZones"
import { EntriesPanel } from "./EntriesPanel"
import { ExportFinalMasterButton } from "./ExportFinalMasterButton"
import { CreateMasterButton, UndoDrawButton } from "./FinalMasterActions"
import { PendingPartnersPanel } from "./PartnerPicker"

/** Una categoría del Final Master o, desde 2027, del Mid Master: inscriptos, cuadros y resultados. */
export async function MasterCategory({ kind, edition, slug }: { kind: MasterKind; edition: DbMmEdition; slug: string }) {
  const { name: tournament, path } = MASTER_KINDS[kind]
  const section = kind === "final" ? "final-master" : "mid-master"
  const draftHref = kind === "final" ? "/circuito-del-parque/final-master" : "/circuito-del-parque"
  const year = edition.year
  const data = await getMmCategoryAdminData(edition, slug)
  if (!data) {
    // La categoría existe pero le faltan las zonas A y B: se completa con el
    // botón de crear (idempotente, solo agrega lo que falta).
    const category = await getMmCategoryBySlug(edition.id, slug)
    if (!category) notFound()
    return (
      <AdminShell
        panel="circuito"
        context={`${tournament} ${year} · ${finalMasterStatusLabel(edition.status)}`}
        currentSection={section}
        publicHref={draftHref}
      >
        <AdminPageHeader
          crumbs={[{ label: tournament, href: path }, { label: category.name }]}
          title={category.name}
        />
        <Notice variant="error" title="La categoría no tiene las zonas A y B">
          Completá el torneo para crear las zonas que faltan (no duplica lo que ya existe).
          <div className="mt-3">
            <CreateMasterButton kind={kind} year={year} />
          </div>
        </Notice>
      </AdminShell>
    )
  }

  const { category, groupA, groupB, zones, knockoutMatches, allParticipants } = data
  const isSingles = normalizeType(category.type) === "singles"
  const allMatches = [...groupA.matches, ...groupB.matches, ...knockoutMatches]
  const drawn = allParticipants.some((p) => p.group_name !== null) || allMatches.length > 0
  const anyPlayed = allMatches.some(isPlayedMatch)
  const published = edition.status !== "upcoming"
  // Finalizado: se siguen corrigiendo resultados y fechas, pero no inscriptos ni cuadros.
  const finished = edition.status === "finished"

  let entries: Awaited<ReturnType<typeof getFinalMasterEntries>> = []
  let missingMigration = false
  // Desde 2027 los inscriptos se ordenan por la Carrera, que también dice a quiénes se
  // convoca (S8, S9). Si no se puede leer, se avisa en vez de mostrarlos sin orden.
  let race: AnnualRankingEntry[] | null = []
  if (!drawn && usesRules2027(year)) race = await getMasterRace(slug, year).catch(() => null)
  if (!drawn && race) {
    try {
      entries = await getFinalMasterEntries(category, year, race)
    } catch (e) {
      if (e instanceof FinalMasterSchemaError) missingMigration = true
      else throw e
    }
  }
  const callUps =
    race && !drawn && usesRules2027(year)
      ? masterCallUps(race, entries.flatMap((e) => (e.playerId ? [[e.playerId, e.player2Id] as const] : [])))
      : null
  const venues = drawn ? await getVenues().catch(() => null) : null
  const ties = zones ? masterZoneTies(zones.A, zones.B) : []
  const tieMigrationMissing = ties.some(({ tie }) => !tie.pickedIds) && (await isTieMigrationMissing())
  // Con cuadros armados solo se necesita la lista para completar parejas pendientes.
  const pendingPairs = drawn && !isSingles && !finished ? allParticipants.filter((p) => !p.player_2_id && !!p.player_id) : []
  const players = (!drawn && !missingMigration) || pendingPairs.length > 0 ? await getPlayersForSelect() : []
  const exportData = drawn && zones
    ? buildFinalMasterExport({
        categoryName: category.name,
        isDoubles: !isSingles,
        zones: [
          { name: normalizeGroupName(groupA.group.name), zone: zones.A, matches: groupA.matches },
          { name: normalizeGroupName(groupB.group.name), zone: zones.B, matches: groupB.matches },
        ],
        knockoutMatches,
        allParticipants,
      })
    : null
  const inscribedIds = allParticipants.flatMap((p) => [p.player_id, p.player_2_id]).filter((id): id is string => !!id)

  return (
    <AdminShell
      panel="circuito"
      context={`${tournament} ${year} · ${finalMasterStatusLabel(edition.status)}`}
      currentSection={section}
      publicHref={
        published
          ? `/circuito-del-parque/especiales/${edition.slug}/categorias/${slug}`
          : draftHref
      }
    >
      <AdminPageHeader
        crumbs={[{ label: tournament, href: path }, { label: category.name }]}
        title={category.name}
        lede={isSingles ? "Singles" : "Dobles"}
      />

      {missingMigration ? (
        <Notice variant="error" title="Falta correr la migración 018">
          Ejecutá <code>supabase/migrations/018_final_master.sql</code> en el SQL editor de Supabase y recargá.
        </Notice>
      ) : !drawn && finished ? (
        <Notice variant="error" title="El torneo está finalizado">
          {FINAL_MASTER_FINISHED_LOCK_MESSAGE}
        </Notice>
      ) : !race ? (
        <Notice variant="error" title="No se pudo leer la Carrera">
          Los inscriptos se ordenan por la Carrera {year}. Actualizá la página para volver a intentar.
        </Notice>
      ) : !drawn ? (
        <EntriesPanel
          categoryId={category.id}
          isDouble={!isSingles}
          year={year}
          entries={entries.map((e) => ({
            id: e.id,
            name: e.name,
            playerId: e.playerId,
            player2Id: e.player2Id,
            rankingPoints: e.rankingPoints,
          }))}
          players={players}
          callUps={callUps}
        />
      ) : (
        <>
          <PendingPartnersPanel
            pending={pendingPairs.map((p) => ({
              id: p.id,
              playerId: p.player_id ?? null,
              name1: stripPendingSuffix(p.name),
            }))}
            players={players}
            inscribedIds={inscribedIds}
          />
          {exportData && (
            <ExportFinalMasterButton
              data={exportData}
              year={year}
              categoryName={category.name}
              tournament={tournament}
              fileName={`${MASTER_KINDS[kind].slugPrefix}${year}-${slug}`}
              displayFont={playfair.style.fontFamily}
            />
          )}
          {!zones && (
            <Notice variant="error" title="No se pudieron leer los empates de zona" className="mb-6">
              Actualizá la página antes de cargar un resultado o exportar la imagen.
            </Notice>
          )}
          {zones && (
            <ZoneScoreNotices
              problems={masterScoreProblems(zones.A, zones.B)}
              names={Object.fromEntries(allParticipants.map((p) => [p.id, p.name]))}
              format="groups_then_knockout"
            />
          )}
          {ties.length > 0 && (
            <ZoneTiePicker
              ties={ties}
              names={Object.fromEntries(allParticipants.map((p) => [p.id, p.name]))}
              prizes={["pasa a semifinales", "pasa a semifinales"]}
              migrationMessage={tieMigrationMissing ? MIGRATION_033_MESSAGE : null}
              save={resolveMasterZoneTieAction.bind(null, category.id)}
            />
          )}
          <VenuesNotice venues={venues} className="mb-6" />
          <section className="mb-8">
            <h2 className="mb-3 font-heading text-xl font-bold uppercase">Fase de zonas</h2>
            <div className="grid gap-6 lg:grid-cols-2">
              <div data-testid="zone-A" className="min-w-0">
                <p className="mb-2 text-sm font-semibold text-muted-foreground">{groupA.group.name}</p>
                <ZoneAdmin data={groupA} zone={zones?.A ?? null} allowAddParticipant={false} venues={venues} />
              </div>
              <div data-testid="zone-B" className="min-w-0">
                <p className="mb-2 text-sm font-semibold text-muted-foreground">{groupB.group.name}</p>
                <ZoneAdmin data={groupB} zone={zones?.B ?? null} allowAddParticipant={false} venues={venues} />
              </div>
            </div>
          </section>

          <section className="mb-8">
            <h2 className="mb-3 font-heading text-xl font-bold uppercase">Cuadro final</h2>
            <KnockoutAdmin
              knockoutMatches={knockoutMatches}
              participants={allParticipants}
              categoryId={category.id}
              fillsEmptySlots={usesRules2027(year)}
              venues={venues}
            />
          </section>

          <section className="max-w-md">
            <UndoDrawButton categoryId={category.id} disabled={anyPlayed || finished} />
            <p className="mt-1.5 text-xs text-muted-foreground">
              {finished
                ? "El torneo está finalizado: reabrilo para deshacer los cuadros."
                : anyPlayed
                ? "Ya hay partidos jugados: no se pueden deshacer los cuadros."
                : "Borra zonas, fixture y semifinales; los inscriptos quedan para volver a armar."}
            </p>
          </section>
        </>
      )}
    </AdminShell>
  )
}

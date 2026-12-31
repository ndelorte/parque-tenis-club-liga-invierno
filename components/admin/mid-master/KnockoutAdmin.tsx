import type { DbMmMatch, DbMmParticipant } from "@/lib/data/mid-master/types"
import type { VenuesRead } from "@/lib/data/circuito/venues"
import { MatchForm } from "./MatchForm"
import { ResolveKnockoutButton } from "./ResolveKnockoutButton"

interface Props {
  knockoutMatches: DbMmMatch[]
  participants: DbMmParticipant[]
  categoryId: string
  // Desde 2027 "Asignar semifinalistas" ocupa los lugares que estén vacíos.
  fillsEmptySlots?: boolean
  venues: VenuesRead | null // null: no se pudieron leer
}

export function KnockoutAdmin({ knockoutMatches, participants, categoryId, fillsEmptySlots = false, venues }: Props) {
  const sfMatches = knockoutMatches.filter((m) => m.phase === "semifinal")
  const finalMatches = knockoutMatches.filter((m) => m.phase === "final")
  const championMatch = finalMatches.find((m) => m.status === "played" && m.winner_participant_id)

  const hasBoth = (m: DbMmMatch) => !!m.participant_1_id && !!m.participant_2_id
  const hasSfParticipants = fillsEmptySlots ? sfMatches.every(hasBoth) : sfMatches.some(hasBoth)

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-card">
      <div className="border-b border-border bg-surface px-4 py-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-semibold text-foreground">Cuadro final</h3>
            <p className="text-xs text-muted-foreground">Semifinales y final</p>
          </div>
          {!hasSfParticipants && (
            <ResolveKnockoutButton categoryId={categoryId} />
          )}
        </div>
      </div>

      {/* Semifinals */}
      {sfMatches.length > 0 && (
        <div className="border-b border-border">
          <div className="border-b border-border/50 px-4 py-2.5">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Semifinales
            </p>
          </div>
          {sfMatches.map((match) => (
            <MatchForm
              key={match.id}
              match={match}
              participants={participants}
              isFinal={false}
              venues={venues}
            />
          ))}
        </div>
      )}

      {/* Final */}
      {finalMatches.length > 0 && (
        <div>
          <div className="border-b border-border/50 px-4 py-2.5">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Final
            </p>
          </div>
          {finalMatches.map((match) => (
            <MatchForm
              key={match.id}
              match={match}
              participants={participants}
              isFinal={true}
              venues={venues}
            />
          ))}
        </div>
      )}

      {/* Champion */}
      {championMatch?.winner_participant_id && (
        <div className="border-t border-clay/40 bg-board px-4 py-4 text-center">
          <p className="text-[10px] font-medium uppercase tracking-widest text-clay-light">
            Campeón
          </p>
          <p className="mt-1 font-heading text-lg font-bold text-board-foreground">
            {participants.find((p) => p.id === championMatch.winner_participant_id)?.name ?? "Campeón"}
          </p>
        </div>
      )}
    </div>
  )
}

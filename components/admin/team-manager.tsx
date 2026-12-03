"use client"

import { useState, useTransition, useEffect } from "react"
import Link from "next/link"
import {
  Users,
  UserPlus,
  Trash2,
  Plus,
  Save,
  Check,
  X,
  Pencil,
  Loader2,
  Crown,
} from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  type CategoryForAdmin,
  type TeamInput,
  getTeamsForAdmin,
  saveTeamPlayers,
} from "@/app/actions/admin"

type PlayerDraft = {
  teamPlayerId: string | null
  playerId: string | null
  displayName: string
  isCaptain: boolean
  // Nombre guardado, para poder volver atrás si el cambio resultó ser un error.
  originalName?: string
  // Confirmado por el organizador: es otra persona, aunque el nombre se parezca.
  confirmedDistinct?: boolean
}

// Aviso "este nombre se parece a uno ya cargado" (ver lib/players/ligaNameConflicts.ts).
type NameConflict = {
  teamLocalId: string
  playerIndex: number
  typedName: string
  isNew: boolean
  candidates: Array<{ id: string; displayName: string; match: "same" | "similar" }>
}

type TeamDraft = {
  dbId: string | null
  localId: string
  name: string
  players: PlayerDraft[]
}

let seq = 0
function uid() {
  return `local-${++seq}`
}

export function TeamManager({ categories, onlineRegistration = false }: { categories: CategoryForAdmin[]; onlineRegistration?: boolean }) {
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "")
  const [drafts, setDrafts] = useState<TeamDraft[]>([])
  const [isPending, startTransition] = useTransition()
  const [savedAt, setSavedAt] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [conflicts, setConflicts] = useState<NameConflict[]>([])

  function loadCategory(catId: string) {
    setSavedAt(null)
    setError(null)
    setConflicts([])
    startTransition(async () => {
      const teams = await getTeamsForAdmin(catId)
      setDrafts(
        teams.map((t) => ({
          dbId: t.id,
          localId: uid(),
          name: t.name,
          players: t.players.map((p) => ({
            teamPlayerId: p.teamPlayerId,
            playerId: p.playerId,
            displayName: p.displayName,
            isCaptain: p.isCaptain,
            originalName: p.displayName,
          })),
        })),
      )
    })
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (categoryId) loadCategory(categoryId)
  }, [categoryId])

  function update(fn: (prev: TeamDraft[]) => TeamDraft[]) {
    setDrafts(fn)
    setSavedAt(null)
  }

  function setTeamName(localId: string, name: string) {
    update((ts) => ts.map((t) => (t.localId === localId ? { ...t, name } : t)))
  }

  function setPlayer(localId: string, idx: number, val: string) {
    update((ts) =>
      ts.map((t) =>
        t.localId === localId
          ? {
              ...t,
              players: t.players.map((p, i) =>
                i === idx ? { ...p, displayName: val, confirmedDistinct: false } : p,
              ),
            }
          : t,
      ),
    )
  }

  function addPlayer(localId: string) {
    update((ts) =>
      ts.map((t) =>
        t.localId === localId
          ? {
              ...t,
              players: [
                ...t.players,
                { teamPlayerId: null, playerId: null, displayName: "", isCaptain: false },
              ],
            }
          : t,
      ),
    )
  }

  function setCaptain(localId: string, idx: number) {
    update((ts) =>
      ts.map((t) =>
        t.localId === localId
          ? { ...t, players: t.players.map((p, i) => ({ ...p, isCaptain: i === idx })) }
          : t,
      ),
    )
  }

  function removePlayer(localId: string, idx: number) {
    update((ts) =>
      ts.map((t) =>
        t.localId === localId
          ? { ...t, players: t.players.filter((_, i) => i !== idx) }
          : t,
      ),
    )
  }

  function addTeam() {
    update((ts) => [
      ...ts,
      {
        dbId: null,
        localId: uid(),
        name: "Nuevo equipo",
        players: [
          { teamPlayerId: null, playerId: null, displayName: "", isCaptain: false },
          { teamPlayerId: null, playerId: null, displayName: "", isCaptain: false },
        ],
      },
    ])
  }

  function removeTeam(localId: string) {
    update((ts) => ts.filter((t) => t.localId !== localId))
  }

  function save() {
    setError(null)
    startTransition(async () => {
      const input: TeamInput[] = drafts.map((t) => ({
        id: t.dbId,
        name: t.name,
        players: t.players.map((p) => ({
          teamPlayerId: p.teamPlayerId,
          playerId: p.playerId,
          displayName: p.displayName,
          isCaptain: p.isCaptain,
          confirmedDistinct: p.confirmedDistinct,
        })),
      }))
      const result = await saveTeamPlayers(categoryId, input)
      if (result.success) {
        setSavedAt(
          new Date().toLocaleTimeString("es-AR", {
            hour: "2-digit",
            minute: "2-digit",
          }),
        )
        loadCategory(categoryId)
      } else if (result.conflicts && result.conflicts.length > 0) {
        setConflicts(
          result.conflicts.map((c) => ({
            teamLocalId: drafts[c.teamIndex].localId,
            playerIndex: c.playerIndex,
            typedName: c.typedName,
            isNew: c.isNew,
            candidates: c.candidates,
          })),
        )
        setError("Revisá los nombres marcados abajo antes de guardar.")
      } else {
        setError(result.error ?? "Error al guardar")
      }
    })
  }

  function dropConflict(c: NameConflict) {
    setConflicts((all) => all.filter((x) => !(x.teamLocalId === c.teamLocalId && x.playerIndex === c.playerIndex)))
  }

  function patchPlayer(c: NameConflict, patch: Partial<PlayerDraft>) {
    update((ts) =>
      ts.map((t) =>
        t.localId === c.teamLocalId
          ? { ...t, players: t.players.map((p, i) => (i === c.playerIndex ? { ...p, ...patch } : p)) }
          : t,
      ),
    )
    dropConflict(c)
  }

  // Es el mismo jugador que ya estaba cargado: se usa esa ficha en vez de crear otra.
  function linkToExisting(c: NameConflict, candidate: { id: string; displayName: string }) {
    patchPlayer(c, { playerId: candidate.id, displayName: candidate.displayName, confirmedDistinct: false })
  }

  // Es otra persona: se guarda con ese nombre igual.
  function keepAsDistinct(c: NameConflict) {
    patchPlayer(c, { confirmedDistinct: true })
  }

  // Era un cambio por error: vuelve al nombre guardado.
  function revertName(c: NameConflict) {
    const team = drafts.find((t) => t.localId === c.teamLocalId)
    const original = team?.players[c.playerIndex]?.originalName ?? ""
    patchPlayer(c, { displayName: original })
  }

  return (
    <div className="space-y-5">
      {onlineRegistration && (
        <div role="note" className="rounded-lg border-l-4 border-brand bg-brand-light px-4 py-3.5 text-foreground">
          <p className="font-bold">Esta edición tiene inscripción online</p>
          <p className="text-sm">
            Los planteles, los capitanes y los DNI de los equipos inscriptos se editan desde la ficha de cada equipo en{" "}
            <Link href="/panel-liga?seccion=inscripciones" className="font-bold underline underline-offset-2">
              Inscripciones
            </Link>
            . Esta pantalla no maneja capitán ni DNI y no da de baja equipos aprobados.
          </p>
        </div>
      )}
      <Card className="border-t-4 border-t-winter">
        <CardContent className="flex flex-col gap-4 py-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="w-full sm:max-w-xs">
            <Label htmlFor="team-category" className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Categoría
            </Label>
            <Select
              value={categoryId}
              onValueChange={(v) => {
                if (v) setCategoryId(v)
                setSavedAt(null)
              }}
            >
              <SelectTrigger id="team-category" className="h-11 w-full border-border-strong">
                <SelectValue placeholder="Seleccioná una categoría">
                  {categories.find((c) => c.id === categoryId)?.name}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {categories.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button
            onClick={addTeam}
            disabled={isPending}
            className="h-11 bg-primary text-primary-foreground hover:bg-primary/90"
          >
            <Plus className="size-4" />
            Agregar equipo
          </Button>
        </CardContent>
      </Card>

      {isPending ? (
        <div className="flex items-center justify-center py-8">
          <Loader2 className="size-6 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {drafts.map((team) => (
            <Card key={team.localId} className="overflow-hidden border-t-4 border-t-primary">
              <CardHeader className="gap-3">
                <div className="flex items-center gap-2">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/15 font-heading text-sm font-bold text-primary">
                    {team.name.charAt(0) || "?"}
                  </span>
                  <Input
                    value={team.name}
                    onChange={(e) => setTeamName(team.localId, e.target.value)}
                    aria-label="Nombre del equipo"
                    className="h-10 font-heading text-base font-bold"
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => removeTeam(team.localId)}
                    aria-label={`Eliminar ${team.name}`}
                    className="shrink-0 text-destructive hover:bg-destructive/10 hover:text-destructive"
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-2">
                <CardTitle className="flex items-center gap-1.5 text-sm font-semibold text-muted-foreground">
                  <Users className="size-4" />
                  Jugadores ({team.players.length})
                </CardTitle>
                {team.players.map((p, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setCaptain(team.localId, i)}
                      aria-label={p.isCaptain ? "Capitán" : "Hacer capitán"}
                      title={p.isCaptain ? "Capitán" : "Hacer capitán"}
                      className={cn(
                        "shrink-0",
                        p.isCaptain
                          ? "text-accent hover:text-accent"
                          : "text-muted-foreground/30 hover:text-accent/60",
                      )}
                    >
                      <Crown className="size-4" />
                    </Button>
                    <Input
                      value={p.displayName}
                      onChange={(e) => setPlayer(team.localId, i, e.target.value)}
                      placeholder={`Jugador ${i + 1}`}
                      aria-label={`Jugador ${i + 1} de ${team.name}`}
                      className="h-10"
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => removePlayer(team.localId, i)}
                      disabled={team.players.length <= 1}
                      aria-label={`Quitar jugador ${i + 1}`}
                      className="shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-40"
                    >
                      <X className="size-4" />
                    </Button>
                  </div>
                ))}
                <Button
                  variant="outline"
                  onClick={() => addPlayer(team.localId)}
                  className="mt-1 h-10 w-full border-dashed"
                >
                  <UserPlus className="size-4" />
                  Agregar jugador
                </Button>
              </CardContent>
            </Card>
          ))}
          {drafts.length === 0 && (
            <p className="col-span-2 text-sm text-muted-foreground">
              No hay equipos en esta categoría.
            </p>
          )}
        </div>
      )}

      {conflicts.length > 0 && (
        <div role="alert" className="space-y-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <p className="font-medium">
            Estos nombres se parecen a jugadores que ya están cargados. Si es la misma persona, usá la ficha
            existente: así se suman sus puntos del ranking y no queda repetida.
          </p>
          {conflicts.map((c) => {
            const team = drafts.find((t) => t.localId === c.teamLocalId)
            return (
              <div key={`${c.teamLocalId}-${c.playerIndex}`} className="rounded-md border border-amber-300 bg-white p-2.5">
                <p className="mb-2">
                  <strong>«{c.typedName}»</strong>
                  {team ? ` (${team.name})` : ""} se parece a:
                </p>
                <div className="flex flex-wrap gap-2">
                  {c.isNew &&
                    c.candidates.map((cand) => (
                      <Button key={cand.id} size="sm" variant="outline" onClick={() => linkToExisting(c, cand)}>
                        Es el mismo: usar «{cand.displayName}»
                      </Button>
                    ))}
                  {!c.isNew && (
                    <>
                      <span className="w-full text-xs">
                        {c.candidates.map((cand) => `«${cand.displayName}»`).join(", ")}
                      </span>
                      <Button size="sm" variant="outline" onClick={() => revertName(c)}>
                        Cancelar el cambio de nombre
                      </Button>
                    </>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => keepAsDistinct(c)}>
                    Es otra persona: guardar igual
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {error && <p className="text-sm text-destructive">{error}</p>}

      <div className="sticky bottom-4 z-10 flex items-center justify-between gap-3 rounded-2xl border border-border bg-card/95 p-3 shadow-lg backdrop-blur">
        <div className="flex items-center gap-2 text-sm">
          {savedAt ? (
            <Badge className="gap-1 bg-primary text-primary-foreground hover:bg-primary">
              <Check className="size-3.5" />
              Guardado {savedAt}
            </Badge>
          ) : (
            <Badge className="gap-1 bg-accent text-accent-foreground hover:bg-accent">
              <Pencil className="size-3.5" />
              Cambios sin guardar
            </Badge>
          )}
          <span className="hidden text-muted-foreground sm:inline">
            {drafts.length} equipo{drafts.length !== 1 ? "s" : ""}
          </span>
        </div>
        <Button
          onClick={save}
          disabled={isPending}
          className="h-11 bg-primary text-primary-foreground hover:bg-primary/90"
        >
          {isPending ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Save className="size-4" />
          )}
          Guardar cambios
        </Button>
      </div>
    </div>
  )
}

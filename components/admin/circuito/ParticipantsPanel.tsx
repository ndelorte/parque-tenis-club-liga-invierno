"use client"

import { useState } from "react"
import { Pencil, Trash2, UserCheck } from "lucide-react"
import {
  addCircuitoParticipantAction,
  addCircuitoToConfirmAction,
  confirmCircuitoParticipantAction,
  removeCircuitoParticipantAction,
  mergeParticipantPlayerAction,
  generateCircuitoBracketAction,
  createCircuitoPlayerAction,
  renameCircuitoParticipantAction,
} from "@/app/actions/circuito"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PlayerCombobox } from "@/components/admin/PlayerCombobox"
import { PromotionNotice } from "@/components/admin/circuito/registrations/PromotionNotice"
import { isToConfirmParticipant } from "@/lib/circuito/toConfirm"

interface Participant {
  id: string
  display_name: string
  player_id: string | null
  player_2_id: string | null
  seed: number | null
}

interface Player {
  id: string
  displayName: string
}

interface Props {
  categoryId: string
  categoryType: "single" | "dobles"
  editionSlug: string
  categorySlug: string
  participants: Participant[]
  players: Player[]
  hasBracket: boolean
  // Fichas con 2 títulos o más del año en la categoría (aviso de ascenso, I11).
  promotionIds?: string[]
}

export const REDRAW_WARNING =
  "El cuadro ya está generado: se vuelve a sortear (se pierden los cambios de lugar manuales). Solo es posible si no hay resultados cargados."

export function ParticipantsPanel({
  categoryId,
  categoryType,
  editionSlug,
  categorySlug,
  participants,
  players: initialPlayers,
  hasBracket,
  promotionIds = [],
}: Props) {
  // Los jugadores creados desde acá se suman a la lista sin recargar.
  const [createdPlayers, setCreatedPlayers] = useState<Player[]>([])
  const players = [...initialPlayers, ...createdPlayers]
  const [playerId, setPlayerId] = useState("")
  const [player2Id, setPlayer2Id] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  // Se incrementa para vaciar los autocompletar después de agregar.
  const [resetKey, setResetKey] = useState(0)

  // Quien ya está inscripto en la categoría no se sugiere de nuevo.
  const inscribedIds = participants.flatMap((p) => [p.player_id, p.player_2_id]).filter((id): id is string => !!id)

  const isDobles = categoryType === "dobles"
  const canAdd = playerId && (!isDobles || (player2Id && player2Id !== playerId))

  async function handleAdd() {
    if (hasBracket && !confirm(`${REDRAW_WARNING}\n\n¿Agregar y rehacer el cuadro?`)) return
    setLoading(true)
    setError("")
    const result = await addCircuitoParticipantAction(
      categoryId,
      playerId,
      isDobles ? player2Id : null,
      editionSlug,
      categorySlug,
    )
    setLoading(false)
    if (result.ok) {
      setPlayerId("")
      setPlayer2Id("")
      setResetKey((k) => k + 1)
    } else {
      setError(result.error)
    }
  }

  async function handleAddToConfirm() {
    if (hasBracket && !confirm(`${REDRAW_WARNING}\n\n¿Agregar un lugar «A confirmar» y rehacer el cuadro?`)) return
    setLoading(true)
    setError("")
    const result = await addCircuitoToConfirmAction(categoryId, editionSlug, categorySlug)
    setLoading(false)
    if (!result.ok) setError(result.error)
  }

  // Confirmar quién ocupa un lugar "A confirmar" (también con el cuadro armado).
  const [confirmingId, setConfirmingId] = useState<string | null>(null)
  const [confirmPlayerId, setConfirmPlayerId] = useState("")
  const [confirmPlayer2Id, setConfirmPlayer2Id] = useState("")
  const canConfirm = confirmPlayerId && (!isDobles || (confirmPlayer2Id && confirmPlayer2Id !== confirmPlayerId))

  function startConfirm(participantId: string) {
    setConfirmingId(participantId)
    setConfirmPlayerId("")
    setConfirmPlayer2Id("")
    setEditingId(null)
    setError("")
  }

  async function handleConfirm() {
    if (!confirmingId) return
    setLoading(true)
    setError("")
    const result = await confirmCircuitoParticipantAction(
      confirmingId,
      confirmPlayerId,
      isDobles ? confirmPlayer2Id : null,
      editionSlug,
      categorySlug,
    )
    setLoading(false)
    if (result.ok) setConfirmingId(null)
    else setError(result.error)
  }

  async function handleCreatePlayer(name: string, force = false) {
    const result = await createCircuitoPlayerAction(name, force)
    if (result.ok) setCreatedPlayers((prev) => [...prev, result.player])
    return result
  }

  // Edición de nombres (error de tipeo), también con el cuadro ya armado.
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editNames, setEditNames] = useState<string[]>([])

  function startEdit(p: Participant) {
    const nameOf = (id: string | null) => players.find((pl) => pl.id === id)?.displayName ?? ""
    const names = p.player_id ? [nameOf(p.player_id), ...(p.player_2_id ? [nameOf(p.player_2_id)] : [])] : [p.display_name]
    setEditNames(names.map((n, i) => n || (i === 0 && !p.player_id ? p.display_name : "")))
    setEditingId(p.id)
    setEditSimilar([])
    setError("")
  }

  // Nombres parecidos a los de otro jugador: se pregunta antes de guardar.
  const [editSimilar, setEditSimilar] = useState<
    Array<{ id: string; displayName: string; match: "same" | "similar"; slot?: number }>
  >([])

  async function handleSaveEdit(force = false) {
    if (!editingId) return
    setLoading(true)
    setError("")
    setEditSimilar([])
    const result = await renameCircuitoParticipantAction(editingId, editNames, editionSlug, categorySlug, force)
    setLoading(false)
    if (result.ok) setEditingId(null)
    else if ("similar" in result && result.similar.length > 0) setEditSimilar(result.similar)
    else setError(result.error)
  }

  async function handleUseExisting(keepPlayerId: string, slot: number) {
    if (!editingId) return
    setLoading(true)
    setError("")
    const result = await mergeParticipantPlayerAction(editingId, slot, keepPlayerId, editionSlug, categorySlug)
    setLoading(false)
    if (result.ok) {
      setEditingId(null)
      setEditSimilar([])
    } else {
      setError(result.error)
    }
  }

  async function handleRemove(participantId: string) {
    if (hasBracket && !confirm(`${REDRAW_WARNING}\n\n¿Quitar y rehacer el cuadro?`)) return
    setLoading(true)
    setError("")
    const result = await removeCircuitoParticipantAction(participantId, editionSlug, categorySlug)
    setLoading(false)
    if (!result.ok) setError(result.error)
  }

  async function handleGenerate() {
    if (!confirm(`¿Generar el cuadro con ${participants.length} inscriptos? No se puede deshacer.`)) return
    setLoading(true)
    setError("")
    const result = await generateCircuitoBracketAction(categoryId, editionSlug, categorySlug)
    setLoading(false)
    if (!result.ok) setError(result.error)
  }

  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <p className="mb-3 text-sm font-semibold text-foreground">
        Participantes ({participants.length})
      </p>

      {participants.length > 0 && (
        <ul className="mb-3 divide-y divide-border">
          {participants.map((p) => (
            <li key={p.id} className="py-2">
              {confirmingId === p.id ? (
                <div className="space-y-2">
                  <p className="text-xs text-muted-foreground">
                    ¿Quién ocupa este lugar? El cuadro no se vuelve a sortear: queda donde está.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <PlayerCombobox
                      players={players}
                      onCreate={handleCreatePlayer}
                      onChange={setConfirmPlayerId}
                      placeholder={isDobles ? "Jugador/a 1 — escribí nombre o apellido" : "Escribí nombre o apellido"}
                      excludeIds={[...inscribedIds, confirmPlayer2Id].filter(Boolean)}
                    />
                    {isDobles && (
                      <PlayerCombobox
                        players={players}
                        onCreate={handleCreatePlayer}
                        onChange={setConfirmPlayer2Id}
                        placeholder="Jugador/a 2 — escribí nombre o apellido"
                        excludeIds={[...inscribedIds, confirmPlayerId].filter(Boolean)}
                      />
                    )}
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => void handleConfirm()} disabled={loading || !canConfirm}>
                      Confirmar
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setConfirmingId(null)} disabled={loading}>
                      Cancelar
                    </Button>
                  </div>
                </div>
              ) : editingId === p.id ? (
                <div className="space-y-2">
                  {editNames.map((n, i) => (
                    <Input
                      key={i}
                      value={n}
                      onChange={(e) => setEditNames((prev) => prev.map((x, j) => (j === i ? e.target.value : x)))}
                      placeholder={editNames.length > 1 ? `Jugador/a ${i + 1}` : "Nombre"}
                      aria-label={editNames.length > 1 ? `Nombre del jugador/a ${i + 1}` : "Nombre"}
                    />
                  ))}
                  {editSimilar.length > 0 && (
                    <div role="alert" className="rounded-md border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900">
                      <p className="mb-1 font-medium">
                        Ya hay un jugador con un nombre {editSimilar.some((s) => s.match === "same") ? "igual (o al revés)" : "parecido"}:{" "}
                        {editSimilar.map((s) => `«${s.displayName}»`).join(", ")}.
                      </p>
                      <p className="mb-1.5">
                        Si es la misma persona, usá la que ya existe: se unifican las dos fichas y se suman sus puntos del
                        ranking. Si es otra persona, guardala igual.
                      </p>
                      <div className="mb-1.5 flex flex-wrap gap-2">
                        {editSimilar.map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => void handleUseExisting(s.id, s.slot ?? 0)}
                            disabled={loading}
                            className="rounded border border-amber-400 bg-white px-2 py-1 font-medium hover:bg-amber-100"
                          >
                            Es la misma: usar «{s.displayName}»
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleSaveEdit(true)}
                        disabled={loading}
                        className="underline hover:no-underline"
                      >
                        Es otra persona: guardar igual
                      </button>
                    </div>
                  )}
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => void handleSaveEdit()} disabled={loading || editNames.some((n) => !n.trim())}>
                      Guardar
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setEditingId(null)} disabled={loading}>
                      Cancelar
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between">
                  <span className="text-sm text-foreground">
                    {p.seed !== null && (
                      <span className="mr-2 font-mono text-xs text-muted-foreground" title="Cabeza de serie">
                        [{p.seed}]
                      </span>
                    )}
                    {isToConfirmParticipant(p) ? (
                      <span className="rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-xs font-medium text-amber-900">
                        A confirmar
                      </span>
                    ) : (
                      p.display_name
                    )}
                    {[p.player_id, p.player_2_id].some((id) => id && promotionIds.includes(id)) && (
                      <PromotionNotice
                        names={[p.player_id, p.player_2_id]
                          .filter((id) => id && promotionIds.includes(id))
                          .map((id) => players.find((pl) => pl.id === id)?.displayName ?? p.display_name)}
                      />
                    )}
                  </span>
                  <span className="flex items-center gap-1">
                    {isToConfirmParticipant(p) ? (
                      <button
                        onClick={() => startConfirm(p.id)}
                        disabled={loading}
                        className="flex items-center gap-1 rounded px-1.5 py-1 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                        title="Elegir quién ocupa este lugar"
                      >
                        <UserCheck className="size-3.5" />
                        Confirmar jugador
                      </button>
                    ) : (
                      <button
                        onClick={() => startEdit(p)}
                        disabled={loading}
                        className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                        title="Corregir nombre"
                        aria-label="Corregir nombre"
                      >
                        <Pencil className="size-3.5" />
                      </button>
                    )}
                    <button
                      onClick={() => handleRemove(p.id)}
                      disabled={loading}
                      className="rounded p-1 text-muted-foreground hover:bg-red-50 hover:text-red-500"
                      title="Quitar"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </span>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <>
          <div className="flex flex-wrap gap-2">
            <PlayerCombobox
              key={`p1-${resetKey}`}
              players={players}
              onCreate={handleCreatePlayer}
              onChange={setPlayerId}
              placeholder={isDobles ? "Jugador/a 1 — escribí nombre o apellido" : "Escribí nombre o apellido"}
              excludeIds={[...inscribedIds, player2Id].filter(Boolean)}
            />
            {isDobles && (
              <PlayerCombobox
                key={`p2-${resetKey}`}
                players={players}
                onCreate={handleCreatePlayer}
                onChange={setPlayer2Id}
                placeholder="Jugador/a 2 — escribí nombre o apellido"
                excludeIds={[...inscribedIds, playerId].filter(Boolean)}
              />
            )}
            <Button onClick={handleAdd} disabled={loading || !canAdd} size="sm">
              Agregar
            </Button>
            <Button onClick={handleAddToConfirm} disabled={loading} size="sm" variant="outline">
              + A confirmar
            </Button>
          </div>
          <p className="mt-1.5 text-xs text-muted-foreground">
            «A confirmar» reserva un lugar en el cuadro para alguien que todavía no se sabe quién es. No suma puntos de
            ranking. Después lo confirmás acá o, si no aparece, le das el partido por ganado al rival desde el cuadro.
          </p>

          {!hasBracket && (
          <div className="mt-4 border-t border-border pt-4">
            <Button onClick={handleGenerate} disabled={loading || participants.length < 4} className="w-full">
              {loading ? "Generando..." : "Generar cuadro"}
            </Button>
            <p className="mt-1.5 text-xs text-muted-foreground">
              Los cabezas de serie se asignan solos desde el ranking de la categoría al generar el cuadro.
            </p>
            {participants.length < 4 && (
              <p className="mt-1.5 text-xs text-muted-foreground">
                Mínimo 4 inscriptos para que la categoría se juegue este mes.
              </p>
            )}
          </div>
          )}
      </>

      {error && <p className="mt-3 text-sm text-loss">{error}</p>}
    </div>
  )
}

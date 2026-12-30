"use client"

import { useId, useMemo, useState } from "react"
import { X } from "lucide-react"
import { searchPlayers } from "@/lib/players/searchPlayers"
import { cn } from "@/lib/utils"

export interface ComboboxPlayer {
  id: string
  displayName: string
}

interface Props {
  players: ComboboxPlayer[]
  // "" = sin selección. La ficha va aparte porque una recién creada todavía no
  // está en `players`.
  onChange: (playerId: string, player?: ComboboxPlayer) => void
  placeholder: string
  excludeIds?: string[] // ya inscriptos o elegidos en el otro campo
  // Si se pasa, ofrece "Crear «texto»" cuando el jugador no existe. Debe
  // devolver el jugador creado (o un error); el combobox lo deja elegido.
  // Si ya hay jugadores con un nombre igual o parecido (otro orden, un error
  // de tipeo), devuelve `similar` y el combobox pregunta si es el mismo;
  // con `force` se crea igual.
  onCreate?: (
    name: string,
    force?: boolean,
  ) => Promise<
    | { ok: true; player: ComboboxPlayer }
    | { ok: false; error: string; similar?: Array<ComboboxPlayer & { match: "same" | "similar" }> }
  >
  initialQuery?: string // texto con el que arranca, sin elegir a nadie
  label?: string // nombre accesible; sin él queda el placeholder
  inputClassName?: string
  clearClassName?: string // el botón de borrar
}

// Autocompletar de jugadores: se escribe parte del nombre o apellido y
// sugiere los que coinciden (lib/players/searchPlayers.ts). Para vaciarlo
// desde afuera (ej. después de agregar), el padre le cambia la `key`.
export function PlayerCombobox({
  players,
  onChange,
  placeholder,
  excludeIds = [],
  onCreate,
  initialQuery = "",
  label,
  inputClassName,
  clearClassName,
}: Props) {
  const listId = useId()
  const [query, setQuery] = useState(initialQuery)
  const [selected, setSelected] = useState<ComboboxPlayer | null>(null)
  const [open, setOpen] = useState(false)
  const [highlighted, setHighlighted] = useState(0)
  // «Crear jugador nuevo» se marca solo bajando con la flecha: con Enter apenas se
  // escribe no se crea a nadie.
  const [createHighlighted, setCreateHighlighted] = useState(false)
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState("")
  const [similar, setSimilar] = useState<Array<ComboboxPlayer & { match: "same" | "similar" }>>([])

  const suggestions = useMemo(() => {
    const excluded = new Set(excludeIds)
    return searchPlayers(
      players.filter((p) => !excluded.has(p.id)),
      query,
    )
  }, [players, excludeIds, query])

  function choose(player: ComboboxPlayer) {
    setSelected(player)
    setQuery(player.displayName)
    setOpen(false)
    onChange(player.id, player)
  }

  async function create(force = false) {
    if (!onCreate || creating) return
    setCreating(true)
    setCreateError("")
    setSimilar([])
    const result = await onCreate(query, force)
    setCreating(false)
    if (result.ok) choose(result.player)
    else if (result.similar && result.similar.length > 0) {
      setSimilar(result.similar)
      setOpen(false)
    } else setCreateError(result.error)
  }

  function clear() {
    setCreateError("")
    setSimilar([])
    setSelected(null)
    setQuery("")
    onChange("")
  }

  const showList = open && !selected && query.trim() !== ""

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault()
      setOpen(true)
      if (showList && onCreate && highlighted >= suggestions.length - 1) setCreateHighlighted(true)
      setHighlighted((i) => Math.max(0, Math.min(i + 1, suggestions.length - 1)))
    } else if (e.key === "ArrowUp") {
      e.preventDefault()
      if (createHighlighted) setCreateHighlighted(false)
      else setHighlighted((i) => Math.max(i - 1, 0))
    } else if (e.key === "Enter" && showList && createHighlighted) {
      e.preventDefault()
      void create()
    } else if (e.key === "Enter" && open && suggestions[highlighted]) {
      e.preventDefault()
      choose(suggestions[highlighted])
    } else if (e.key === "Escape") {
      setOpen(false)
    }
  }

  return (
    <div className="relative min-w-[10rem] flex-1">
      <input
        type="text"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={
          !showList
            ? undefined
            : createHighlighted
              ? `${listId}-crear`
              : suggestions[highlighted]
                ? `${listId}-${highlighted}`
                : undefined
        }
        aria-label={label}
        value={query}
        placeholder={placeholder}
        onChange={(e) => {
          setQuery(e.target.value)
          setCreateError("")
          setSimilar([])
          setHighlighted(0)
          setCreateHighlighted(false)
          setOpen(true)
          // Editar el texto después de elegir descarta la selección.
          if (selected) {
            setSelected(null)
            onChange("")
          }
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={handleKeyDown}
        className={cn(
          "flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 pr-8 text-sm shadow-sm",
          inputClassName,
        )}
      />
      {query && (
        <button
          type="button"
          onClick={clear}
          className={cn(
            "absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground",
            clearClassName,
          )}
          title="Borrar"
          aria-label="Borrar"
        >
          <X className="size-3.5" />
        </button>
      )}
      {showList && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-10 mt-1 max-h-64 w-full overflow-auto rounded-md border border-border bg-popover py-1 text-sm shadow-md"
        >
          {suggestions.length === 0 && (
            <li className="px-3 py-1.5 text-muted-foreground">Sin coincidencias</li>
          )}
          {suggestions.length > 0 &&
            suggestions.map((p, i) => (
              <li
                key={p.id}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === highlighted && !createHighlighted}
                // mousedown (no click) para elegir antes de que el blur cierre la lista
                onMouseDown={(e) => {
                  e.preventDefault()
                  choose(p)
                }}
                onMouseEnter={() => {
                  setHighlighted(i)
                  setCreateHighlighted(false)
                }}
                className={`cursor-pointer px-3 py-1.5 ${i === highlighted && !createHighlighted ? "bg-muted text-foreground" : "text-foreground"}`}
              >
                {p.displayName}
              </li>
            ))}
          {onCreate && (
            <li
              id={`${listId}-crear`}
              role="option"
              aria-selected={createHighlighted}
              onMouseDown={(e) => {
                e.preventDefault()
                void create()
              }}
              className={cn(
                "cursor-pointer border-t border-border px-3 py-1.5 font-medium text-foreground hover:bg-muted",
                createHighlighted && "bg-muted",
              )}
            >
              {creating ? "Creando..." : `+ Crear jugador nuevo «${query.trim()}»`}
            </li>
          )}
        </ul>
      )}
      {createError && <p className="mt-1 text-xs text-red-600">{createError}</p>}
      {similar.length > 0 && (
        <div role="alert" className="mt-1 rounded-md border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900">
          <p className="mb-1.5 font-medium">
            {similar.some((s) => s.match === "same")
              ? "Ya está cargado con este nombre (o con nombre y apellido al revés):"
              : "Ya hay jugadores con un nombre parecido:"}
          </p>
          <ul className="mb-2 space-y-1">
            {similar.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => {
                    setSimilar([])
                    choose(s)
                  }}
                  className="rounded border border-amber-400 bg-white px-2 py-0.5 font-medium hover:bg-amber-100"
                >
                  Usar «{s.displayName}»
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => void create(true)}
            disabled={creating}
            className="text-amber-900 underline hover:no-underline"
          >
            Es otra persona: crear «{query.trim()}» igual
          </button>
        </div>
      )}
    </div>
  )
}

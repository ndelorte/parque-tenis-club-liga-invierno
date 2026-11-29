"use client"

// Campo de nombre, apellido o DNI con autocompletado de jugadores que ya están
// en la base (carga manual del panel). Patrón combobox con lista: el foco
// queda siempre en el campo, las flechas mueven la opción activa
// (aria-activedescendant), Enter elige, Escape cierra. Trae DNI y fecha de
// nacimiento por la action con guardia admin: solo se usa desde el panel.

import { useEffect, useId, useRef, useState } from "react"
import { Input } from "@/components/ui/input"
import { searchRegistrationPlayers } from "@/app/actions/liga-player-lookup"
import type { PlayerInputSlotProps } from "@/components/liga/RegistrationForm"
import {
  buildFillPatch,
  classifyLookupQuery,
  dniFillReplacesTypedName,
  fillReplacesTypedBirthDate,
  formatDni,
  homonymHints,
  nameFillReplacesTypedDni,
  type LookupPlayer,
} from "@/lib/liga/registration/playerLookup"

// Espera después de la última tecla antes de consultar.
const DEBOUNCE_MS = 300

interface Option {
  player: LookupPlayer
  // Elegirlo pisa lo ya escrito: un nombre distinto (al buscar por DNI) o un
  // DNI distinto (al buscar por nombre).
  replacesTyped: boolean
  // "ficha 1 de 2" si hay otras opciones idénticas (mismo nombre y sin DNI).
  hint: string | null
}

type Status = "idle" | "loading" | "done" | "error"

export function PlayerLookupInput({ field, inputProps, getRow, onFill, onEdited }: PlayerInputSlotProps) {
  const baseId = useId()
  const listId = `${baseId}-list`
  const optionId = (i: number) => `${baseId}-opt-${i}`

  const [options, setOptions] = useState<Option[]>([])
  const [status, setStatus] = useState<Status>("idle")
  const [open, setOpen] = useState(false)
  const [highlighted, setHighlighted] = useState(-1)
  const [announcement, setAnnouncement] = useState("")
  // Aviso de la búsqueda por DNI (el DNI es de un jugador dado de baja).
  const [notice, setNotice] = useState("")
  // Si el campo tiene el foco: una respuesta tardía no abre la lista en otro campo.
  const focused = useRef(false)
  // Valor escrito cuya búsqueda todavía no terminó (o se descartó al salir del
  // campo): al volver al campo se repite.
  const pendingValue = useRef<string | null>(null)
  // El aviso "Hay un jugador con ese DNI" (búsqueda por DNI que terminó sin
  // foco) se saca al volver al campo, porque ahí se abre la lista.
  const foundNotice = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const request = useRef(0)

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current)
    }
  }, [])

  useEffect(() => {
    if (highlighted >= 0) document.getElementById(optionId(highlighted))?.scrollIntoView({ block: "nearest" })
    // optionId depende solo de baseId
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [highlighted])

  const byDni = field === "dni"
  const hasOptions = options.length > 0
  const listVisible = open && hasOptions
  const noResults = open && !byDni && status === "done" && !hasOptions

  function reset() {
    if (timer.current) clearTimeout(timer.current)
    request.current += 1
    setOptions([])
    setStatus("idle")
    setOpen(false)
    setHighlighted(-1)
    setAnnouncement("")
    setNotice("")
    pendingValue.current = null
    foundNotice.current = false
  }

  async function run(value: string) {
    if (timer.current) clearTimeout(timer.current)
    const mine = ++request.current
    setStatus("loading")
    let result: Awaited<ReturnType<typeof searchRegistrationPlayers>>
    try {
      result = await searchRegistrationPlayers({ query: value })
    } catch {
      result = { success: false, error: "No pudimos buscar jugadores ahora." }
    }
    // Llegó tarde (ya se escribió otra cosa) o, en nombre y apellido, el campo
    // perdió el foco. En el DNI la búsqueda termina aunque el campo ya no tenga el foco
    // (se avisa sin abrir la lista).
    if (mine !== request.current || (!byDni && !focused.current)) return
    pendingValue.current = null

    if (!result.success) {
      setOptions([])
      setStatus("error")
      setOpen(focused.current)
      setAnnouncement("No pudimos buscar jugadores. Completá los datos a mano.")
      return
    }

    const row = getRow()
    const hints = homonymHints(result.players)
    const next = result.players.map((player, i) => ({
      player,
      replacesTyped:
        (byDni ? dniFillReplacesTypedName(player, row) : nameFillReplacesTypedDni(player, row)) || fillReplacesTypedBirthDate(player, row),
      hint: hints[i],
    }))
    const hasFocus = focused.current
    const foundWithoutFocus = byDni && !hasFocus && next.length > 0
    const message = foundWithoutFocus ? `Hay un jugador con ese DNI: ${next[0].player.displayName}.` : (result.notice ?? "")
    foundNotice.current = foundWithoutFocus
    setNotice(message)
    setOptions(next)
    setStatus("done")
    setHighlighted(-1)
    setOpen(hasFocus)
    if (message) {
      // El aviso se anuncia también por la región viva: un role="status" que
      // se monta ya con texto muchas veces no se lee.
      setAnnouncement(message)
    } else if (next.length > 0) {
      setAnnouncement(
        `${next.length === 1 ? "1 jugador encontrado" : `${next.length} jugadores encontrados`}. Usá las flechas para elegir y Enter para completar.`,
      )
    } else {
      setAnnouncement(byDni ? "" : "No hay jugadores con ese nombre. Completá los datos a mano.")
    }
  }

  function schedule(value: string) {
    if (timer.current) clearTimeout(timer.current)
    request.current += 1
    setNotice("")
    foundNotice.current = false
    const query = classifyLookupQuery(value)
    const usable = byDni ? query?.kind === "dni" : query?.kind === "text"
    pendingValue.current = usable ? value : null
    if (!usable) {
      setOptions([])
      setStatus("idle")
      setOpen(false)
      setHighlighted(-1)
      setAnnouncement("")
      return
    }
    timer.current = setTimeout(() => void run(value), DEBOUNCE_MS)
  }

  function choose(option: Option) {
    onFill(buildFillPatch(option.player, getRow(), byDni ? "dni" : "name"), option.player.id)
    reset()
    setAnnouncement(`Completamos los datos de ${option.player.displayName}. Podés seguir editando cualquier campo.`)
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown" && hasOptions) {
      e.preventDefault()
      setOpen(true)
      setHighlighted((i) => Math.min(i + 1, options.length - 1))
    } else if (e.key === "ArrowUp" && hasOptions) {
      e.preventDefault()
      setOpen(true)
      setHighlighted((i) => Math.max(i - 1, 0))
    } else if (e.key === "Enter" && listVisible) {
      // Con la lista abierta, Enter no envía el formulario.
      e.preventDefault()
      if (highlighted >= 0 && options[highlighted]) choose(options[highlighted])
      else setOpen(false)
    } else if (e.key === "Escape" && open) {
      e.preventDefault()
      setOpen(false)
      setHighlighted(-1)
    }
  }

  return (
    <div className="relative">
      <Input
        {...inputProps}
        role="combobox"
        aria-expanded={listVisible}
        aria-controls={listVisible ? listId : undefined}
        aria-autocomplete="list"
        aria-activedescendant={listVisible && highlighted >= 0 ? optionId(highlighted) : undefined}
        onFocus={(e) => {
          inputProps.onFocus?.(e)
          focused.current = true
          const value = e.currentTarget.value
          if (pendingValue.current !== null && pendingValue.current === value) {
            // Se escribió y se salió antes de que terminara la búsqueda: se repite.
            void run(value)
          } else if (hasOptions) {
            if (foundNotice.current) {
              foundNotice.current = false
              setNotice("")
            }
            setOpen(true)
          }
        }}
        onChange={(e) => {
          inputProps.onChange?.(e)
          focused.current = true
          onEdited()
          schedule(e.target.value)
        }}
        onBlur={(e) => {
          inputProps.onBlur?.(e)
          focused.current = false
          // En nombre y apellido se descarta lo pendiente: ni la espera ni una
          // respuesta que vuelva tarde pueden abrir la lista en otro campo (al
          // volver, onFocus repite la búsqueda). En el DNI la búsqueda termina
          // sola y avisa sin abrir la lista.
          if (!byDni) {
            if (timer.current) clearTimeout(timer.current)
            request.current += 1
            setStatus("idle")
          }
          setOpen(false)
          setHighlighted(-1)
        }}
        onKeyDown={handleKeyDown}
      />
      <p role="status" className="sr-only">
        {announcement}
      </p>

      {listVisible && (
        <ul
          id={listId}
          role="listbox"
          aria-label={byDni ? "Jugador con este DNI" : "Jugadores que coinciden"}
          className={`absolute top-full z-30 mt-1 max-h-72 w-full min-w-[17rem] overflow-auto rounded-lg border-[1.5px] border-border bg-popover py-1 shadow-md ${byDni ? "right-0" : "left-0"}`}
        >
          {options.map((option, i) => {
            const { player } = option
            const active = i === highlighted
            return (
              <li
                key={player.id}
                id={optionId(i)}
                role="option"
                aria-selected={active}
                // mousedown (no click) para que el campo no pierda el foco antes de elegir
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(option)}
                onMouseEnter={() => setHighlighted(i)}
                className={`flex min-h-11 cursor-pointer flex-col justify-center px-3 py-1.5 ${
                  active ? "bg-muted outline-3 -outline-offset-3 outline-accent" : ""
                }`}
              >
                <span className="font-semibold">
                  {byDni ? (option.replacesTyped ? "Usar a " : "Completar con ") : ""}
                  {player.displayName}
                  {option.replacesTyped ? " (reemplaza lo escrito)" : ""}
                </span>
                <span className="text-sm text-muted-foreground">
                  {player.dni ? `DNI ${formatDni(player.dni)}` : "sin DNI cargado"}
                  {option.hint ? ` · ${option.hint}` : ""}
                </span>
              </li>
            )
          })}
        </ul>
      )}

      {notice && (
        <p role="status" className="mt-1 text-sm font-semibold">
          {notice}
        </p>
      )}
      {noResults && <p className="mt-1 text-sm text-muted-foreground">No hay jugadores con ese nombre. Completá los datos a mano.</p>}
      {open && status === "error" && (
        <p className="mt-1 text-sm font-semibold text-loss">No pudimos buscar jugadores ahora. Podés completar los datos a mano.</p>
      )}
    </div>
  )
}

"use client"

import { useEffect, useState } from "react"
import { modeFromSearch, type CategoryMode } from "@/lib/circuito/categoryMode"
import { CategoryRow, type CategoryListItem } from "./category-list"

interface Props {
  single: CategoryListItem[]
  dobles: CategoryListItem[]
  editionSlug: string
}

// Selector Single | Dobles del celular (product/refactor-visual/maquetas/fase-2/MovilEdicion.dc.html).
// Cambia al instante, sin animación de entrada.
// La modalidad vive en ?modo= para que sobreviva a "atrás", recargar y compartir.
// Se lee en un efecto (no con useSearchParams) para no forzar el render en el
// cliente de la página ISR; hasta que corre se ve la modalidad por defecto.
export function CategoryModeSwitch({ single, dobles, editionSlug }: Props) {
  const [mode, setMode] = useState<CategoryMode>(single.length > 0 ? "single" : "dobles")
  const items = mode === "single" ? single : dobles

  useEffect(() => {
    const fromUrl = modeFromSearch(window.location.search, { single: single.length, dobles: dobles.length })
    // eslint-disable-next-line react-hooks/set-state-in-effect -- el valor viene de la URL, que no existe en el render del servidor
    if (fromUrl) setMode(fromUrl)
  }, [single.length, dobles.length])

  function choose(next: CategoryMode) {
    setMode(next)
    const url = new URL(window.location.href)
    url.searchParams.set("modo", next)
    // replaceState (no push): cambiar de modalidad no suma entradas al historial.
    // Con `null` Next integra la llamada a su router (copia su propio estado de
    // historial y sincroniza la URL); si se pasa `window.history.state`, que ya
    // trae `__NA`, Next la deja pasar sin sincronizar la URL del router
    // (node_modules/next/dist/client/components/app-router.js, parche de replaceState).
    window.history.replaceState(null, "", url)
  }

  return (
    <div>
      <div role="group" aria-label="Modalidad" className="flex gap-1 rounded-md border-[1.5px] border-draw-line p-1">
        <button
          type="button"
          aria-pressed={mode === "single"}
          onClick={() => choose("single")}
          className="press flex min-h-12 flex-1 items-center justify-center gap-2 rounded text-base font-semibold text-muted-foreground focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring aria-pressed:bg-court-net aria-pressed:text-board-foreground"
        >
          Single
          <span className="text-[13px] opacity-80">{single.length}</span>
        </button>
        <button
          type="button"
          aria-pressed={mode === "dobles"}
          onClick={() => choose("dobles")}
          className="press flex min-h-12 flex-1 items-center justify-center gap-2 rounded text-base font-semibold text-muted-foreground focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring aria-pressed:bg-court-net aria-pressed:text-board-foreground"
        >
          Dobles
          <span className="text-[13px] opacity-80">{dobles.length}</span>
        </button>
      </div>

      <ul className="m-0 mt-2 list-none p-0">
        {items.map((item) => (
          <CategoryRow key={item.slug} item={item} editionSlug={editionSlug} />
        ))}
      </ul>
    </div>
  )
}

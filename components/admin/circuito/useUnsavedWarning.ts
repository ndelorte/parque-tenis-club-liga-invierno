import { useEffect, useId } from "react"

const LEAVE = "Hay cambios de día, hora o sede sin guardar. Si salís de la página se pierden. ¿Salir igual?"

// Un solo aviso aunque haya varios formularios sin guardar en la página.
const unsaved = new Set<string>()

function onBeforeUnload(e: BeforeUnloadEvent) {
  e.preventDefault()
  e.returnValue = ""
}

// Los links del panel no recargan la página, así que beforeunload no los ve.
function onClick(e: MouseEvent) {
  if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
  const link = e.target instanceof Element ? e.target.closest("a") : null
  if (!link?.href || (link.target && link.target !== "_self")) return
  const samePage = link.origin === location.origin && link.pathname === location.pathname && link.search === location.search
  if (samePage || window.confirm(LEAVE)) return
  e.preventDefault()
  e.stopPropagation()
}

/** Avisa antes de cerrar, recargar o salir por un link con cambios sin guardar. */
export function useUnsavedWarning(isUnsaved: boolean) {
  const id = useId()
  useEffect(() => {
    if (!isUnsaved) return
    if (unsaved.size === 0) {
      window.addEventListener("beforeunload", onBeforeUnload)
      document.addEventListener("click", onClick, true)
    }
    unsaved.add(id)
    return () => {
      unsaved.delete(id)
      if (unsaved.size > 0) return
      window.removeEventListener("beforeunload", onBeforeUnload)
      document.removeEventListener("click", onClick, true)
    }
  }, [id, isUnsaved])
}

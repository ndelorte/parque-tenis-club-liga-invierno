import { useEffect, useId } from "react"

const SCHEDULE = "Hay cambios de día, hora o sede sin guardar."

// Un solo aviso aunque haya varios formularios sin guardar en la página: qué dice cada uno.
const unsaved = new Map<string, string>()

const confirmLeaving = () =>
  window.confirm(`${[...new Set(unsaved.values())].join(" ")} Si salís de la página se pierden. ¿Salir igual?`)

function onBeforeUnload(e: BeforeUnloadEvent) {
  if (leaving) return // ya se confirmó al volver atrás
  e.preventDefault()
  e.returnValue = ""
}

function askBeforeLeaving(e: Event) {
  if (confirmLeaving()) return
  e.preventDefault()
  e.stopPropagation()
}

// Los links del panel no recargan la página, así que beforeunload no los ve.
function onClick(e: MouseEvent) {
  if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
  const link = e.target instanceof Element ? e.target.closest("a") : null
  if (!link?.href || (link.target && link.target !== "_self")) return
  const samePage = link.origin === location.origin && link.pathname === location.pathname && link.search === location.search
  if (!samePage) askBeforeLeaving(e)
}

// "Cerrar sesión" es un formulario, no un link (admin-shell.tsx).
function onSubmit(e: SubmitEvent) {
  if (e.target instanceof HTMLFormElement && "leavesPage" in e.target.dataset) askBeforeLeaving(e)
}

// ── Atrás ─────────────────────────────────────────────────────
// Con el primer cambio sin guardar se agrega una entrada de resguardo al historial, igual a
// la de la página (que queda marcada). Atrás lleva a la marcada, sin salir todavía: ahí se
// pregunta, y se vuelve al resguardo o se sigue hacia atrás. Sin cambios pendientes se sigue
// de largo. No cubre saltar varias entradas juntas (dejar apretado Atrás y elegir una): Next
// cambia de página antes de que se pueda preguntar.

const MARK = "beforeUnsavedGuard"
const STAYED_MS = 1000
let mounted = 0
let page = ""
let guarded = false // la entrada actual es el resguardo
let leaving = false // se confirmó salir, o no había nada sin guardar

const currentPage = () => location.pathname + location.search

function onPopState(e: PopStateEvent) {
  const onMarked = currentPage() === page && e.state?.[MARK] === true
  if (!onMarked) {
    leaving = false
    return
  }
  if (!leaving && unsaved.size > 0 && !confirmLeaving()) {
    history.forward()
    return
  }
  guarded = false
  leaving = true
  history.back()
  // Sin una página anterior, history.back() no hace nada y seguimos acá: se vuelve a avisar.
  setTimeout(() => {
    leaving = false
  }, STAYED_MS)
}

function addGuard() {
  if (guarded) return
  guarded = true
  leaving = false
  page = currentPage()
  history.replaceState({ ...history.state, [MARK]: true }, "")
  history.pushState(null, "")
}

/**
 * Avisa antes de cerrar, recargar o salir (por un link, con Atrás o al cerrar sesión) con cambios
 * sin guardar. `what`: qué se perdería, en una frase.
 */
export function useUnsavedWarning(isUnsaved: boolean, what: string = SCHEDULE) {
  const id = useId()

  useEffect(() => {
    if (mounted++ === 0) {
      page = currentPage()
      window.addEventListener("popstate", onPopState)
    }
    return () => {
      if (--mounted > 0) return
      window.removeEventListener("popstate", onPopState)
      guarded = leaving = false
    }
  }, [])

  useEffect(() => {
    if (!isUnsaved) return
    if (unsaved.size === 0) {
      window.addEventListener("beforeunload", onBeforeUnload)
      document.addEventListener("click", onClick, true)
      document.addEventListener("submit", onSubmit, true)
      addGuard()
    }
    unsaved.set(id, what)
    return () => {
      unsaved.delete(id)
      if (unsaved.size > 0) return
      window.removeEventListener("beforeunload", onBeforeUnload)
      document.removeEventListener("click", onClick, true)
      document.removeEventListener("submit", onSubmit, true)
    }
  }, [id, isUnsaved, what])
}

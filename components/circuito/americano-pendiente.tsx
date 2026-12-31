"use client"

import { useSyncExternalStore } from "react"
import { getArgentinaDateKey } from "@/lib/dates/argentina"
import { HIDE_PAST_SCRIPT } from "./americano-pendiente-script"

const subscribe = () => () => {}

/**
 * "Próximamente", en una fecha sin inscripción abierta ni resultados. Si ya pasó no dice nada (A1):
 * ni siquiera queda el elemento. La página se guarda, así que el día lo confirma el navegador.
 */
export function AmericanoPendiente({ date, today }: { date: string; today: string }) {
  const now = useSyncExternalStore(subscribe, () => getArgentinaDateKey(), () => today)
  if (now > date) return null
  return (
    // El script de abajo puede haberle puesto `hidden` antes de que React arranque.
    <span className="cdp-am-estado" data-pendiente={date} suppressHydrationWarning>
      Próximamente
    </span>
  )
}

/**
 * Va después de la lista: en una página guardada ayer, oculta los "Próximamente" que ya pasaron
 * antes de que se lleguen a ver. Solo en el HTML del servidor: al navegar dentro del sitio
 * AmericanoPendiente ya sale con el día del navegador.
 */
export function OcultarPasados() {
  const fromServer = useSyncExternalStore(subscribe, () => false, () => true)
  return fromServer ? <script dangerouslySetInnerHTML={{ __html: HIDE_PAST_SCRIPT }} /> : null
}

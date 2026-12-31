"use client"

import { useSyncExternalStore } from "react"
import { getArgentinaDateKey } from "@/lib/dates/argentina"

const subscribe = () => () => {}

/**
 * Estado de una fecha sin inscripción abierta ni resultados. La página queda guardada hasta una
 * hora: el día lo confirma el navegador, así una fecha que ya pasó no dice "Próximamente".
 */
export function AmericanoPendiente({ date, today }: { date: string; today: string }) {
  const now = useSyncExternalStore(subscribe, () => getArgentinaDateKey(), () => today)
  return <span>{now > date ? "Sin resultados" : "Próximamente"}</span>
}

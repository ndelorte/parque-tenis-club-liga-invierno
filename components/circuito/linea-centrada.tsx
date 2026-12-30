"use client"

import { useEffect, useRef, type ReactNode } from "react"

// La línea de tiempo se desplaza dentro de su caja cuando no entra entera
// (tablet): arranca con el torneo en juego en el medio.
export function LineaCentrada({ label, children }: { label: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const box = ref.current
    const current = box?.querySelector("[data-actual]") ?? box?.querySelector("[aria-current]")?.closest("li")
    if (!box || !current) return
    const rect = current.getBoundingClientRect()
    box.scrollLeft += rect.left + rect.width / 2 - box.getBoundingClientRect().left - box.clientWidth / 2
  }, [])
  return (
    <div ref={ref} className="cdp-linea-caja" tabIndex={0} role="region" aria-label={label}>
      {children}
    </div>
  )
}

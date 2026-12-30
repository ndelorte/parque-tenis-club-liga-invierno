"use client"

import { useState } from "react"
import type { QualifierGroup } from "@/lib/circuito/masterView"
import { MasterClasificados } from "./master-clasificados"

/** Clasificados de una edición publicada: cambia de categoría sin salir de la página. */
export function MasterClasificadosEdicion({ groups }: { groups: QualifierGroup[] }) {
  const [slug, setSlug] = useState(groups[0]?.slug)
  const group = groups.find((g) => g.slug === slug) ?? groups[0]
  if (!group) return null
  return (
    <MasterClasificados
      title={`Los ${group.rows.length} clasificados`}
      group={group}
      selector={
        <label className="cdp-q-elegir">
          <span>Cambiar de categoría</span>
          <select value={group.slug} onChange={(e) => setSlug(e.target.value)}>
            {groups.map((g) => (
              <option key={g.slug} value={g.slug}>
                {g.name}
              </option>
            ))}
          </select>
        </label>
      }
    />
  )
}

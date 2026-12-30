"use client"

import { useRouter } from "next/navigation"

interface Props {
  options: { slug: string; name: string }[]
  current: string
  base: string // página del torneo
}

// Selector de categoría: lleva al cuadro o a las zonas de la elegida.
export function CuadroSelector({ options, current, base }: Props) {
  const router = useRouter()
  return (
    <label className="cdp-q-elegir">
      <span>Cambiar de categoría</span>
      <select key={current} defaultValue={current} onChange={(e) => router.push(`${base}/${e.target.value}`)}>
        {options.map(({ slug, name }) => (
          <option key={slug} value={slug}>
            {name}
          </option>
        ))}
      </select>
    </label>
  )
}

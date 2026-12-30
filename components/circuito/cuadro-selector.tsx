"use client"

import { useRouter } from "next/navigation"

interface Props {
  options: { href: string; name: string }[]
  current: string // href de la elegida
}

// Selector de categoría: lleva a la página de la elegida (cuadro, zonas o ranking).
export function CuadroSelector({ options, current }: Props) {
  const router = useRouter()
  return (
    <label className="cdp-q-elegir">
      <span>Cambiar de categoría</span>
      <select key={current} defaultValue={current} onChange={(e) => router.push(e.target.value)}>
        {options.map(({ href, name }) => (
          <option key={href} value={href}>
            {name}
          </option>
        ))}
      </select>
    </label>
  )
}

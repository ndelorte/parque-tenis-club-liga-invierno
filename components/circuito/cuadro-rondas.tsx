"use client"

import { useRef, useState, type KeyboardEvent, type ReactNode, type TouchEvent } from "react"

interface Props {
  label: string // qué cuadro es, para lector de pantalla
  headingLevel: 2 | 3
  current: number // ronda en juego: la que se abre
  size: number // lugares del cuadro
  rounds: { title: string; tab: string; content: ReactNode }[]
}

const SWIPE_MIN = 48 // px

// Rondas de un cuadro. Desde 1201 px se ven todas, una columna por ronda
// (cuadro.css). Hasta 1200 px, una por pantalla: se cambia con las pestañas, con
// las flechas del teclado o deslizando con el dedo. Qué ronda se ve lo decide el
// CSS con `data-activa`: la primera pintura ya sale en la ronda en juego.
export function CuadroRondas({ label, headingLevel, current, size, rounds }: Props) {
  const [selected, setSelected] = useState(current)
  const [direction, setDirection] = useState<"adelante" | "atras">()
  const rootRef = useRef<HTMLDivElement>(null)
  const tabsRef = useRef<HTMLDivElement>(null)
  const touch = useRef<{ x: number; y: number } | null>(null)
  const Heading = `h${headingLevel}` as "h2" | "h3"

  function show(index: number) {
    if (index === selected || !rounds[index]) return
    setDirection(index > selected ? "adelante" : "atras")
    setSelected(index)
    // Con las pestañas fijas arriba, la ronda nueva se ve desde el principio.
    const root = rootRef.current
    if (root && root.getBoundingClientRect().top < 0) root.scrollIntoView({ block: "start", behavior: "instant" })
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const step = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0
    const next = tabsRef.current?.querySelectorAll("button")[selected + step]
    if (!step || !next) return
    event.preventDefault()
    next.focus({ preventScroll: true })
    show(selected + step)
  }

  function onTouchStart(event: TouchEvent) {
    const finger = event.touches[0]
    touch.current = event.touches.length === 1 ? { x: finger.clientX, y: finger.clientY } : null
  }

  function onTouchEnd(event: TouchEvent) {
    const start = touch.current
    touch.current = null
    if (!start || !tabsRef.current?.offsetParent) return // en escritorio no hay pestañas
    const finger = event.changedTouches[0]
    const dx = finger.clientX - start.x
    if (Math.abs(dx) < SWIPE_MIN || Math.abs(dx) < 2 * Math.abs(finger.clientY - start.y)) return
    show(selected + (dx < 0 ? 1 : -1))
  }

  return (
    <div ref={rootRef} className="cdp-q-llave" data-lugares={size}>
      <div ref={tabsRef} role="group" aria-label={`${label}: ronda`} className="cdp-q-pestanas" onKeyDown={onKeyDown}>
        {rounds.map((round, i) => (
          <button
            key={round.title}
            type="button"
            aria-label={round.tab === round.title ? undefined : round.title}
            aria-pressed={i === selected}
            onClick={() => show(i)}
          >
            {round.tab}
          </button>
        ))}
      </div>
      <div className="cdp-q-arbol" data-sentido={direction} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        {rounds.map((round, i) => (
          <section
            key={round.title}
            className="cdp-q-ronda"
            aria-label={`${label}, ${round.title}`}
            data-activa={i === selected || undefined}
            data-actual={i === current || undefined}
          >
            <Heading>
              <span>{round.title}</span>
            </Heading>
            {round.content}
          </section>
        ))}
      </div>
    </div>
  )
}

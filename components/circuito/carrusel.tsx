"use client"

import { useRef, useState, type KeyboardEvent, type ReactNode } from "react"
import { Flecha } from "./flecha"

interface Props {
  label: string // nombre del carrusel para lector de pantalla
  itemName: string // "Partido", "Campeón"
  slides: { id: string; content: ReactNode }[]
}

// Una lámina por vez: se desliza con el dedo (scroll-snap), con las flechas de
// los costados o con las del teclado. Da la vuelta al llegar al final y nunca
// avanza solo.
export function Carrusel({ label, itemName, slides }: Props) {
  const trackRef = useRef<HTMLUListElement>(null)
  // Adónde va el último clic: los siguientes cuentan desde ahí aunque el
  // deslizamiento no haya terminado, y las láminas del medio no se anuncian.
  const target = useRef<number | null>(null)
  const [current, setCurrent] = useState(0)
  const many = slides.length > 1

  function show(index: number) {
    const track = trackRef.current
    // La lámina que sale queda inerte: si tenía el foco, pasa al carril.
    if (track && index !== current && track !== document.activeElement && track.contains(document.activeElement)) {
      track.focus({ preventScroll: true })
    }
    setCurrent(index)
  }

  function go(step: number) {
    const track = trackRef.current
    if (!track || !many) return
    const next = ((target.current ?? current) + step + slides.length) % slides.length
    target.current = next
    show(next)
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    track.scrollTo({ left: next * track.clientWidth, behavior: still ? "auto" : "smooth" })
  }

  function syncWithScroll() {
    const track = trackRef.current
    if (!track?.clientWidth) return
    const index = Math.min(slides.length - 1, Math.round(track.scrollLeft / track.clientWidth))
    if (target.current !== null) {
      if (index === target.current) target.current = null
      return
    }
    if (index !== current) show(index)
  }

  const release = () => {
    target.current = null
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const step = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0
    if (!step) return
    event.preventDefault()
    go(step)
  }

  return (
    <div className="cdp-carrusel" role="group" aria-roledescription="carrusel" aria-label={label} onKeyDown={onKeyDown}>
      {many && (
        <button type="button" className="cdp-paso" aria-label={`${itemName} anterior`} onClick={() => go(-1)}>
          <Flecha left />
        </button>
      )}
      <ul
        ref={trackRef}
        className="cdp-carril"
        tabIndex={many ? 0 : undefined}
        aria-label={many ? `${label}, se recorren con las flechas del teclado` : label}
        onScroll={syncWithScroll}
        onScrollEnd={() => {
          release()
          syncWithScroll()
        }}
        onPointerDown={release}
        onWheel={release}
      >
        {slides.map((slide, i) => (
          <li key={slide.id} className="cdp-lamina" inert={i !== current}>
            {slide.content}
          </li>
        ))}
      </ul>
      <p className="cdp-posicion">
        <span className="cdp-marcas" data-muchas={slides.length > 5 || undefined} aria-hidden="true">
          {slides.map((slide, i) => (
            <b key={slide.id} data-activa={i === current || undefined} />
          ))}
        </span>
        <span aria-live="polite">
          {current + 1} de {slides.length}
        </span>
      </p>
      {many && (
        <button type="button" className="cdp-paso" aria-label={`${itemName} siguiente`} onClick={() => go(1)}>
          <Flecha />
        </button>
      )}
    </div>
  )
}

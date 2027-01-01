"use client"

import Image from "next/image"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { useTheme } from "next-themes"
import { CircuitoNav } from "@/components/circuito/circuito-nav"
import { clubNavLinks } from "@/lib/circuito/navigation"
import { CLUB, WA_GENERAL_MESSAGE, waLink } from "@/lib/site"
import { wrapFocusIndex } from "@/lib/ui/focusTrap"

// Desde este ancho entran las secciones del club en la barra (mismo corte en circuito.css).
const WIDE_BAR = "(min-width: 1101px)"

interface CircuitoHeaderProps {
  year: number
  midMasterSlug: string | null
  finalMasterSlug: string | null
}

export function CircuitoHeader({ year, midMasterSlug, finalMasterSlug }: CircuitoHeaderProps) {
  const pathname = usePathname()

  return (
    <header className="cdp-cabecera">
      <a href="#contenido" className="cdp-saltar">
        Saltar al contenido
      </a>

      <div className="cdp-club dark">
        <ClubBrand />
        <nav aria-label="Sitio del club" className="cdp-secciones">
          {clubNavLinks(pathname).map((link) => (
            <Link key={link.href} href={link.href} aria-current={link.current}>
              {link.label}
            </Link>
          ))}
          <WhatsAppLink />
        </nav>
        <ModeToggle />
        <ClubMenu pathname={pathname} />
      </div>

      <CircuitoNav pathname={pathname} year={year} midMasterSlug={midMasterSlug} finalMasterSlug={finalMasterSlug} />
    </header>
  )
}

function ClubBrand({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <Link href="/" className="cdp-marca" onClick={onNavigate}>
      <Image src="/images/LOGO.png" alt="" width={34} height={34} />
      <span>{CLUB.name}</span>
    </Link>
  )
}

function WhatsAppLink({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <a
      href={waLink(WA_GENERAL_MESSAGE)}
      target="_blank"
      rel="noopener noreferrer"
      className="cdp-whatsapp"
      onClick={onNavigate}
    >
      WhatsApp
    </a>
  )
}

// Por defecto sigue al sistema (ThemeProvider). El texto lo elige el CSS según
// la clase de <html>, así que ya es el correcto antes de hidratar.
function ModeToggle() {
  const { resolvedTheme, setTheme } = useTheme()
  return (
    <button type="button" className="cdp-modo" onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}>
      <span className="cdp-a-oscuro">Modo oscuro</span>
      <span className="cdp-a-claro">Modo claro</span>
    </button>
  )
}

// Menú del celular: <dialog> modal a pantalla completa. El navegador deja
// inerte la página, cierra con Escape y devuelve el foco al botón.
function ClubMenu({ pathname }: { pathname: string }) {
  const [open, setOpen] = useState(false)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)

  const close = () => dialogRef.current?.close()

  function show() {
    dialogRef.current?.showModal()
    closeRef.current?.focus()
    setOpen(true)
  }

  // Si se navega con el menú abierto (p. ej. "atrás"), no queda tapando la página nueva.
  useEffect(() => dialogRef.current?.close(), [pathname])

  // Si la ventana se agranda, vuelve la barra completa.
  useEffect(() => {
    const wide = window.matchMedia(WIDE_BAR)
    const onChange = () => {
      if (wide.matches) dialogRef.current?.close()
    }
    wide.addEventListener("change", onChange)
    return () => wide.removeEventListener("change", onChange)
  }, [])

  function keepFocusInside(event: React.KeyboardEvent<HTMLDialogElement>) {
    if (event.key !== "Tab") return
    const controls = [...event.currentTarget.querySelectorAll<HTMLElement>("a[href], button")]
    const next = wrapFocusIndex(controls.indexOf(document.activeElement as HTMLElement), controls.length, event.shiftKey)
    if (next === null) return
    event.preventDefault()
    controls[next].focus()
  }

  return (
    <>
      <button
        type="button"
        className="cdp-abrir"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls="cdp-menu"
        onClick={show}
      >
        Menú
      </button>
      <dialog
        ref={dialogRef}
        id="cdp-menu"
        aria-label="Menú del club"
        className="cdp-menu"
        onClose={() => setOpen(false)}
        onKeyDown={keepFocusInside}
      >
        <div className="cdp-menu-barra">
          <ClubBrand onNavigate={close} />
          <button ref={closeRef} type="button" className="cdp-cerrar" onClick={close}>
            Cerrar
          </button>
        </div>
        <nav aria-label="Secciones del club">
          <ul>
            {clubNavLinks(pathname).map((link) => (
              <li key={link.href}>
                <Link href={link.href} aria-current={link.current} onClick={close}>
                  {link.label}
                </Link>
              </li>
            ))}
            <li>
              <WhatsAppLink onNavigate={close} />
            </li>
          </ul>
        </nav>
      </dialog>
    </>
  )
}

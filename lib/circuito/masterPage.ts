// Página "Master": un panel para el Mid Master y otro para el Final Master, cuál va primero y
// a dónde lleva cada uno. Los destinos son los mismos que los del menú. Presentación pura.

import { circuitoNavLinks } from "./navigation"

type Edition = { slug: string; year: number; status: string }

export interface MasterPanel {
  id: "mid" | "final"
  flag: string // "Julio", o "En juego"
  name: [string, string]
  text: string
  link: { label: string; href: string } | null // null: nunca se publicó un Mid Master (OQ-71)
}

const MID_MASTER_MONTH = 7

/**
 * `midMaster`: el que enlaza el menú (menuMidMaster). `finalMaster`: el vigente, también en
 * borrador. Primero va el que está en juego (los dos a la vez: el Mid Master, por calendario);
 * si no, el que viene: el Mid Master hasta julio, salvo que el del año ya haya terminado, y el
 * Final Master después, salvo que el del año ya haya terminado.
 */
export function buildMasterPanels(
  midMaster: Edition | null,
  finalMaster: Edition | null,
  now: { year: number; month: number },
): [MasterPanel, MasterPanel] {
  const final = finalMaster && finalMaster.status !== "upcoming" ? finalMaster : null
  const href = (label: string) =>
    circuitoNavLinks({ pathname: "", midMasterSlug: midMaster?.slug ?? null, finalMasterSlug: final?.slug ?? null }).find(
      (link) => link.label === label,
    )?.href
  const midHref = href("Mid Master")

  const mid: MasterPanel = {
    id: "mid",
    flag: midMaster?.status === "active" ? "En juego" : "Julio",
    name: ["Mid", "Master"],
    text: "Los 8 primeros de la Carrera de cada categoría, a mitad de año.",
    link: midMaster && midHref ? { label: `Ver el Mid Master ${midMaster.year}`, href: midHref } : null,
  }
  const last: MasterPanel = {
    id: "final",
    flag: final?.status === "active" ? "En juego" : "Diciembre",
    name: ["Final", "Master"],
    text: "Los 8 primeros de la Carrera de cada categoría, al cierre del año.",
    link: { label: final ? `Ver el Final Master ${final.year}` : "Ver quiénes clasifican hoy", href: href("Final Master")! },
  }

  const over = (edition: Edition | null) => edition?.status === "finished" && edition.year === now.year
  const midFirst =
    midMaster?.status === "active" ||
    (final?.status !== "active" && (over(final) || (now.month <= MID_MASTER_MONTH && !over(midMaster))))
  return midFirst ? [mid, last] : [last, mid]
}

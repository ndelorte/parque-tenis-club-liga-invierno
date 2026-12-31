import {
  CalendarClock,
  CalendarDays,
  Coins,
  Crown,
  ClipboardList,
  ImagePlus,
  Settings,
  ListChecks,
  Megaphone,
  PlusCircle,
  Swords,
  Trophy,
  Users,
  Zap,
  type LucideIcon,
} from "lucide-react"

// Datos de los tres paneles admin. Este archivo vive en components/admin, así
// que es el único lugar (junto con los paneles mismos) donde pueden aparecer
// hrefs a /panel-* — ninguna página pública los linkea (CLAUDE.md, "Admin
// invisible").

export type PanelKey = "liga" | "circuito" | "interparque"

export interface PanelInfo {
  key: PanelKey
  name: string
  href: string
  logo: string
}

export const PANELS: Record<PanelKey, PanelInfo> = {
  liga: {
    key: "liga",
    name: "Panel de Liga",
    href: "/panel-liga",
    logo: "/images/logoligadeinvierno.png",
  },
  circuito: {
    key: "circuito",
    name: "Panel del Circuito",
    href: "/panel-circuito",
    logo: "/images/logopngcdp.png",
  },
  interparque: {
    key: "interparque",
    name: "Panel de Interparque",
    href: "/panel-interparque",
    logo: "/images/LOGO.png",
  },
}

export const PANEL_LIST: PanelInfo[] = [PANELS.liga, PANELS.circuito, PANELS.interparque]

export interface PanelSection {
  key: string
  label: string
  href: string
  icon: LucideIcon
}

// Secciones de la barra lateral. Liga usa ?seccion=; Circuito son dos rutas;
// Interparque: el listado de ediciones es una ruta y, dentro de una edición,
// las secciones son anclas (ver interparqueEditionSections).
const EDICIONES_SECTION: PanelSection = {
  key: "ediciones",
  label: "Ediciones",
  href: "/panel-interparque",
  icon: CalendarDays,
}

export const PANEL_SECTIONS: Record<PanelKey, PanelSection[]> = {
  liga: [
    { key: "inscripciones", label: "Inscripciones", href: "/panel-liga?seccion=inscripciones", icon: ClipboardList },
    { key: "resultados", label: "Resultados", href: "/panel-liga?seccion=resultados", icon: Trophy },
    { key: "jugadores", label: "Jugadores", href: "/panel-liga?seccion=jugadores", icon: Users },
    { key: "fixture", label: "Fixture", href: "/panel-liga?seccion=fixture", icon: CalendarClock },
    { key: "playoffs", label: "Playoffs", href: "/panel-liga?seccion=playoffs", icon: Swords },
    { key: "fotos", label: "Fotos", href: "/panel-liga?seccion=fotos", icon: ImagePlus },
    { key: "sponsors", label: "Sponsors", href: "/panel-liga?seccion=sponsors", icon: Megaphone },
  ],
  circuito: [
    { key: "mid-master", label: "Mid Master", href: "/panel-circuito", icon: Trophy },
    { key: "mensual", label: "Circuito mensual", href: "/panel-circuito/mensual", icon: CalendarDays },
    { key: "americanos", label: "Americanos", href: "/panel-circuito/americanos", icon: Zap },
    { key: "final-master", label: "Final Master", href: "/panel-circuito/final-master", icon: Crown },
    { key: "parque-coin", label: "Parque Coin", href: "/panel-circuito/parque-coin", icon: Coins },
  ],
  interparque: [EDICIONES_SECTION],
}

// Barra lateral de la página de una edición: vuelve al listado y salta por
// anclas a las secciones de esa misma página.
export const INTERPARQUE_EDITION_SECTIONS: PanelSection[] = [
  EDICIONES_SECTION,
  { key: "nuevo-partido", label: "Nuevo partido", href: "#nuevo-partido", icon: PlusCircle },
  { key: "partidos", label: "Partidos cargados", href: "#partidos", icon: ListChecks },
  { key: "edicion", label: "Edición", href: "#edicion", icon: Settings },
  { key: "campeones", label: "Campeones", href: "#campeones", icon: Crown },
  { key: "fichas", label: "Fichas", href: "#fichas", icon: Users },
]

export const LIGA_SECTION_KEYS = PANEL_SECTIONS.liga.map((s) => s.key)

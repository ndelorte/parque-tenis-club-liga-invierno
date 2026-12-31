import { Bodoni_Moda, Sofia_Sans, Sofia_Sans_Extra_Condensed } from "next/font/google"

// Tipografías de la identidad "Noche de finales" (product/circuito-2027-diseno.md).
// Solo las usa el Circuito: se cargan acá y no en app/layout.tsx para no
// precargarlas en todo el sitio. components/circuito/circuito.css las conecta
// con `font-sans` y `font-heading` dentro del contenedor del Circuito.
const sofiaSans = Sofia_Sans({
  variable: "--font-sofia-sans",
  subsets: ["latin"],
})

const sofiaSansExtraCondensed = Sofia_Sans_Extra_Condensed({
  variable: "--font-sofia-condensed",
  subsets: ["latin"],
})

// Solo acentos cortos en itálica ("vs", "Por definir"), con la clase
// `cdp-acento`. Sin precarga: el navegador la baja cuando aparece un acento.
const bodoniModa = Bodoni_Moda({
  variable: "--font-bodoni",
  subsets: ["latin"],
  style: "italic",
  axes: ["opsz"],
  preload: false,
})

export const circuitoFontVariables = `${sofiaSans.variable} ${sofiaSansExtraCondensed.variable} ${bodoniModa.variable}`

/** Para dibujar en un canvas fuera de las páginas del Circuito, donde no están esas variables (cronograma del día). */
export const circuitoFontFamilies = {
  text: sofiaSans.style.fontFamily,
  condensed: sofiaSansExtraCondensed.style.fontFamily,
  accent: bodoniModa.style.fontFamily,
}

import { Playfair_Display } from "next/font/google"

// Playfair solo se usa en la imagen del cuadro del Final Master que se exporta
// desde el panel, que toma `playfair.style.fontFamily`. Se carga acá y no en
// app/layout.tsx para no precargarla en todo el sitio.
export const playfair = Playfair_Display({
  variable: "--font-playfair",
  subsets: ["latin"],
  weight: ["400", "700"],
})

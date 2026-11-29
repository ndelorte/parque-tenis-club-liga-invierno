import { Playfair_Display } from "next/font/google"

// Playfair solo se usa en las pantallas de Especiales (Mid Master / Final
// Master: clase `font-mm-display`) y en la imagen del cuadro del Final Master
// que se exporta desde el panel. Se carga acá y no en app/layout.tsx para no
// precargarla en todo el sitio: cada ruta que la usa importa este módulo y
// pone `playfair.variable` en su contenedor (la utilidad font-mm-display vive
// en `@theme inline`, así que resuelve --font-playfair en el elemento).
export const playfair = Playfair_Display({
  variable: "--font-playfair",
  subsets: ["latin"],
  weight: ["400", "700"],
})

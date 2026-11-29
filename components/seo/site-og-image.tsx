import { ImageResponse } from "next/og"
import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { CLUB } from "@/lib/site"

// Imagen para compartir el sitio (WhatsApp, redes): 1200×630, la proporción que
// usan las vistas previas de links. La usan app/opengraph-image.tsx y
// app/twitter-image.tsx; se genera una vez al hacer el build.
// Colores de la identidad del sitio (app/globals.css): verde tablero, polvo de
// ladrillo y blanco cal. Next solo dibuja con flexbox y estilos en línea, así
// que son valores fijos y no tokens de CSS.
const SIZE = { width: 1200, height: 630 }

const BOARD = "#1c3a2a"
const CLAY = "#d4622a"
const CLAY_LIGHT = "#e8844f"
const CAL = "#f4f6f2"
const MUTED = "#cfd8d0"

export async function renderSiteOgImage() {
  // Logo reducido a 480 px (el original pesa 350 KB; el límite de ImageResponse es 500 KB).
  const logo = await readFile(join(process.cwd(), "public/images/og-logo.png"))
  const logoSrc = `data:image/png;base64,${logo.toString("base64")}`

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: BOARD }}>
        <div style={{ flex: 1, display: "flex", alignItems: "center", padding: "0 76px" }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse no usa next/image */}
          <img src={logoSrc} width={380} height={380} alt="" />
          <div style={{ display: "flex", flexDirection: "column", marginLeft: 64, width: 620 }}>
            <div style={{ fontSize: 28, letterSpacing: 5, color: CLAY_LIGHT, textTransform: "uppercase" }}>
              Quilmes, Buenos Aires
            </div>
            <div style={{ fontSize: 88, lineHeight: 1.04, color: CAL, marginTop: 18 }}>{CLUB.name}</div>
            <div style={{ fontSize: 32, lineHeight: 1.3, color: MUTED, marginTop: 28 }}>
              Liga Invierno/Verano, Circuito del Parque e Interparque
            </div>
          </div>
        </div>
        <div style={{ height: 18, background: CLAY }} />
      </div>
    ),
    SIZE,
  )
}

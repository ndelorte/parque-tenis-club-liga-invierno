"use client"

import { ExportBracketButton } from "@/components/admin/circuito/ExportBracketButton"
import type { FinalMasterExport } from "@/lib/final-master/exportImage"
import { renderFinalMasterJpeg } from "./exportFinalMasterImage"

interface Props {
  data: FinalMasterExport
  tournament: string // "Final Master" o "Mid Master"
  year: number
  categoryName: string
  fileName: string
  // Familia de Playfair (`playfair.style.fontFamily`): el panel no la tiene como variable global.
  displayFont: string
}

// Botón de exportar el cuadro del Final Master o del Mid Master como JPEG para Instagram
// (misma barra que el torneo mensual; el dibujo es el de "Especiales").
export function ExportFinalMasterButton({ data, tournament, year, categoryName, fileName, displayFont }: Props) {
  return (
    <ExportBracketButton
      description="Exportá las zonas, las semifinales y la final como imagen para Instagram. Si hay parejas con compañero a confirmar, salen con “A confirmar”."
      renderImage={(format) => renderFinalMasterJpeg({ data, tournament, year, categoryName, format, displayFont })}
      fileName={fileName}
    />
  )
}

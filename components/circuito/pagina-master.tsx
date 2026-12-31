import Link from "next/link"
import type { MasterPanel } from "@/lib/circuito/masterPage"

function Contenido({ panel }: { panel: MasterPanel }) {
  return (
    <>
      <span className="cdp-ma-cuando">{panel.flag}</span>{" "}
      <span className="cdp-ma-nombre">
        <span>{panel.name[0]}</span> <span>{panel.name[1]}</span>
      </span>{" "}
      <span className="cdp-ma-que">{panel.text}</span>{" "}
      {panel.link && <span className="cdp-ma-ir">{panel.link.label}</span>}
    </>
  )
}

/** Para elegir entre el Mid Master y el Final Master: en celular el menú tiene una sola entrada para los dos. */
export function PaginaMaster({ panels }: { panels: readonly MasterPanel[] }) {
  return (
    <>
      <h1>Master</h1>
      <ul className="cdp-ma-lista">
        {panels.map((panel) => (
          <li key={panel.id} className="dark">
            {panel.link ? (
              <Link href={panel.link.href} className="cdp-ma-uno" data-master={panel.id}>
                <Contenido panel={panel} />
              </Link>
            ) : (
              <div className="cdp-ma-uno" data-master={panel.id}>
                <Contenido panel={panel} />
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  )
}

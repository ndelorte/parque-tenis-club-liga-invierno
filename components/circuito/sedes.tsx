import { DEFAULT_VENUE, type Venue } from "@/lib/circuito/venues"
import "./pie.css"

const NEW_TAB = { target: "_blank", rel: "noopener noreferrer" }

/** Etiqueta con la sede de un partido programado (torneo.css); abre su mapa. */
export function SedeEnlace({ venue }: { venue: Venue }) {
  return (
    <a className="cdp-sede" href={venue.mapUrl} {...NEW_TAB} data-local={venue.id === DEFAULT_VENUE.id || undefined}>
      <span>{venue.name}</span>
      <span className="sr-only">, abrir el mapa</span>
    </a>
  )
}

/** Al pie de la página de un torneo: la dirección completa de cada sede. */
export function SedesPie({ venues }: { venues: readonly Venue[] }) {
  if (venues.length === 0) return null
  return (
    <section className="cdp-pie cdp-pie-sedes" aria-label="Sedes">
      <ul>
        {venues.map(({ id, name, address, mapUrl }) => (
          <li key={id}>
            <a href={mapUrl} {...NEW_TAB}>
              <b>{name}</b> <span>{address}</span>
              <span className="sr-only">, abrir el mapa</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}

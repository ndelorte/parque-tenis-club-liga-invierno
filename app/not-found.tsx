import Link from "next/link"
import { SectionShell } from "@/components/layout/section-shell"
import { waLink } from "@/lib/site"

const LINKS = [
  { href: "/circuito-del-parque", label: "Circuito del Parque" },
  { href: "/ligas-invierno-verano", label: "Liga Invierno/Verano" },
  { href: "/interparque", label: "Interparque" },
  { href: "/", label: "Inicio" },
]

export default function NotFound() {
  return (
    <SectionShell>
      <main className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <h1 className="font-heading text-5xl font-extrabold uppercase leading-[0.9] text-foreground">No encontramos esta página</h1>
        <p className="mt-4 text-lg text-muted-foreground">
          Puede que el link sea de un torneo o una categoría que cambió de nombre. Elegí por dónde seguir:
        </p>
        <ul className="mt-8 grid gap-2 sm:grid-cols-2">
          {LINKS.map((l) => (
            <li key={l.href}>
              <Link
                href={l.href}
                className="flex min-h-12 items-center rounded-md border-[1.5px] border-border-strong bg-card px-4 font-semibold text-foreground focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                {l.label}
              </Link>
            </li>
          ))}
        </ul>
        <a href={waLink("Hola! Llegué a un link que no funciona en la web del club.")} target="_blank" rel="noopener noreferrer" className="mt-6 inline-block font-semibold text-accent-dark underline underline-offset-4">
          Avisanos por WhatsApp
        </a>
      </main>
    </SectionShell>
  )
}

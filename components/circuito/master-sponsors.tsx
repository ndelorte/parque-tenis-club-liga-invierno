import Image from "next/image"

const LOGOS = [
  { name: "Gretta Aromas", image: "/images/sponsorsMM/grettaaromas.jpeg" },
  { name: "Kirchsbaum", image: "/images/sponsorsMM/kirchsbaum.jpeg" },
  { name: "Marea Mate", image: "/images/sponsorsMM/mareamate.jpeg" },
  { name: "Olivia", image: "/images/sponsorsMM/olivia.png" },
  { name: "Ponce", image: "/images/sponsorsMM/ponce.png" },
  { name: "Tourna", image: "/images/sponsorsMM/tourna.jpeg" },
]

/** Sponsors del Mid Master 2026: los de otra edición no están cargados. */
export function MasterSponsors({ slug }: { slug: string }) {
  if (slug !== "mid-master-2026") return null
  return (
    <section className="cdp-m-sponsors" aria-labelledby="t-sponsors">
      <h2 id="t-sponsors">Sponsors oficiales</h2>
      <ul>
        {LOGOS.map(({ name, image }) => (
          <li key={name}>
            <Image src={image} alt={name} width={160} height={96} />
          </li>
        ))}
      </ul>
    </section>
  )
}

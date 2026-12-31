import { AMERICANO_STEPS, type AmericanoKind, type AmericanoStep } from "@/lib/circuito/americanos"
import type { AmericanoPanelDetail } from "@/lib/data/circuito/americanos"
import type { AmericanoRegistration } from "@/lib/data/circuito/registrations"
import type { NamedPlayer } from "@/lib/players/similarNames"
import { FIXTURE_PLAYER_NAMES } from "./categories"

// Americanos inventados para ver y probar el panel en cada estado. No entran en ningún
// escenario del sitio (dataset.ts): las páginas públicas no los muestran.

export interface AmericanoPanelExample {
  title: string
  americano: AmericanoPanelDetail
  registrations: AmericanoRegistration[] | null
  players: NamedPlayer[]
  today: string
}

export const EXAMPLE_TODAY = "2027-03-26"

const id = (table: number, n: number) => `00000000-${String(table).padStart(4, "0")}-4000-9000-${String(n).padStart(12, "0")}`
const LONG_NAMES = ["Fernández de la Cruz Maximiliano Ezequiel", "Santísima Trinidad Bartolomé Constantino"]
const PLAYERS: NamedPlayer[] = [...LONG_NAMES, ...FIXTURE_PLAYER_NAMES].map((displayName, i) => ({ id: id(1, i + 1), displayName }))

type Entry = AmericanoRegistration["entries"][number]

let next = 1
const uuid = () => id(2, next++)
const phone = (n: number) => `11 5555 01${String(n % 100).padStart(2, "0")}` // ningún número real

function submission(n: number, playerName: string, ...entries: (Partial<Entry> & { categoryId: string })[]): AmericanoRegistration {
  return {
    id: uuid(),
    playerName,
    contactPhone: phone(n),
    createdAt: `2027-03-${String(1 + (n % 20)).padStart(2, "0")}T${String(10 + (n % 10))}:15:00.000Z`,
    entries: entries.map((e) => ({ id: uuid(), partnerName: null, status: "pending", paid: false, playerIds: [], ...e })),
  }
}

/** Un envío ya confirmado con esas fichas. */
function confirmed(n: number, categoryId: string, people: NamedPlayer[]): AmericanoRegistration {
  return submission(n, people[0].displayName, {
    categoryId,
    partnerName: people[1]?.displayName ?? null,
    status: "confirmed",
    paid: n % 3 !== 0,
    playerIds: people.map((p) => p.id),
  })
}

function americano(kind: AmericanoKind, slugs: string[], over: Partial<AmericanoPanelDetail> = {}): AmericanoPanelDetail {
  return {
    id: uuid(),
    date: EXAMPLE_TODAY,
    kind,
    status: "upcoming",
    registrationOpen: false,
    closesOn: null,
    winnerTeam: null,
    categories: slugs.map((slug) => ({ id: uuid(), slug, results: [] })),
    ...over,
  }
}

const pairsFrom = (start: number, count: number) => Array.from({ length: count }, (_, i) => PLAYERS.slice(start + i * 2, start + i * 2 + 2))
const stepAt = (place: number): AmericanoStep =>
  AMERICANO_STEPS[place === 0 ? 0 : place === 1 ? 1 : place < 4 ? 2 : place < 8 ? 3 : place < 16 ? 4 : 5].id

export function buildAmericanoPanelExamples(): Record<string, AmericanoPanelExample> {
  next = 1
  const example = (title: string, detail: AmericanoPanelDetail, registrations: AmericanoRegistration[] | null = [], today = EXAMPLE_TODAY) =>
    ({ title, americano: detail, registrations, players: PLAYERS, today })

  const abierta = americano("single", ["caballeros-segunda-single", "caballeros-tercera-single"], {
    date: "2027-04-10",
    registrationOpen: true,
    closesOn: "2027-04-07",
  })
  const [segunda, tercera] = abierta.categories.map((c) => c.id)
  const [last, first] = PLAYERS[2].displayName.split(" ")

  const doble = americano("doble", ["caballeros-segunda-dobles", "damas-segunda-dobles"], { date: "2027-04-02" })
  const [dobleCab, dobleDam] = doble.categories.map((c) => c.id)
  const parejas = pairsFrom(0, 5)

  const jugado = americano("single", ["caballeros-segunda-single", "caballeros-tercera-single"])
  const treinta = PLAYERS.slice(0, 30)
  jugado.categories[0].results = treinta.slice(1, 9).map((p, i) => ({ step: stepAt(i + 1), players: [p] })) // sin campeón

  const publicado = americano("mixto", ["mixto-segunda-dobles"], { date: "2027-03-19", status: "finished" })
  const mixtas = pairsFrom(10, 6)
  publicado.categories[0].results = mixtas.map((players, i) => ({ step: stepAt(i), players }))

  return {
    nuevo: example("Recién creado, sin categorías", americano("single", [], { date: "2027-06-20" })),
    abierta: example("Inscripción abierta", abierta, [
      submission(1, `${first} ${last}`, { categoryId: segunda }, { categoryId: tercera }), // un envío, dos categorías
      submission(2, `${last} ${first}`, { categoryId: segunda }), // posible repetida
      submission(3, "Persona Inventada", { categoryId: tercera, paid: true }), // sin ficha parecida
      submission(4, PLAYERS[8].displayName, { categoryId: tercera, status: "rejected" }),
      ...PLAYERS.slice(4, 8).map((p, i) => confirmed(i + 5, segunda, [p])),
    ]),
    cerrada: example("Inscripción cerrada, con una categoría de pocas parejas", doble, [
      ...parejas.map((p, i) => confirmed(i + 1, dobleCab, p)),
      confirmed(9, dobleDam, PLAYERS.slice(20, 22)),
      submission(12, "Persona Inventada", { categoryId: dobleDam, partnerName: PLAYERS[22].displayName }),
    ]),
    jugado: example("Jugado, con 30 confirmados y resultados a medio cargar", jugado, [
      ...treinta.map((p, i) => confirmed(i + 1, jugado.categories[0].id, [p])),
    ]),
    publicado: example("Publicado", publicado, [
      ...mixtas.slice(1).map((p, i) => confirmed(i + 1, publicado.categories[0].id, p)), // el campeón no se inscribió
    ]),
    aniversario: example("Aniversario por jugar", americano("aniversario", [], { date: "2027-10-03" })),
    "aniversario-publicado": example(
      "Aniversario publicado",
      americano("aniversario", [], { date: "2027-10-03", status: "finished", winnerTeam: "Los Lapachos del Fondo" }),
      [],
      "2027-10-05",
    ),
    "sin-036": example("Falta la migración 036", { ...doble, winnerTeam: undefined }, [
      submission(1, "Persona Inventada", { categoryId: dobleCab, partnerName: "Otra Inventada" }),
    ]),
    "sin-lectura": example("No se pudieron leer las inscripciones", doble, null),
  }
}

/** Lo que se ve en la lista: uno de cada estado, uno que cambió de fecha y los del calendario sin crear. */
export const EXAMPLE_AMERICANOS = [
  { id: id(3, 1), date: "2027-03-24", kind: "doble", status: "finished", registration_open: false },
  { id: id(3, 2), date: "2027-03-26", kind: "single", status: "upcoming", registration_open: false },
  { id: id(3, 3), date: "2027-04-02", kind: "mixto", status: "upcoming", registration_open: true },
  { id: id(3, 4), date: "2027-04-17", kind: "single", status: "upcoming", registration_open: false },
  { id: id(3, 5), date: "2027-05-30", kind: "doble", status: "upcoming", registration_open: false, calendar_date: "2027-05-25" },
] as const

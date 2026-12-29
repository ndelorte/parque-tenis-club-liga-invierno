// Personas inventadas: el apellido es siempre un árbol o arbusto, a propósito,
// para que se note que no son jugadores del club. No agregar nombres sacados de
// la base, de product/ ni de scripts/. Formato "Apellido Nombre", como en la base.

const SURNAMES = [
  "Quebracho", "Lapacho", "Jacarandá", "Algarrobo", "Ñandubay", "Tala", "Ceibo", "Espinillo",
  "Caldén", "Aromo", "Timbó", "Chañar", "Piquillín", "Guayacán", "Urunday", "Ombú",
  "Pehuén", "Lenga", "Coihue", "Arrayán", "Maitén", "Ñire", "Radal", "Notro",
  "Calafate", "Alerce", "Araucaria", "Peteribí", "Viraró", "Mistol", "Tusca", "Garabato",
  "Itín", "Retamo", "Curupay", "Ibirá-Pitá", "Aguaribay", "Tarumá", "Anacahuita", "Mburucuyá",
]

const MEN = ["Tadeo", "Ciro", "Lisandro", "Evaristo", "Ulises", "Baltasar", "Fermín"]
const WOMEN = ["Oriana", "Jacinta", "Eloísa", "Ramona", "Delfina"]

// Recorre los apellidos y va rotando el nombre: no hay dos personas iguales y,
// con más de 40, algunas comparten apellido (pasa en la base).
function buildNames(count: number, firstNames: string[], offset: number): string[] {
  return Array.from({ length: count }, (_, i) => {
    const surname = SURNAMES[(i + offset) % SURNAMES.length]
    const lap = Math.floor((i + offset) / SURNAMES.length)
    return `${surname} ${firstNames[(i + lap) % firstNames.length]}`
  })
}

export const FIXTURE_MEN: readonly string[] = buildNames(56, MEN, 0)
export const FIXTURE_WOMEN: readonly string[] = buildNames(24, WOMEN, 13)

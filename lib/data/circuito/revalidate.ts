import { revalidatePath } from "next/cache"
import { revalidatePlayerProfiles } from "@/lib/data/players/revalidate"

// Qué páginas se rearman después de cada cambio del panel del Circuito. Solo se
// llama desde las actions (app/actions/circuito*.ts), nunca al renderizar.

// La entrada del Circuito (que con un solo torneo en juego redirige a él), la
// página de torneos y las de todas las categorías: cada una muestra el estado
// del torneo y el selector con las demás, no solo sus propios datos. Y el
// Ranking y la Carrera, que cambian con cada resultado y también con el sorteo
// (salen los puntos del año anterior); sus lecturas están en cache
// (lib/data/circuito/rankingPage.ts).
export function revalidateTournamentPages() {
  revalidatePath("/circuito-del-parque")
  revalidatePath("/circuito-del-parque/torneos")
  revalidatePath("/circuito-del-parque/torneos/[edition]/[categoria]", "page")
  revalidatePath("/circuito-del-parque/ranking")
  // Las inscripciones abiertas y el formulario de cada torneo.
  revalidatePath("/circuito-del-parque/inscripcion")
  revalidatePath("/circuito-del-parque/inscripcion/[edition]", "page")
  // La clasificación provisoria del Final Master lee la Carrera y las
  // categorías jugadas en el año con su propia entrada de cache.
  revalidatePath("/circuito-del-parque/final-master")
  revalidatePlayerProfiles()
}

// Páginas que muestran los inscriptos, el cuadro o los puntos de una categoría.
export function revalidateCategory(editionSlug: string, categorySlug: string) {
  revalidatePath(`/panel-circuito/mensual/${editionSlug}/${categorySlug}`)
  revalidatePath(`/circuito-del-parque/torneos/${editionSlug}/${categorySlug}`)
  revalidatePath(`/circuito-del-parque/torneos/${editionSlug}`)
  revalidateTournamentPages()
  revalidatePath("/")
}

/**
 * Cualquier cambio en un americano: cambian la página de la temporada, la suya y su
 * formulario, y la franja que anuncia las inscripciones abiertas. Además, sus puntos cuentan en el Ranking, la Carrera y la
 * clasificación provisoria del Final Master, y la landing de cada torneo dice cuántas
 * categorías tiene el Ranking.
 */
export function revalidateAmericanos() {
  revalidatePath("/panel-circuito/americanos")
  revalidatePath("/panel-circuito/americanos/[id]", "page")
  revalidatePath("/circuito-del-parque/americanos")
  revalidatePath("/circuito-del-parque/americanos/[slug]", "page")
  revalidatePath("/circuito-del-parque/inscripcion/americano/[slug]", "page")
  revalidatePath("/circuito-del-parque/torneos/[edition]", "page")
  revalidateTournamentPages()
}

/**
 * Abrir o cerrar la inscripción de un torneo, o cambiar su fecha: la anuncia la
 * franja de la landing de cualquier torneo en juego, no solo la del que cambió.
 */
export function revalidateRegistration(editionSlug: string) {
  revalidatePath(`/panel-circuito/mensual/${editionSlug}`)
  revalidatePath("/circuito-del-parque/torneos/[edition]", "page")
  revalidateTournamentPages()
}

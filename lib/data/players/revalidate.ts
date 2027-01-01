import { revalidatePath } from "next/cache"
import { profilesEnabled } from "@/lib/players/profiles/enabled"

// Solo se llaman desde las actions, nunca al renderizar.

/** Los perfiles y los cara a cara, después de cualquier cambio en un torneo. Apagados no hace nada. */
export function revalidatePlayerProfiles() {
  // Como layout alcanza a todas las páginas de /jugadores y a las lecturas que guardaron.
  if (profilesEnabled()) revalidatePath("/jugadores", "layout")
}

/** Las páginas de la Liga y los perfiles de quienes la jugaron. */
export function revalidateLigaPages() {
  revalidatePath("/ligas-invierno-verano", "layout")
  revalidatePlayerProfiles()
}

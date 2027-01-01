import { revalidatePath } from "next/cache"
import { profilesEnabled } from "@/lib/players/profiles/enabled"

// Solo se llaman desde las actions, nunca al renderizar.

/** Los perfiles, después de cualquier cambio en un torneo. Apagados no hace nada. */
export function revalidatePlayerProfiles() {
  if (profilesEnabled()) revalidatePath("/jugadores/[slug]", "page")
}

/** Las páginas de la Liga y los perfiles de quienes la jugaron. */
export function revalidateLigaPages() {
  revalidatePath("/ligas-invierno-verano", "layout")
  revalidatePlayerProfiles()
}

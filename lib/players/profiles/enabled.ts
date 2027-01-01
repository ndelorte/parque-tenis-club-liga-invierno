import { getFixtureScenario } from "@/lib/fixtures/mode"

// Interruptor de los perfiles de jugador: el único lugar donde se prenden (J8). Apagados,
// /jugadores/* da 404, ningún nombre enlaza a un perfil y nada de eso llega a otra página.
//
// Están apagados porque faltan revisar los datos (corrida 13.1): partidos por W.O. sin marcar,
// jugadores repetidos o sin vincular y partidos incompletos. Con esos huecos, el récord y el
// historial de una persona saldrían mal con su nombre (D13, J7). Se prenden cuando Nico los haya
// revisado y diga que se publican: alcanza con poner `true`. Antes, ver product/operacion.md,
// "Perfil de jugador".
export const PROFILES_PUBLISHED: boolean = false

/** Solo servidor. También prende con los datos de ejemplo "perfiles", que en Vercel no existen. */
export function profilesEnabled(): boolean {
  return PROFILES_PUBLISHED || getFixtureScenario() === "perfiles"
}

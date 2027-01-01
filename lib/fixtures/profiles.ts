import type { CircuitoMatchRow, CircuitoParticipantRow } from "@/lib/data/circuito/types"
import type { IdFactory } from "./ids"
import type { FixtureRow } from "./memoryClient"

// Lo que le suma el escenario "perfiles" a un torneo en juego: una Liga y una edición de
// Interparque terminadas, y personas en cada estado del perfil. Las direcciones:
//
//   /jugadores/ejemplo-aguaribay-ciro    todas las competencias, títulos y finales
//   /jugadores/ejemplo-arrayan-jacinta   más de 300 partidos
//   /jugadores/ejemplo-nuevo             pocos partidos, sin títulos ni finales
//   /jugadores/ejemplo-sin-partidos      vacío
//   /jugadores/ejemplo-taruma-lisandro   ocultó el récord y los títulos
//   /jugadores/ejemplo-nombre-largo
//   /jugadores/ejemplo-ficha-unida       lleva al primero
//
// Y los cara a cara (/jugadores/<uno>/vs/<otro>, sin el "ejemplo-"):
//
//   aguaribay-ciro/vs/nombre-largo       cruces en single y en dobles, nombres largos
//   aguaribay-ciro/vs/nuevo              iguales
//   nombre-largo/vs/mburucuya-ulises     un solo cruce
//   aguaribay-ciro/vs/sin-partidos       primer cruce
//   arrayan-jacinta/vs/nire-ramona       muchos cruces

interface Person {
  id: string
  slug: string
}

interface CircuitoRows {
  participants: readonly CircuitoParticipantRow[]
  matches: readonly CircuitoMatchRow[]
}

/**
 * El último partido de eliminación de esa persona en un torneo terminado pasa a ser por retiro, en el
 * tercer set. El ganador no cambia, así que tampoco el cuadro ni los puntos.
 */
function addRetirement(playerId: string, { participants, matches }: CircuitoRows) {
  const own = new Set(participants.filter((p) => p.player_id === playerId || p.player_2_id === playerId).map((p) => p.id))
  const match = matches.findLast(
    (m) => m.status === "played" && !m.zone && !m.scheduled_date && [m.participant_a_id, m.participant_b_id].some((id) => id && own.has(id)),
  )
  if (!match) return
  match.is_retirement = true
  match.score = match.winner_id === match.participant_a_id ? "6-4 3-6 3-1" : "4-6 6-3 1-3"
}

export function buildProfileExamples(people: readonly Person[], year: number, nextId: IdFactory, circuito: CircuitoRows) {
  const last = year - 1
  const created_at = `${last}-01-01T12:00:00.000Z`
  const stamp = { created_at, updated_at: created_at }
  const idOf = (slug: string) => people.find((p) => p.slug === `ejemplo-${slug}`)!.id
  const player = (slug: string, last_name: string, first_name: string) => ({
    id: nextId("players"), first_name, last_name, display_name: `${last_name} ${first_name}`, slug: `ejemplo-${slug}`, active: true, ...stamp,
  })
  const fresh = player("nuevo", "Molle", "Tobías")
  const empty = player("sin-partidos", "Palo Borracho", "Amparo")
  const long = player("nombre-largo", "Aguaribay Monteagudo", "María de los Ángeles")
  const merged = { ...player("ficha-unida", "Aguaribay", "Ciro B"), active: false }
  const [ciro, lisandro, evaristo, ulises] = ["aguaribay-ciro", "taruma-lisandro", "anacahuita-evaristo", "mburucuya-ulises"].map(idOf)
  addRetirement(ciro, circuito)

  // ── Liga ──
  const tournament = {
    id: nextId("tournaments"), name: `Liga Invierno ${last}`, slug: `ejemplo-liga-invierno-${last}`, season: last, status: "finished",
    description: null, start_date: `${last}-07-01`, end_date: `${last}-09-30`, registration_open: false, registration_deadline: null,
    registration_min_players: null, registration_max_players: null, ...stamp,
  }
  const category = {
    id: nextId("categories"), tournament_id: tournament.id, name: "Mixto B", slug: "mixto-b", phase_format: "semifinals",
    regular_phase_type: "round_robin", teams_count: 3, direct_semifinalists_count: null, quarterfinals_enabled: false, sort_order: 1,
    manual_champion_name: null, manual_runner_up_name: null, manual_third_place_name: null, ...stamp,
  }
  const teams = ["Los Talas", "Los Ceibos", "Los Molles"].map((name) => ({
    id: nextId("teams"), category_id: category.id, name, slug: name.toLowerCase().replace(" ", "-"), captain_name: null, notes: null, active: true, ...stamp,
  }))
  const pairs = [[ciro, lisandro], [long.id, evaristo], [fresh.id, ulises]]
  const team_players = teams.flatMap((team, i) =>
    pairs[i].map((player_id) => ({ id: nextId("team_players"), team_id: team.id, player_id, is_captain: false, active: true, ...stamp })),
  )
  const rounds: FixtureRow[] = []
  const series: FixtureRow[] = []
  const court_matches: FixtureRow[] = []
  const addSeries = (name: string, phase: string, day: string, home: number, away: number, scores: { score: string; walkover?: boolean }[]) => {
    const round = { id: nextId("rounds"), category_id: category.id, phase, round_number: rounds.length + 1, name, scheduled_date: day, status: "completed", ...stamp }
    const row = {
      id: nextId("series"), round_id: round.id, category_id: category.id, home_team_id: teams[home].id, away_team_id: teams[away].id,
      scheduled_date: day, scheduled_time: null, original_scheduled_date: null, original_scheduled_time: null, rescheduled_reason: null,
      status: "completed", is_general_walkover: false, walkover_winner_team_id: null, winner_team_id: teams[home].id,
      home_courts_won: 2, away_courts_won: 1, notes: null, ...stamp,
    }
    rounds.push(round)
    series.push(row)
    scores.forEach(({ score, walkover }, i) =>
      court_matches.push({
        id: nextId("court_matches"), series_id: row.id, court_number: i + 1, home_player_1_id: pairs[home][0], home_player_2_id: pairs[home][1],
        away_player_1_id: pairs[away][0], away_player_2_id: pairs[away][1], score, winner_team_id: teams[home].id, is_court_walkover: !!walkover, ...stamp,
      }),
    )
  }
  addSeries("Fecha 1", "regular", `${last}-08-08`, 0, 1, [{ score: "6-3 6-4" }])
  addSeries("Fecha 2", "regular", `${last}-08-15`, 1, 2, [{ score: "4-6 6-3 7-6" }, { score: "6-0 6-0", walkover: true }])
  addSeries("Semifinal", "semifinal", `${last}-09-12`, 0, 2, [{ score: "6-1 7-5" }])
  addSeries("Final", "final", `${last}-09-19`, 1, 0, [{ score: "6-4 3-6 7-6" }])

  // ── Interparque ──
  const edition = { id: nextId("interparque_editions"), number: 1, start_date: `${last}-10-04`, sundays_count: 6, ...stamp }
  const members = [
    { player_id: ciro, first_name: "Ciro", last_name: "Aguaribay", is_champion: true },
    { player_id: long.id, first_name: "María de los Ángeles", last_name: "Aguaribay Monteagudo", is_champion: false },
    { player_id: fresh.id, first_name: "Tobías", last_name: "Molle", is_champion: false },
    { player_id: null, first_name: "Invitado", last_name: "Sin Ficha", is_champion: false },
  ].map((m) => ({ id: nextId("interparque_players"), edition_id: edition.id, active: true, ...m, ...stamp }))
  const interparque = ([
    [0, 1, `${last}-10-04`, "6-4 3-6 10-8", false],
    [0, 3, `${last}-10-11`, "6-2 6-2", false],
    [2, 0, null, "6-4 7-5", false],
    [1, 2, `${last}-10-18`, "7-5 6-7 10-4", false],
    [0, 2, `${last}-10-25`, "6-0 6-0", true], // por W.O.: no figura
  ] as const).map(([winner, loser, match_date, score, is_walkover]) => ({
    id: nextId("interparque_matches"), edition_id: edition.id, player_a_id: members[winner].id, player_b_id: members[loser].id, match_date, score,
    status: "completed", winner_player_id: members[winner].id, is_walkover, games_a: 12, games_b: 6, points_a: 15, points_b: 6, notes: null, ...stamp,
  }))

  return {
    people: [fresh, empty, long, merged],
    tables: {
      player_redirects: [{ old_player_id: merged.id, new_player_id: ciro, old_slug: merged.slug, created_at }],
      player_profile_visibility: [{ player_id: lisandro, show_record: false, show_titles: false, updated_at: created_at }],
      tournaments: [tournament], categories: [category], teams, team_players, rounds, series, court_matches,
      interparque_editions: [edition], interparque_players: members, interparque_matches: interparque,
    } as Record<string, FixtureRow[]>,
  }
}

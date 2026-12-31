// La migración 031 agrega la fecha de cierre de la inscripción, el vínculo entre una
// inscripción confirmada y el inscripto, y los jugadores fuera de una Carrera. Se
// corre a mano: sin ella las lecturas siguen andando y lo que la necesita avisa.
// Lo mismo la 028 con el interruptor de la inscripción.

export const MIGRATION_028_MESSAGE = "Falta correr la migración 028 en Supabase para abrir y cerrar la inscripción."
export const MIGRATION_031_DATE_MESSAGE = "Falta correr la migración 031 en Supabase para guardar la fecha de cierre."
export const MIGRATION_031_RACE_MESSAGE = "Falta correr la migración 031 en Supabase para sacar a alguien de la Carrera."

// La 032 guarda el Ranking con el que se sorteó cada categoría. Sin ella se sortea igual.
export const MIGRATION_032_MESSAGE =
  "Falta correr la migración 032 en Supabase para recordar el Ranking de cada sorteo. Hasta entonces, al rehacer un cuadro se usa el Ranking de ese momento."

// La 033 guarda a quién eligió el organizador en un empate de zona.
export const MIGRATION_033_MESSAGE =
  "Falta correr la migración 033 en Supabase para guardar quién pasa cuando hay un empate de zona. Hasta entonces, el empate queda a definir."

// La 034 agrega la lista de sedes y la sede de cada partido. Sin ella se cargan día y hora.
export const MIGRATION_034_MESSAGE =
  "Falta correr la migración 034 en Supabase para elegir la sede. Hasta entonces se cargan el día y la hora, y todos los partidos figuran en Parque Tenis."

// La 035 crea los americanos. Sin ella no hay ninguno y los rankings salen como antes.
export const MIGRATION_035_MESSAGE = "Falta correr la migración 035 en Supabase para cargar los americanos."

// La 036 guarda las fichas de una inscripción a un americano y el ganador del Aniversario.
export const MIGRATION_036_MESSAGE =
  "Falta correr la migración 036 en Supabase para confirmar inscripciones de los americanos y guardar el equipo ganador del Aniversario."

// La 038 crea el libro y las reglas de Parque Coin. Sin ella no hay movimientos ni reglas.
export const MIGRATION_038_MESSAGE = "Falta correr la migración 038 en Supabase para usar Parque Coin."

// La 039 agrega la marca de W.O. de Interparque y guarda si Parque Coin empezó.
export const MIGRATION_039_MESSAGE = "Falta correr la migración 039 en Supabase para empezar a acreditar Parque Coin."
export const MIGRATION_039_WALKOVER_MESSAGE =
  "El resultado se guardó, pero la marca de W.O. no: falta correr la migración 039 en Supabase. Cuando esté, volvé a marcarlo."

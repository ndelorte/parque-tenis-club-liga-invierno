// Historial por jugador: tipos normalizados (product/historial-jugador.md).
// Pura: sin Supabase ni "server-only".

export type Competencia = "liga" | "circuito" | "mid-master" | "final-master" | "interparque"
export type Modalidad = "single" | "dobles"
export type Cuadro = "principal" | "repechaje"

export type TipoInstancia =
  | "final"
  | "semifinal"
  | "cuartos"
  | "octavos"
  | "eliminatoria" // ronda eliminatoria anterior a octavos
  | "tercer_puesto"
  | "puesto" // partido por puesto (Liga)
  | "zona" // fase de grupos / todos contra todos
  | "fecha" // fase regular (Liga e Interparque)
  | "sin_determinar"

export interface Instancia {
  tipo: TipoInstancia
  etiqueta: string
  // Para ordenar y comparar: cuanto más alto, más avanzada. 0 = sin determinar.
  avance: number
}

// `dia`: valor "YYYY-MM-DD". `mes`: "YYYY-MM". `anio`: "YYYY" (partidos sin
// fecha cargada en competencias que sí fechan por partido). `orden`: día de
// referencia "YYYY-MM-DD" de un partido sin fecha; solo para ordenar, no se muestra.
export interface Fecha {
  valor: string
  precision: "dia" | "mes" | "anio"
  orden?: string
}

export interface Torneo {
  id: string
  nombre: string
  anio: number
}

export interface Categoria {
  id: string
  nombre: string
}

export interface Jugador {
  playerId: string | null // null: sin ficha vinculada
  nombre: string
}

export interface Contexto {
  competencia: Competencia
  modalidad: Modalidad
  torneo: Torneo
  categoria: Categoria | null // Interparque no tiene categorías
  cuadro: Cuadro
  instancia: Instancia
  fecha: Fecha
}

// Desempate dentro de la misma fecha, torneo, categoría, cuadro e instancia:
// número de ronda y posición tal como vienen de la fuente; null si no hay.
export interface Secuencia {
  ronda: number | null // mayor = más reciente
  posicion: number | null // lugar dentro de la ronda; no es cronológico
}

export interface Partido extends Contexto {
  id: string // "<competencia>:<id de la fila>"
  ladoPropio: Jugador[] // el jugador y, en dobles, su compañero
  ladoRival: Jugador[]
  // Convención única: el marcador va como lo muestra el sitio, que no es igual
  // en todas las competencias. Circuito e Interparque: desde el lado del
  // ganador. Liga: local – visitante. Mid y Final Master: participante 1 –
  // participante 2. No asumir que el primer número es del jugador: lo dice
  // `posicionEnMarcador`. "" si no hay marcador.
  marcador: string
  posicionEnMarcador: 1 | 2 // cuál número de cada set es del lado propio
  secuencia: Secuencia
  resultado: "ganado" | "perdido"
  esWO: boolean // los WO no salen de los adaptadores (R5): siempre false
  marcadorIncompleto: boolean
  // Terminó por retiro: cuenta igual y se muestra "Ret." (J2). Solo el Circuito guarda la marca.
  conRetiro?: boolean
}

// Título o final. Sale aparte de los partidos porque una final por WO cuenta
// aunque el partido no figure en el historial (R9).
export interface Logro {
  // `subcampeon`: segundo de un todos contra todos sin final (5 inscriptos, J2).
  tipo: "campeon" | "finalista" | "subcampeon" | "campeon_repechaje"
  competencia: Competencia
  modalidad: Modalidad
  torneo: Torneo
  categoria: Categoria | null
  fecha: Fecha
  porEquipo: boolean // título de equipo (Liga)
}

export interface HistorialJugador {
  partidos: Partido[]
  logros: Logro[]
  // Instancias a las que llegó (incluye las de partidos por WO): de acá sale
  // la mejor ronda.
  rondas: Contexto[]
}

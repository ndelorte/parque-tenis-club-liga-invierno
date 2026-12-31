// Texto de /circuito-del-parque/reglamento. Es el único lugar donde se edita: la
// página solo lo dibuja. Resume product/reglas-circuito-del-parque.md (arriba de
// cada sección está anotado de qué parte sale) y lo aprueba el dueño. No agregar
// reglas que ese documento no tenga ni lo que siga abierto en
// product/open-questions.md. Las tablas se comparan con las constantes del
// código en __tests__/reglamento.test.ts.

export interface ReglamentoRule {
  term: string
  text: string
}

export interface ReglamentoTable {
  caption: string // solo para lector de pantalla
  columns: string[]
  rows: string[][] // la primera celda es el encabezado de la fila
}

export interface ReglamentoSection {
  id: string // ancla del índice
  title: string
  table?: ReglamentoTable
  rules: ReglamentoRule[]
}

export const REGLAMENTO_INTRO = "Lo más importante del reglamento del Circuito para la temporada 2027."

export const REGLAMENTO: readonly ReglamentoSection[] = [
  {
    // "Categorías 2027 (18)". Sin el mínimo de inscriptos, por pedido del dueño (2026-12-30)
    id: "categorias",
    title: "Categorías",
    table: {
      caption: "Categorías 2027: niveles de cada modalidad",
      columns: ["Modalidad", "Niveles"],
      rows: [
        ["Single Caballeros", "Primera, Intermedia, Segunda, Tercera"],
        ["Single Caballeros +50", "Primera, Segunda"],
        ["Single Damas", "Primera, Intermedia, Segunda"],
        ["Doble Caballeros", "Primera, Intermedia, Segunda"],
        ["Doble Damas", "Primera, Intermedia, Segunda"],
        ["Doble Mixto", "Primera, Intermedia, Segunda"],
      ],
    },
    rules: [],
  },
  {
    // "Calendario 2027"
    id: "calendario",
    title: "Calendario",
    table: {
      caption: "Calendario 2027: torneos de cada mes",
      columns: ["Mes", "Torneo"],
      rows: [
        ["Enero", "Australia Open (Grand Slam)"],
        ["Febrero", "Argentina Open"],
        ["Marzo", "Miami Open"],
        ["Abril", "Monte Carlo"],
        ["Mayo", "Roland Garros (Grand Slam)"],
        ["Junio", "Halle Open"],
        ["Julio", "Mid Master y Wimbledon (Grand Slam)"],
        ["Agosto", "Cincinnati Open"],
        ["Septiembre", "US Open (Grand Slam)"],
        ["Octubre", "China Open"],
        ["Noviembre", "Paris Open"],
        ["Diciembre", "Belgrado Open y Final Master"],
      ],
    },
    rules: [{ term: "Grand Slam", text: "Dan puntos dobles." }],
  },
  {
    // "Formato del torneo según cantidad de inscriptos" y "Zonas y resultados"
    id: "formato",
    title: "Formato",
    table: {
      caption: "Formato de los torneos mensuales según los inscriptos en la categoría",
      columns: ["Inscriptos", "Cómo se juega"],
      rows: [
        ["4", "Una zona, todos contra todos. Los dos primeros juegan la final."],
        [
          "5",
          "Una zona, todos contra todos, sin final: el campeón es el primero de la tabla y el segundo es el subcampeón.",
        ],
        [
          "6 o 7",
          "Dos zonas. Los dos primeros de cada una pasan a semifinales, y los ganadores juegan la final. No hay partido por el tercer puesto.",
        ],
        ["8 o más", "Eliminación simple, con repechaje."],
      ],
    },
    rules: [
      {
        term: "Posiciones de zona",
        text: "Se ordenan por partidos ganados, después por diferencia de sets y después por diferencia de games. Un súper tie-break cuenta como un set 7-6.",
      },
    ],
  },
  {
    // "Repechaje"
    id: "repechaje",
    title: "Repechaje",
    rules: [
      {
        term: "Quiénes lo juegan",
        text: "En las categorías de 8 inscriptos o más, quienes pierden su primer partido, también si pasaron la primera ronda sin jugar.",
      },
      {
        term: "Cómo se juega",
        text: "Es un cuadro aparte, de eliminación directa. Quien lo gana no vuelve al cuadro principal.",
      },
      { term: "Puntos", text: "No da puntos." },
    ],
  },
  {
    // "Formato de partido" y "Zonas y resultados"
    id: "partidos",
    title: "Partidos",
    rules: [
      { term: "Sets", text: "Al mejor de 3. Un set se gana con 6 games y dos de diferencia, 7-5 o 7-6." },
      {
        term: "Tercer set",
        text: "Es un súper tie-break a 10 puntos, con dos de diferencia. En la final de cada categoría, el tercer set se juega completo.",
      },
      {
        term: "W.O.",
        text: "Cuenta como 6-0 6-0. Quien lo gana en su primer partido empieza a sumar cuando juega uno; al terminar, recibe los puntos de la ronda a la que llegó. Quien no se presenta a su primer partido no suma puntos; en las zonas, alcanza con jugar uno. Tampoco quien no jugó ningún partido.",
      },
    ],
  },
  {
    // "Seeding" y "Ranking y Carrera"
    id: "preclasificados",
    title: "Preclasificados",
    rules: [
      {
        term: "Quiénes son",
        text: "Los define el Ranking de la categoría. Si nadie tiene puntos en los últimos 12 meses, los elige el organizador.",
      },
      { term: "En dobles", text: "La pareja toma la posición de su jugador mejor ubicado en el Ranking." },
      {
        term: "En el cuadro",
        text: "Se reparten para que los mejores se crucen lo más tarde posible. Si faltan jugadores para completar el cuadro, los mejores preclasificados pasan la primera ronda sin jugar.",
      },
    ],
  },
  {
    // "Puntos y ranking"; el torneo en juego, de "Ranking y Carrera"; "Americanos"
    id: "puntos",
    title: "Puntos",
    table: {
      caption: "Puntos por instancia en un torneo normal y en un Grand Slam",
      columns: ["Instancia", "Normal", "Grand Slam"],
      rows: [
        ["Campeón", "1000", "2000"],
        ["Subcampeón", "650", "1300"],
        ["Semifinal", "400", "800"],
        ["Cuartos", "200", "400"],
        ["Octavos", "100", "200"],
        ["16avos o más", "50", "100"],
      ],
    },
    rules: [
      {
        term: "En las zonas",
        text: "Quienes no pasan de la zona suman los puntos de 16avos. Con 5 inscriptos, los suman el tercero, el cuarto y el quinto.",
      },
      {
        term: "Torneo en juego",
        text: "En los cuadros de eliminación, un jugador empieza a sumar cuando juega su primer partido. Quien juega la primera ronda suma los puntos de esa ronda si pierde y los de la segunda si gana, y así con cada partido que gana. Quien pasa la primera ronda sin jugar y pierde su primer partido suma los de la ronda a la que llegó. En las zonas se suma desde las semifinales o la final; con 5 inscriptos, al terminar.",
      },
      {
        term: "Americanos",
        text: "El campeón suma 250; el subcampeón, 160; semifinal, 100; cuartos, 50; octavos, 25, y participar, 10. En dobles y mixto los puntos van a cada jugador. En cada categoría cuentan los 3 mejores. El Americano Aniversario no suma puntos.",
      },
    ],
  },
  {
    // "Ranking y Carrera" y "Acumulado anual"
    id: "ranking-y-carrera",
    title: "Ranking y Carrera",
    rules: [
      {
        term: "Ranking",
        text: "Suma los puntos de los últimos 12 meses. Los del año anterior salen cuando empieza el torneo del mismo mes, con el cuadro sorteado. Si ese torneo o esa categoría no se juega, salen al cumplirse los 12 meses.",
      },
      {
        term: "Carrera",
        text: "Suma los puntos desde enero y arranca de cero cada año. Cuentan todos los torneos mensuales jugados, sin descartar los peores resultados, y no hay un mínimo de torneos.",
      },
      {
        term: "Empate en puntos",
        text: "Queda arriba quien jugó menos torneos y, si sigue el empate, quien ganó más torneos. Los americanos no cuentan como torneos: quien solo tiene puntos de americanos va después de quienes jugaron alguno. En el Ranking, si todavía están iguales, comparten el puesto.",
      },
      {
        term: "+50",
        text: "Los puntos de Caballeros +50 de 2026 cuentan en +50 Primera hasta que salen del Ranking. +50 Segunda y las categorías nuevas arrancan de cero.",
      },
    ],
  },
  {
    // "Clasificación a los Master" y "Mid Master y Final Master"
    id: "masters",
    title: "Mid Master y Final Master",
    rules: [
      {
        term: "Quiénes clasifican",
        text: "Los 8 primeros de la Carrera en cada categoría que se haya jugado en el año. La Carrera suma hasta el último torneo terminado antes de cada Master.",
      },
      { term: "En dobles", text: "Clasifican los 8 primeros jugadores y cada uno elige su pareja. Si los dos de una pareja están entre los 8, se convoca al siguiente de la Carrera, hasta completar 8 parejas." },
      { term: "Reemplazos", text: "Si un clasificado no puede jugar, el organizador convoca al siguiente de la Carrera." },
      {
        term: "Empate en el corte",
        text: "Si hay empate en puntos, torneos jugados y torneos ganados, lo define el organizador.",
      },
      {
        term: "Final Master",
        text: "Dos zonas, todos contra todos. El primero de cada zona juega la semifinal con el segundo de la otra, y los ganadores juegan la final.",
      },
      { term: "Puntos", text: "Ninguno de los dos da puntos para el Ranking ni para la Carrera." },
    ],
  },
]

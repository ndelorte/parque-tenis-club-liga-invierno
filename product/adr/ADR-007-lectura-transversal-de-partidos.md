# ADR-007: Lectura transversal de partidos por jugador (`lib/players/history`)

Status: Aceptado (2026-12-23)

## Contexto

El perfil de jugador necesita todos los partidos de una persona en Liga, Circuito mensual,
Mid Master, Final Master e Interparque, filtrables por modalidad y competencia (D1, D2), con
récord y cara a cara por persona (D3, D4). Hoy cada módulo guarda sus partidos en un esquema
propio, y ese aislamiento es intencional
([ADR-002](./ADR-002-mid-master-modulo-aislado.md), [ADR-005](./ADR-005-prefijo-tablas-circuito.md),
[ADR-006](./ADR-006-interparque-modulo-aislado.md)).

Todavía no está implementado (ver `plan-circuito-2027.md`, Etapa 2).

## Decisión

1. **Una capa de solo lectura, `lib/players/history`**, con un tipo único de partido y **un
   adaptador por módulo** (Circuito mensual, especiales, Liga, Interparque).
2. **Los módulos siguen aislados para escribir**: cada uno mantiene sus tablas, su data layer y
   sus reglas. Esta capa no escribe nada.
3. Competencia y modalidad son campos obligatorios del tipo único (D1).
4. Las reglas del perfil se aplican en esta capa y en cálculos puros sobre ella, según
   `reglas-perfil-jugador.md`: los WO se excluyen (D6), el repechaje cuenta y se etiqueta (D5), el
   Circuito muestra mes y año (D11).

No se unifican las tablas de partidos.

**Nota (2026-12-29):** D47 reemplaza a D11: el Circuito va a cargar día, hora y sede por partido. El adaptador del
Circuito sigue mostrando mes y año hasta que eso se implemente. El resto de este ADR no cambia.

## Consecuencias

- Es la única excepción de lectura al aislamiento: no habilita que un módulo importe lógica
  deportiva de otro ni que comparta escrituras.
- Un cambio de esquema o de formato de marcador en un módulo obliga a revisar su adaptador.
- No calcular récord o cara a cara consultando directamente las tablas de un módulo desde la UI:
  pasa por esta capa, o las exclusiones (WO) se pierden.

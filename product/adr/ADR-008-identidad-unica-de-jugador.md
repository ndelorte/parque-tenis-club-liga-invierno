# ADR-008: Identidad única de jugador (Interparque y Mid Master vinculados a `players`)

Status: Aceptado (2026-12-23)

## Contexto

El historial del perfil incluye Interparque (D1) y Mid Master (D2). Interparque tiene jugadores
propios sin vínculo con `players` (ADR-006) y los participantes de Mid Master están guardados como
texto. Además, `players` no garantiza una ficha por persona, no tiene una dirección estable por
jugador y, al unir fichas, el id viejo queda muerto.

Todavía no está implementado (ver `plan-circuito-2027.md`, Etapa 1).

## Decisión

1. **`players` es la ficha única de cada persona.** `interparque_players` se vincula a `players`
   (D1) y los participantes de Mid Master también (D2). Las columnas `player_id` / `player_2_id` de
   `mid_master_participants` ya existen (migración 018, Final Master): para Mid Master hay que
   completarlas.
2. **`players.slug` único** para la dirección pública de cada jugador.
3. **Redirección de fichas unidas**: al unir dos fichas, la dirección de la ficha que desaparece
   lleva a la que queda. La unión mueve también el DNI y el vínculo de inscripción de Liga.
4. El vínculo del histórico se hace con scripts que simulan por defecto; los casos dudosos los
   resuelve el dueño.

### Qué reemplaza

- **[ADR-006](./ADR-006-interparque-modulo-aislado.md)**: reemplaza la decisión 2 ("jugadores
  propios, no compartidos") en lo referido a la identidad, y la consecuencia de las "dos altas
  independientes" como dos personas sin relación. `interparque_players` sigue existiendo (una fila
  por persona y edición) y el selector del panel de Interparque sigue mostrando solo jugadores de
  Interparque. El resto del aislamiento no cambia.
- **[ADR-002](./ADR-002-mid-master-modulo-aislado.md)**: modifica en parte "los jugadores sí se
  comparten": el vínculo de los participantes de Mid Master con `players` deja de ser opcional y se
  completa para el histórico. El aislamiento de tablas, lógica y data layer no cambia. La lectura
  transversal está en [ADR-007](./ADR-007-lectura-transversal-de-partidos.md).

## Consecuencias

- No crear fichas de `players` duplicadas al cargar Interparque o Mid Master: hay que vincular.
- No unir fichas por coincidencia de nombre sin revisión: ya hubo una unión equivocada de dos
  personas distintas.
- `players` es de lectura pública: nada de datos sensibles en esa tabla.

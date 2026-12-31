# ADR-010: Libro de Parque Coin en la web

Status: Aceptado (2026-12-23)

## Contexto

Parque Coin necesita saber quién ganó y canjeó monedas. Los pagos del club se registran en
`organizador-turnos` (otro repo y otra base). En la primera etapa solo cuentan las inscripciones y
los premios de competencia (D18), y por jugar se acredita sin verificar el pago (D22). Reglas:
`reglas-parque-coin.md`.

El libro, las reglas, el cálculo (migración 038), el panel y la acreditación automática (migración 039) están hechos; lo que ve
cada jugador, no (ver `plan-circuito-2027.md`, Etapa 6).

## Decisión

1. **El libro vive en la web**, en Supabase (D21).
2. **Libro de movimientos solo-agregar**: un error se corrige con un movimiento inverso, nunca
   editando ni borrando. El saldo se deriva de los movimientos.
3. **Reglas con vigencia**: los valores tienen fecha de vigencia y cada movimiento guarda la regla
   aplicada.
4. **Idempotencia** con clave única por jugador + motivo + referencia: el mismo hecho no acredita
   dos veces.
5. **Escritura solo por servidor**; cada jugador lee únicamente lo suyo (D9).

**Nota (2026-12-29):** el libro en la web, solo-agregar, sigue vigente (D21). Cambian los valores, el vencimiento (cada
moneda vence a los 12 meses de ganada) y el canje (D51–D56). El segundo paso del canje (D56) es la decisión nueva que
pide "Consecuencias" para integrar `organizador-turnos`: base compartida con la web y Parque Coin como medio de pago. Va
como proyecto aparte y este ADR se revisa antes de empezarlo.

**Precisiones (2026-12-31), al implementarlo:**

- **Corregir y volver a acreditar.** La clave única suma un número de revisión: jugador + motivo + referencia + revisión. Un
  resultado corregido deja la inversa exacta y, si corresponde otra cantidad, un ingreso del mismo hecho con la revisión
  siguiente. La conciliación mira qué ingreso de cada hecho sigue vigente, no si la fila existe.
- **Un hecho que se borra.** El panel de Interparque borra partidos. Si se leyeron todos, el que está en el libro y ya no existe
  se revierte; si la lectura no fue completa, no se toca.
- **Una sola cuenta del saldo**, en `lib/parque-coin/balance.ts`. La función de la base que canjea no la repite: recibe el
  saldo, cuántos movimientos se leyeron y para qué día; con el jugador bloqueado comprueba que nada de eso cambió y rechaza un
  canje mayor. Como el libro es solo-agregar, la misma cantidad de movimientos son los mismos movimientos. Se descartó
  calcularlo también en SQL: serían dos algoritmos (vencimiento, orden, correcciones) sin una prueba que garantice que dan
  igual. A cambio, la función confía en el saldo que le pasa el servidor, el único que puede ejecutarla.
- **Fichas unidas.** Unir dos fichas no toca el libro: los movimientos quedan en la ficha vieja y se leen a nombre de la
  vigente por `player_redirects` (por eso la 038 exige la 024). No hay que editar filas, no choca la clave única si las dos
  tenían la racha del mismo mes (la conciliación revierte la que sobra) y deshacer la unión sigue siendo posible: una
  corrección se anota siempre en la misma ficha que el movimiento que revierte, y la base lo exige.
- **Los valores están solo en la base.** El código tiene los conceptos, no las cantidades.
- **Lectura propia de cada jugador** (punto 5): se habilita cuando exista el vínculo entre cuenta y ficha. Hasta entonces lee
  solo el servidor.

**Precisiones (2026-12-31), acreditación automática y panel (16.2):**

- **Una sola acreditación, que concilia todo.** `creditCoins` (`lib/data/parque-coin/credit.ts`) lee todo lo jugado desde enero y el
  libro, y agrega lo que falta. No recibe qué cambió: así cubre también lo que falló antes y lo cargado por fuera del panel.
  Las acciones la llaman con `creditCoinsLater()`, después de responder. Repite hasta que no falte nada, y por eso dos a la
  vez no duplican (clave única) ni dejan un resultado viejo.
- **Lo que no se pudo leer entero no se evalúa**: nadie pierde monedas por una lectura que falló.
- **No se guarda si la última corrida falló.** La sección del panel calcula en el momento qué falta: dice la verdad también si
  la corrida nunca arrancó. Solo lee; escribe el botón.
- **El arranque es una fila** (`parque_coin_start`) que no se edita ni se borra. Sin ella no se acredita ni se canjea.
- **Una categoría sin terminar no se evalúa**, aunque ya se haya acreditado: corregir un resultado no descuenta y vuelve a sumar.
- **El reporte del club sale del mismo recorrido que el saldo** (`coinReport`): emitidas - canjeadas - vencidas - descontadas =
  disponibles. Lo que el club absorbió va aparte, porque no cambia el saldo de nadie.

**Límite conocido:** el ajuste que resta se valida contra el saldo en el servidor, sin bloqueo en la base (a diferencia del
canje). Si entre la lectura y la escritura entra un canje, el ajuste puede restar más de lo disponible: el saldo no baja de 0 y
la diferencia figura en el reporte como absorbida por el club.

## Alternativas descartadas

- **Libro en `organizador-turnos`** (junto a los pagos, con la web leyendo el saldo por API). Era la
  recomendación de la investigación cuando la moneda nacía de los pagos. Se descartó porque el
  dueño decidió que viva en la web (D21), los pagos de `organizador-turnos` no generan monedas en
  esta etapa porque el personal no anota el cliente en cada compra (D18) y la acreditación sale de
  haber jugado, que es un dato de la web (D22).
- **Unificar los dos proyectos** en una sola base y repo. Es un proyecto grande y riesgoso que no
  hace falta para lanzar, dado que la web no necesita leer pagos (D18, D22).

## Consecuencias

- No guardar un saldo editable a mano ni corregir movimientos con `update` o `delete`.
- No sumar integración con pagos de `organizador-turnos` sin una decisión nueva: si más adelante
  cuentan cuotas, alquiler o buffet (D18), hay que revisar este ADR.
- Cambiar un valor es agregar una regla con nueva vigencia, no reescribir la anterior.

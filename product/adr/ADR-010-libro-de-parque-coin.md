# ADR-010: Libro de Parque Coin en la web

Status: Aceptado (2026-12-23)

## Contexto

Parque Coin necesita saber quién ganó y canjeó monedas. Los pagos del club se registran en
`organizador-turnos` (otro repo y otra base). En la primera etapa solo cuentan las inscripciones y
los premios de competencia (D18), y por jugar se acredita sin verificar el pago (D22). Reglas:
`reglas-parque-coin.md`.

Todavía no está implementado (ver `plan-circuito-2027.md`, Etapa 6).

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

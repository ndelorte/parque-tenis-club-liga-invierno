# Reglas — Parque Coin

> Documento canónico de la moneda del club. Fuente: decisiones D14–D32 y D35 (2026-12-23) y D51–D56 (2026-12-29)
> de `investigacion-circuito-2027.md`. Las del 2026-12-29 **reemplazan** los valores, el catálogo, el canje y el
> vencimiento anteriores. **Todavía no está implementado**: el plan está en `plan-circuito-2027.md`.
>
> Cada regla cita su decisión. Lo que no está decidido vive en `open-questions.md`, no acá.

---

## Nombre y valor

- La moneda se llama **Parque Coin** (D32).
- **1 moneda = $1.000** (D51).
- Se canjea por su valor en pesos en **cualquier consumo del club**: algo de $4.000 son 4 monedas (D51).
- **No hay catálogo** de precios en monedas (D51).

## Inicio

- Arranca **en cero con el Australia Open 2027** (D52). No se acredita lo jugado antes.
- Se acredita **desde enero** aunque no se vea; el saldo se ve cuando existan las cuentas de jugador (D52).

## Cómo se gana

| Se gana por | Monedas |
|---|---|
| Inscribirse y jugar un torneo mensual, por cada categoría jugada | 2, y sube de a 1 por cada mes seguido: 2, 3, 4, 5, 6 (tope 6) |
| Campeón / finalista de un torneo mensual, a cada jugador | 25 / 10 |
| Campeón / finalista de Mid Master y Final Master | 50 / 20 |
| Americano: participar / campeón / finalista | 2 / 10 / 5 |
| Interparque: por partido ganado / campeón de la edición | 2 / 25 |

(D53)

- **Grand Slam**: mismo podio, 25 / 10. No se duplica (D53).
- **Liga: no acredita** (D53).
- **Premios de temporada**: nada en la web, ni monedas ni mención (D53).
- **No se verifica el pago** de la inscripción (D22).
- Los pagos de `organizador-turnos` (cuotas, alquiler, buffet) **no generan monedas** (D18).
- Si la final se ganó por W.O., el campeón cobra igual sus monedas de campeón (D35).

## Racha

- Es **una por jugador** y se cobra **una sola vez por mes**; cada categoría adicional de ese mes cobra 2 fijas (D54).
  Ejemplo, tercer mes seguido con single y doble: 4 + 2 = 6.
- **Sigue** si ese mes jugó de verdad al menos una categoría; **se corta** si no jugó ninguna (D54).
- Los americanos no la extienden ni la cortan (D54).

## W.O.

- Solo el W.O. en el **primer partido** de una categoría le quita las monedas de esa categoría (D55).
- Un W.O. en rondas posteriores **no quita nada** (D55).
- Nunca resta saldo (D55).

## Vencimiento

- Cada moneda **vence a los 12 meses de ganada** (D56).
- Al canjear se gastan **primero las monedas más viejas** (D56).

## Canje

En dos pasos (D56):

1. La web acredita y guarda los saldos, y **el admin descuenta a mano** en el panel.
2. Proyecto aparte, en `organizador-turnos`: base compartida con la web, Parque Coin como medio de pago con descuento
   automático, y saldo visible en "clientes".

El libro de movimientos vive en la web (D21).

## Cuentas y privacidad

- El ingreso a la cuenta es con **Google o enlace por mail**, sin contraseña (D30).
- El jugador elige su ficha y el club aprueba el vínculo en el panel (D31).
- El saldo y los movimientos son **privados** (D9).

## Decisiones reemplazadas

| Decía | Decisión | Reemplazada por |
|---|---|---|
| Canje por catálogo de premios; indumentaria, hora de cancha e inscripción; precios en monedas | D14, D20, D28 | D51 |
| Retorno objetivo del 3 % y referencia de $100 por moneda; single 12, doble 8, Interparque 4 por edición | D15, D23, D24 | D51, D53 |
| Vencimiento a los 12 meses sin actividad | D16 | D56 |
| Podio del Circuito 50 / 25 | D25 | D53 |
| Podio de la Liga 25 / 10 por jugador | D26, D29 | D53 |
| Sin monedas solo si perdió todo por W.O. | D22 (en parte) | D55 |
| Pedido de canje desde la cuenta con aprobación del club | D27 | D56 |

## Documentos relacionados

- Arquitectura: `adr/ADR-009-cuentas-de-jugador.md`, `adr/ADR-010-libro-de-parque-coin.md`.
- Perfil de jugador: `reglas-perfil-jugador.md`.
- Americanos: `reglas-circuito-del-parque.md`, "Temporada 2027".

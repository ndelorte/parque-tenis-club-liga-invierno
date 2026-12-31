# Reglas — Parque Coin

> Documento canónico de la moneda del club. Fuente: decisiones D14–D32 y D35 (2026-12-23) y D51–D56 (2026-12-29)
> de `investigacion-circuito-2027.md`. Las del 2026-12-29 **reemplazan** los valores, el catálogo, el canje y el
> vencimiento anteriores. Lo que faltaba lo respondió Nico el 2026-12-30 (M10 y M11) y el 2026-12-31 (M12).
>
> **Hecho** (16.1): el libro de movimientos, las reglas con vigencia, el cálculo de lo que corresponde, la conciliación y
> el saldo (`lib/parque-coin/`, `lib/data/parque-coin/`, migración 038). **Falta**: el panel, la acreditación automática y la
> marca de W.O. de Interparque (16.2); la página del jugador y las bases y condiciones (16.3). Hasta entonces nadie acredita
> ni se ve nada.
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
- Interparque no es un torneo mensual: cuentan los partidos con fecha desde el 2027-01-01 y los campeones de ediciones que
  terminan desde ese día (provisorio, OQ-90).

## Cómo se gana

| Se gana por | Monedas |
|---|---|
| Inscribirse y jugar un torneo mensual, por cada categoría jugada | 2, y sube de a 1 por cada mes seguido: 2, 3, 4, 5, 6 (tope 6) |
| Campeón / finalista de un torneo mensual, a cada jugador | 25 / 10 |
| Ganador del repechaje de un torneo mensual, a cada jugador | 2 |
| Jugar Mid Master o Final Master, por cada categoría | 5, sin racha |
| Campeón / finalista de Mid Master y Final Master | 50 / 20 |
| Americano: participar, por cada categoría / campeón / finalista | 2 / 10 / 5 |
| Interparque: por partido ganado / campeón de la edición | 2 / 25 |

(D53; repechaje y jugar un Master, M11)

- **El podio se suma a jugar** (M10, M11): un campeón en su primer mes cobra 2 + 25 = 27; en un Master, 55 y 25; en un
  americano, 12 y 7. El repechaje también se suma.
- **Con 5 inscriptos** no hay final: el segundo de la tabla es subcampeón y cobra como finalista.
- **El podio se cobra con la final definida.** Con un empate de zona a definir, todavía no.
- **Dos categorías en el mismo americano** dan 4 por participar (M12). El Aniversario no da monedas.

- **Grand Slam**: mismo podio, 25 / 10. No se duplica (D53).
- **Liga: no acredita** (D53).
- **Premios de temporada**: nada en la web, ni monedas ni mención (D53).
- **No se verifica el pago** de la inscripción (D22).
- Los pagos de `organizador-turnos` (cuotas, alquiler, buffet) **no generan monedas** (D18).
- Si la final se ganó por W.O., el campeón cobra igual sus monedas de campeón (D35) y el finalista las suyas (D55).

## Racha

- Es **una por jugador** y se cobra **una sola vez por mes**; cada categoría adicional de ese mes cobra 2 fijas (D54).
  Ejemplo, tercer mes seguido con single y doble: 4 + 2 = 6.
- **Sigue** si ese mes jugó de verdad al menos una categoría; **se corta** si no jugó ninguna (D54).
- Los americanos no la extienden ni la cortan (D54). Los Master tampoco (M11).
- El mes es el del torneo, no el de cada partido. Sigue de diciembre a enero, y empieza en enero de 2027: no mira 2026.
- Un mes en juego o sin terminar no la corta.

## W.O.

- Solo el W.O. en el **primer partido** de una categoría le quita las monedas de esa categoría (D55).
- Un W.O. en rondas posteriores **no quita nada** (D55).
- Nunca resta saldo (D55).
- Quien **nunca entró a la cancha** (ganó el primero por W.O. y perdió el siguiente también por W.O.) no cobra por jugar esa
  categoría ni le cuenta para la racha, igual que en el Ranking (M12).
- En una **zona** no se guarda cuál fue el primer partido: juega quien jugó al menos uno, igual que en el Ranking (S3).
- Un partido de **Interparque** ganado por W.O. no da monedas (M11). La marca para distinguirlo va en la 16.2.

## Vencimiento

- Cada moneda **vence a los 12 meses** (D56), contados desde el día en que **la web la acredita**, no desde el torneo (M12).
  Vale hasta el día en que cumple 12 meses, inclusive, en hora de Argentina; las de un 29 de febrero, hasta el 28 del año
  siguiente.
- Al canjear se gastan **primero las monedas más viejas** (D56).

## Resultado corregido

- El libro no se edita: queda la inversa de lo acreditado y, si corresponde otra cantidad, un ingreso nuevo (ADR-010).
  Un partido de Interparque borrado del panel también se revierte.
- Si el jugador ya gastó esas monedas, se descuenta **lo que todavía tenga** y el saldo queda en 0 como mínimo: nunca queda
  debiendo y el club absorbe la diferencia (M12). Se descuenta primero de ese mismo premio y después de lo más viejo; un
  ingreso posterior no la paga.

## Canje

Un canje no puede superar el saldo disponible. En dos pasos (D56):

1. La web acredita y guarda los saldos, y **el admin descuenta a mano** en el panel.
2. Proyecto aparte, en `organizador-turnos`: base compartida con la web, Parque Coin como medio de pago con descuento
   automático, y saldo visible en "clientes".

El libro de movimientos vive en la web (D21).

## Cuentas y privacidad

- El ingreso a la cuenta es con **Google o enlace por mail**, sin contraseña (D30).
- El jugador elige su ficha y el club aprueba el vínculo en el panel (D31).
- El saldo y los movimientos son **privados** (D9). Hasta que exista el vínculo entre cuenta y ficha, los lee solo el
  servidor (M12).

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

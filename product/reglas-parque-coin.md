# Reglas — Parque Coin

> Documento canónico de la moneda del club. Fuente: decisiones D14–D32 de
> `investigacion-circuito-2027.md` (2026-12-23). **Todavía no está implementado**: el plan está en
> `plan-circuito-2027.md`.
>
> Cada regla cita su decisión. Lo que no está decidido vive en `open-questions.md`, no acá.

---

## Nombre y esquema

- La moneda se llama **Parque Coin** (D32).
- Se canjea por un **catálogo de premios**, no como descuento libre sobre cualquier pago (D14).
- El retorno objetivo es del **3%** de lo pagado (D15), y se mantiene (D24).
- La referencia para fijar los precios del catálogo es de **$100 por moneda** (D24).

## Alcance de la primera etapa

- La lista original de D17 (cuotas de entrenamiento y escuela; torneos, Liga e Interparque; alquiler de cancha; premios por competencia) fue **reemplazada por D18** (D17, D18).
- En la primera etapa solo cuentan las **inscripciones** y los **premios de competencia** (D18).
- **Los pagos de `organizador-turnos` no generan monedas** (D18).
- **Cuotas, alquiler de cancha y buffet quedan afuera**, para más adelante (D18).
- El libro de monedas vive en la web (Supabase), no en `organizador-turnos` (D21).

## Acreditación por jugar

- Las monedas se acreditan cuando el jugador figura **inscripto y jugó** (D22).
- Si **perdió todo por WO**, no jugó y no recibe monedas (D22).
- **No se verifica el pago** de la inscripción (D22).
- Acreditan por participar: **torneos mensuales del Circuito, Mid Master, Final Master e Interparque** (D23).
- En **Interparque** alcanza con haber jugado al menos un partido de la edición, y se acredita **una única vez por edición** (D23).
- La **Liga no acredita** por inscripción (D23).

## Premios de competencia (podios)

- Reciben monedas el **campeón y el finalista** de cada categoría (D19).
- Circuito: campeón **50**, finalista **25**, por categoría (D25).
- Si la final se ganó por WO, el campeón cobra igual sus monedas de campeón (D35). Si cobra el finalista que no se presentó está abierto (OQ-53).
- Liga: reciben monedas los jugadores del equipo campeón y del equipo finalista (D26): **25** por jugador campeón y **10** por jugador finalista (D29).

## Valores aprobados

| Se gana por | Monedas | Decisión |
|-------------|---------|----------|
| Jugar un single (mensual o Master) | 12 | D24 |
| Jugar un doble | 8 | D24 |
| Interparque, una vez por edición | 4 | D23, D24 |
| Campeón de una categoría (Circuito) | 50 | D25 |
| Finalista (Circuito) | 25 | D25 |
| Campeón de Liga, por jugador | 25 | D29 |
| Finalista de Liga, por jugador | 10 | D29 |

## Catálogo de lanzamiento

El catálogo tiene **indumentaria del club, hora de cancha e inscripción a torneo mensual** (D20).

| Premio | Precio en monedas | Estado | Decisión |
|--------|-------------------|--------|----------|
| Hora de cancha sin luz | 100 | A confirmar | D20, D28 |
| Hora de cancha con luz | 140 | A confirmar | D20, D28 |
| Inscripción doble | 280 | A confirmar | D20, D24 |
| Inscripción single | 400 | A confirmar | D20, D24 |
| Indumentaria | Según costo, a $100 por moneda | A confirmar | D20, D24 |

- Los precios en monedas están **sujetos a confirmar los precios vigentes** en pesos (D24).
- La hora de cancha se puede canjear en **cualquier horario**; con luz cuesta más monedas (D28).

## Canje

- El jugador pide el canje **desde su cuenta** y el club lo **aprueba** (D27).
- No se puede canjear hasta que existan las cuentas de jugador; las monedas se pueden acreditar antes (D27).
- El ingreso a la cuenta es con **Google o enlace por mail**, sin contraseña (D30).
- El jugador elige su ficha y el club aprueba el vínculo en el panel (D31).

## Vencimiento

- Las monedas vencen a los **12 meses sin actividad** (D16).

## Privacidad

- El saldo y los movimientos son **privados** (D9).

## Documentos relacionados

- Arquitectura: `adr/ADR-009-cuentas-de-jugador.md`, `adr/ADR-010-libro-de-parque-coin.md`.
- Perfil de jugador: `reglas-perfil-jugador.md`.

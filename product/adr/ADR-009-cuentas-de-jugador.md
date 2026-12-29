# ADR-009: Cuentas de jugador (Supabase Auth con vínculo aprobado por el club)

Status: Aceptado (2026-12-23)

## Contexto

Hoy los únicos usuarios son admins (`app_metadata.role === "admin"`). Las cuentas de jugador hacen
falta para ver datos privados, elegir qué mostrar en el perfil (D9) y pedir canjes de Parque Coin
(D27).

Todavía no está implementado (ver `plan-circuito-2027.md`, Etapa 5).

## Decisión

1. **Supabase Auth con Google y enlace por mail**, sin contraseña (D30).
2. **Tabla de vínculo cuenta ↔ jugador con aprobación del club**: el jugador elige su ficha y el
   club aprueba en el panel (D31). Sin vínculo aprobado, la cuenta no actúa sobre ninguna ficha.
3. **Guardia propia** para las server actions de jugador, distinta de la de admin.
4. **No se usa `user_metadata` para roles ni permisos**: el propio usuario lo puede editar. El rol
   admin sigue saliendo solo de `app_metadata`, y el vínculo con la ficha, de la tabla.

## Consecuencias

- "Autenticado" deja de significar "del club": cualquiera puede registrarse. Antes de habilitar el
  login hay que verificar en producción que las migraciones 010 y 017 (escritura solo con service
  role) estén aplicadas.
- `proxy.ts` tiene que ramificar el área de jugador sin mezclarla con los `/panel-*`.
- `signOut()` tiene que usar alcance local, para no cerrar todas las sesiones del usuario.
- No leer la sesión en el header del lado del servidor: rompería el cacheo del sitio.
- Las guardias de admin no se aflojan para que pase un jugador.

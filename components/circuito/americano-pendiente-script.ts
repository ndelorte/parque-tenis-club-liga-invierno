// Corre en el HTML, antes de que cargue React. El día es el de Argentina (UTC-3, sin horario de verano).
export const HIDE_PAST_SCRIPT = `(function () {
  var today = new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10)
  document.querySelectorAll("[data-pendiente]").forEach(function (el) {
    if (el.getAttribute("data-pendiente") < today) el.hidden = true
  })
})()`

// =====================================================================
// AVISOS PUNTUALES DE PARTE DEL MAR (Google Apps Script)
// Se pega en https://script.google.com y se ejecuta una vez "instalar".
// Desde entonces Google envía el aviso cada día sobre las 11:31 y las 19:46,
// hora española (margen aproximado de 15 minutos), en invierno y en verano.
//
// El token del bot NO va aquí: se guarda en Configuración del proyecto ->
// Propiedades de la secuencia de comandos:  TELEGRAM_TOKEN y TELEGRAM_CHAT_ID
// =====================================================================

const WEB = "https://isma52489211-hue.github.io/parte-del-mar/";
const ZONA = "Europe/Madrid";

// Ejecutar una sola vez: programa los dos avisos y manda uno de prueba
function instalar() {
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger("avisoMediodia").timeBased().everyDays(1).atHour(11).nearMinute(31).inTimezone(ZONA).create();
  ScriptApp.newTrigger("avisoTarde").timeBased().everyDays(1).atHour(19).nearMinute(46).inTimezone(ZONA).create();
  enviar("prueba");
}

function avisoMediodia() { enviar("mediodía"); }
function avisoTarde() { enviar("tarde"); }

function enviar(franja) {
  const claves = PropertiesService.getScriptProperties();
  const token = claves.getProperty("TELEGRAM_TOKEN");
  const chat = claves.getProperty("TELEGRAM_CHAT_ID");
  if (!token || !chat) throw new Error("Faltan TELEGRAM_TOKEN o TELEGRAM_CHAT_ID en las propiedades de la secuencia de comandos.");

  // Usa la misma lógica y el mismo texto que la app, leídos de tu propia web
  const crearLogica = new Function(leer("logica.js") + "\nreturn crearLogica;")();
  const crearMensaje = new Function(leer("mensaje.js") + "\nreturn crearMensaje;")();
  const L = crearLogica(JSON.parse(leer("config.json")));
  const datos = JSON.parse(leer("datos.json"));
  const hoy = Utilities.formatDate(new Date(), ZONA, "yyyy-MM-dd");

  UrlFetchApp.fetch("https://api.telegram.org/bot" + token.trim() + "/sendMessage", {
    method: "post",
    contentType: "application/json",
    payload: JSON.stringify({
      chat_id: chat.trim(), text: crearMensaje(L, datos, hoy, franja),
      parse_mode: "HTML", disable_web_page_preview: true
    })
  });
}

function leer(archivo) {
  return UrlFetchApp.fetch(WEB + archivo + "?t=" + Date.now()).getContentText("UTF-8");
}

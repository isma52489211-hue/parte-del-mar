// =====================================================================
// AVISO DIARIO POR TELEGRAM
// Lee datos.json y config.json, calcula la previsión con la MISMA lógica
// que la app (logica.js) y manda un resumen al móvil.
//
// Necesita dos secretos en GitHub:
//   TELEGRAM_TOKEN   -> el que da @BotFather al crear el bot
//   TELEGRAM_CHAT_ID -> a quién enviar. Si falta, este script lo busca
//                       entre los mensajes recibidos y lo escribe en el registro.
// Para probarlo sin enviar nada:  node robot/aviso.js --prueba
// =====================================================================

const fs = require("fs");
const path = require("path");
const { crearLogica } = require("../logica.js");
const { crearMensaje } = require("../mensaje.js");

const RAIZ = path.join(__dirname, "..");
const config = JSON.parse(fs.readFileSync(path.join(RAIZ, "config.json"), "utf8"));
const datos = JSON.parse(fs.readFileSync(path.join(RAIZ, "datos.json"), "utf8"));
const L = crearLogica(config);

// Fecha de hoy en España (el robot de GitHub funciona en hora UTC)
function hoyEnEspana() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(new Date());
}

// GitHub retrasa horas las tareas programadas, así que aquí no se puede confiar en
// la hora prevista: se mira la hora real. Fuera de las horas de compra no se envía nada
// (de madrugada, "lo que compras ahora" ya no sería verdad).
// Los avisos puntuales los envía Google: ver robot/google.gs
function franjaActual() {
  const hora = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", hour: "2-digit", hourCycle: "h23" }).format(new Date()));
  if (hora >= 9 && hora < 15) return "mediodía";
  if (hora >= 15 && hora < 21) return "tarde";
  return null;
}

async function telegram(metodo, cuerpo) {
  const token = process.env.TELEGRAM_TOKEN;
  const respuesta = await fetch(`https://api.telegram.org/bot${token}/${metodo}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(cuerpo || {})
  });
  const json = await respuesta.json();
  if (!json.ok) throw new Error(`Telegram ${metodo}: ${json.description}`);
  return json.result;
}

async function main() {
  // PROGRAMACION viene vacía cuando se lanza a mano
  const franja = process.env.PROGRAMACION ? franjaActual() : "prueba";
  if (!franja) { console.log("Fuera de las horas de compra: no se envía."); return; }
  const mensaje = crearMensaje(L, datos, hoyEnEspana(), franja);

  if (process.argv.includes("--prueba")) {
    console.log(mensaje);
    return;
  }
  if (!process.env.TELEGRAM_TOKEN) {
    console.log("Falta el secreto TELEGRAM_TOKEN: no se envía nada.");
    process.exit(1);
  }

  let chatId = process.env.TELEGRAM_CHAT_ID;
  if (!chatId) {
    // Ayuda para la configuración: muestra quién ha escrito al bot
    const mensajes = await telegram("getUpdates");
    const chats = [...new Set(mensajes.map(m => (m.message || m.channel_post || {}).chat).filter(Boolean)
      .map(c => `${c.id} (${c.first_name || c.title || ""})`))];
    console.log("Falta TELEGRAM_CHAT_ID. Chats que han escrito al bot:", chats.length ? chats.join(", ") : "ninguno. Escribe cualquier cosa a tu bot y vuelve a lanzar esto.");
    process.exit(1);
  }

  await telegram("sendMessage", { chat_id: chatId, text: mensaje, parse_mode: "HTML", disable_web_page_preview: true });
  console.log("Aviso enviado.");
}

main().catch(e => { console.error(e.message); process.exit(1); });

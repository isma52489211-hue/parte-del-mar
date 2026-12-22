// =====================================================================
// TEXTO DEL AVISO DE TELEGRAM
// Lo usan robot/aviso.js (GitHub) y robot/google.gs (Google Apps Script),
// para que el aviso diga siempre lo mismo que la app.
//   L: la lógica de logica.js   datos: datos.json   hoy: "AAAA-MM-DD" en España
// =====================================================================

function crearMensaje(L, datos, hoy, franja) {
  const APP = "https://isma52489211-hue.github.io/parte-del-mar/";
  const ICONO = { verde: "🟢", amarillo: "🟡", rojo: "🔴" };

  function lineaEspecies(fecha) {
    return L.ESPECIES.map(e => {
      const o = L.ofertaEspecie(e, datos.zonas, fecha);
      return o ? `${ICONO[o.color]} ${e.nombre}: ${o.texto.toLowerCase()}` : `⚪ ${e.nombre}: sin datos`;
    });
  }

  // Especies que casi no llegarán un día (para el consejo de comprar de más)
  // Solo si empeora respecto al día anterior: lo que casi nunca llega no es noticia
  function escasas(fecha) {
    return L.ESPECIES.filter(e => {
      const o = L.ofertaEspecie(e, datos.zonas, fecha);
      const antes = L.ofertaEspecie(e, datos.zonas, L.sumarDias(fecha, -1));
      return o && antes && o.nivel === "nada" && antes.nivel !== "nada";
    }).map(e => e.nombre.toLowerCase());
  }

  function componerMensaje(franja) {
    const manana = L.sumarDias(hoy, 1);
    const pasado = L.sumarDias(hoy, 2);
    const lineas = [`<b>🌊 Parte del Mar · ${L.larga(hoy)} · aviso de ${franja}</b>`, ""];

    // Lo que se pesca hoy llega mañana al Merca: es lo que estás comprando ahora
    if (datos.fechas.includes(hoy)) {
      lineas.push(`<b>🛒 Lo que compras ahora</b> (llega ${L.larga(manana)}, pescado hoy)`);
      lineas.push(...lineaEspecies(hoy), "");
    }

    // Lo que se pesque mañana llega pasado mañana: si va a faltar, compra de más hoy
    if (datos.fechas.includes(manana)) {
      const resumen = L.ESPECIES.map(e => {
        const o = L.ofertaEspecie(e, datos.zonas, manana);
        return o ? `${ICONO[o.color]} ${e.nombre}` : `⚪ ${e.nombre}`;
      });
      lineas.push(`<b>📦 Para hacer acopio</b> (llega ${L.larga(pasado)}, pescado mañana)`, resumen.join(" · "));
      const pocas = escasas(manana);
      if (pocas.length) lineas.push(`👉 Faltará <b>${pocas.join(", ")}</b>: valora comprar de más hoy.`);
      lineas.push("");
    }

    // Vedas que empiezan o terminan en la próxima semana
    const cambios = L.cambiosDeVeda(hoy, 7);
    if (cambios.length) {
      lineas.push("<b>📅 Vedas próximos 7 días</b>");
      cambios.forEach(c => {
        const zonas = c.veda.zonas.map(id => L.ZONAS.find(z => z.id === id).nombre).join(", ");
        const que = c.veda.especie ? L.ESPECIES.find(e => e.id === c.veda.especie).nombre.toLowerCase() : L.ARTES[c.veda.arte].nombre.toLowerCase();
        lineas.push(`${c.tipo === "empieza" ? "⛔ Empieza" : "✅ Termina"} el ${L.larga(c.fecha)}: ${que} en ${zonas}`);
      });
      lineas.push("");
    }

    // Aviso si los datos son viejos (el robot de datos podría estar fallando)
    const horas = Math.round((Date.now() - new Date(datos.generado)) / 3600000);
    if (horas > 12) lineas.push(`⚠️ Datos de hace ${horas} h: el robot de datos puede estar fallando.`, "");

    lineas.push(`<a href="${APP}">Abrir la app</a> · Orientativo, no sustituye al parte oficial.`);
    return lineas.join("\n");
  }

  return componerMensaje(franja);
}

if (typeof module !== "undefined") module.exports = { crearMensaje };

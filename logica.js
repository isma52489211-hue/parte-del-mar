// =====================================================================
// LÓGICA DEL SEMÁFORO DE PARTE DEL MAR
// La usan la app (index.html, en el navegador) y el aviso de Telegram
// (robot/aviso.js, en GitHub). Así los dos dicen siempre lo mismo.
// Recibe la configuración de config.json.
// =====================================================================

function crearLogica(config) {
  const ARTES = config.artes;
  const ZONAS = config.zonas;
  const ESPECIES = config.especies;
  const VEDAS = config.vedas.lista;
  const LIMITES = config.limites;
  const CALIBRACION = config.calibracion || {};   // lo habitual de cada especie (ver "calibrar")

  const DIAS  = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
  const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  const ORDEN = { verde: 0, amarillo: 1, rojo: 2 };

  // ---------- Fechas ("AAAA-MM-DD") ----------

  function aFecha(texto) {             // a mediodía, para evitar líos de horario
    const [a, m, d] = texto.split("-").map(Number);
    return new Date(a, m - 1, d, 12);
  }

  function aTexto(fecha) {
    const m = String(fecha.getMonth() + 1).padStart(2, "0");
    const d = String(fecha.getDate()).padStart(2, "0");
    return `${fecha.getFullYear()}-${m}-${d}`;
  }

  function sumarDias(texto, n) {
    const f = aFecha(texto);
    f.setDate(f.getDate() + n);
    return aTexto(f);
  }

  function corta(texto) {              // "jue 12"
    const f = aFecha(texto);
    return `${DIAS[f.getDay()]} ${f.getDate()}`;
  }

  function larga(texto) {              // "jue 12 nov"
    const f = aFecha(texto);
    return `${DIAS[f.getDay()]} ${f.getDate()} ${MESES[f.getMonth()]}`;
  }

  // ---------- Luna ----------
  // ¿Está la fecha a 2 días o menos de la luna llena? Ciclo medio de 29,53 días
  // contado desde una luna nueva conocida (6 ene 2000, 18:14 UTC).
  function cercaDeLunaLlena(texto) {
    const CICLO = 29.530588853;
    const LUNA_NUEVA = Date.UTC(2000, 0, 6, 18, 14);
    const dias = (aFecha(texto).getTime() - LUNA_NUEVA) / 86400000;
    const edad = ((dias % CICLO) + CICLO) % CICLO;
    return Math.abs(edad - CICLO / 2) <= 2;
  }

  // ---------- Vedas ----------

  // ¿Está la veda activa en esa fecha? Admite fechas fijas y anuales ("MM-DD")
  function vedaActiva(v, texto) {
    if (v.validaHasta && texto > v.validaHasta) return false;
    if (v.desde.length === 5) {                 // anual, puede cruzar el año nuevo
      const md = texto.slice(5);
      return v.desde <= v.hasta ? (md >= v.desde && md <= v.hasta)
                                : (md >= v.desde || md <= v.hasta);
    }
    return texto >= v.desde && (v.hasta === null || texto <= v.hasta);
  }

  // Veda de todo el arte, o también de una especie si se indica
  function buscarVeda(zonaId, arte, texto, especieId) {
    return VEDAS.find(v => v.zonas.includes(zonaId) && v.arte === arte
      && (!v.especie || v.especie === especieId) && vedaActiva(v, texto));
  }

  // Vedas de una sola especie activas en una zona y un día
  function vedasDeEspecie(zonaId, texto) {
    return VEDAS.filter(v => v.especie && v.zonas.includes(zonaId) && vedaActiva(v, texto));
  }

  // Vedas que empiezan o terminan en los próximos "dias" días (para avisar)
  function cambiosDeVeda(hoy, dias) {
    const cambios = [];
    for (let i = 1; i <= dias; i++) {
      const f = sumarDias(hoy, i), antes = sumarDias(f, -1);
      VEDAS.forEach(v => {
        const ahora = vedaActiva(v, f), ayer = vedaActiva(v, antes);
        if (ahora && !ayer) cambios.push({ fecha: f, tipo: "empieza", veda: v });
        if (!ahora && ayer) cambios.push({ fecha: f, tipo: "termina", veda: v });
      });
    }
    return cambios;
  }

  // ---------- Semáforo ----------

  // Cada arte puede tener límites propios (p. ej. el arrastre aguanta más mar que el cerco)
  function colorTiempo(viento, ola, arte) {
    const LIM = Object.assign({}, LIMITES, arte && ARTES[arte].limites);
    const motivos = [];
    let color = "verde";
    const subir = (c, m) => { motivos.push(m); if (ORDEN[c] > ORDEN[color]) color = c; };

    if (viento === null || viento === undefined) subir("amarillo", "sin dato de viento");
    else if (viento >= LIM.vientoRojo) subir("rojo", "viento fuerte");
    else if (viento >= LIM.vientoAmarillo) subir("amarillo", "viento fresco");

    if (ola === null || ola === undefined) subir("amarillo", "sin dato de ola");
    else if (ola >= LIM.olaRoja) subir("rojo", "mar gruesa");
    else if (ola >= LIM.olaAmarilla) subir("amarillo", "marejada fuerte");

    return { color, motivos };
  }

  // Color de un arte en una zona y un día: tiempo + veda + luna + fin de semana
  function colorArte(zona, arte, dia, especieId) {
    const t = colorTiempo(dia.viento, dia.ola, arte);
    let color = t.color;
    const motivos = [...t.motivos];
    const subir = (c, m) => { motivos.push(m); if (ORDEN[c] > ORDEN[color]) color = c; };

    const veda = buscarVeda(zona.id, arte, dia.fecha, especieId);
    if (veda) subir("rojo", "veda: " + veda.motivo);

    if (ARTES[arte].luna && cercaDeLunaLlena(dia.fecha)) subir("amarillo", "luna llena");

    const diaSemana = aFecha(dia.fecha).getDay();   // 0 = domingo, 6 = sábado
    if (zona.espana && ARTES[arte].finDeSemana && (diaSemana === 0 || diaSemana === 6)) {
      subir("amarillo", "fin de semana");
    }

    const texto = { verde: "Sale", amarillo: "Dudoso", rojo: "No sale" }[color];
    return { color, texto, motivos };
  }

  // SEÑAL de una especie en una fecha: de 0 (nadie sale) a 1 (salen todos).
  // Es la media PONDERADA de sus zonas (verde = 1, amarillo = 0,5, rojo = 0).
  // Cada origen es [zona, arte, peso]; el peso es opcional (1 si no se pone).
  // datosPorZona = { zonaId: [días] }
  function senalEspecie(especie, datosPorZona, fecha) {
    let suma = 0, pesos = 0;
    especie.origen.forEach(([zonaId, arte, peso = 1]) => {
      const dia = (datosPorZona[zonaId] || []).find(d => d.fecha === fecha);
      if (!dia) return;                        // zona sin datos: no cuenta
      const zona = ZONAS.find(z => z.id === zonaId);
      const c = colorArte(zona, arte, dia, especie.id).color;
      suma += { verde: 1, amarillo: 0.5, rojo: 0 }[c] * peso;
      pesos += peso;
    });
    return pesos ? suma / pesos : null;
  }

  const NIVELES = [
    { nivel: "nada", texto: "Casi nada", color: "rojo" },
    { nivel: "poco", texto: "Poco",      color: "amarillo" },
    { nivel: "bien", texto: "Hay",       color: "verde" }
  ];
  const VALOR = { nada: 0, poco: 1, bien: 2 };

  // Cuánto tiene que apartarse la señal de lo normal para cambiar la previsión
  const UMBRAL_CAMBIO = 0.35;

  // Oferta prevista de una especie. Se parte de LO HABITUAL en el Merca según el
  // registro, y se sube o baja un escalón solo si el mar y las vedas están claramente
  // mejor o peor que en los días registrados. Sin registro, se usa solo la señal.
  function ofertaEspecie(especie, datosPorZona, fecha) {
    const senal = senalEspecie(especie, datosPorZona, fecha);
    if (senal === null) return null;
    const c = CALIBRACION[especie.id];
    if (!c) return Object.assign({ cambio: null }, NIVELES[senal >= 0.67 ? 2 : senal >= 0.34 ? 1 : 0]);
    const habitual = Math.round(c.media);
    const diferencia = senal - c.senal;
    const cambio = diferencia >= UMBRAL_CAMBIO ? 1 : diferencia <= -UMBRAL_CAMBIO ? -1 : 0;
    const final = Math.max(0, Math.min(2, habitual + cambio));
    return Object.assign({ cambio, habitual: NIVELES[habitual].texto }, NIVELES[final]);
  }

  // Calcula lo habitual a partir de un registro { fecha: { especieId: "bien|poco|nada" } }
  // y del historial de tiempo { fechaDePesca: { zonaId: [viento, ola] } }.
  // Solo devuelve especies con un mínimo de días apuntados.
  const MINIMO_DIAS = 5;
  function calibrar(registro, historico) {
    const calibracion = {};
    ESPECIES.forEach(especie => {
      let suma = 0, sumaSenal = 0, dias = 0;
      Object.keys(registro).forEach(llegada => {
        const v = VALOR[registro[llegada][especie.id]];
        const pesca = sumarDias(llegada, -1), tiempo = historico[pesca];
        if (v === undefined || !tiempo) return;
        const zonas = {};
        Object.keys(tiempo).forEach(z => { zonas[z] = [{ fecha: pesca, viento: tiempo[z][0], ola: tiempo[z][1] }]; });
        const senal = senalEspecie(especie, zonas, pesca);
        if (senal === null) return;
        suma += v; sumaSenal += senal; dias++;
      });
      if (dias >= MINIMO_DIAS) calibracion[especie.id] = {
        media: Math.round(100 * suma / dias) / 100, senal: Math.round(100 * sumaSenal / dias) / 100, dias
      };
    });
    return calibracion;
  }

  return {
    ARTES, ZONAS, ESPECIES, VEDAS, LIMITES,
    aFecha, aTexto, sumarDias, corta, larga,
    cercaDeLunaLlena, vedaActiva, buscarVeda, vedasDeEspecie, cambiosDeVeda,
    colorTiempo, colorArte, senalEspecie, ofertaEspecie, calibrar
  };
}

// En Node (el aviso de Telegram) se exporta; en el navegador queda como función global
if (typeof module !== "undefined") module.exports = { crearLogica };

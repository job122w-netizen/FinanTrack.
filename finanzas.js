/* ============================================================
   FinanTrack · Lógica de la aplicación (v2)
   - Deudas, ahorro general y METAS DE AHORRO acumulativas
   - Botón "Descargar app" (PWA: Android con prompt nativo,
     iOS con instrucciones paso a paso)
   - Todo se guarda en localStorage
   ============================================================ */

const CLAVE = "finantrack_datos_v1";

// ---------- Estado ----------
let estado = {
  ingreso: 0,
  gastosFijos: 0,
  ahorroMeta: 0,
  ahorroActual: 0,
  deudas: [],   // {id, nombre, total, cuota, totalCuotas, pagadas}
  metas: []     // {id, nombre, objetivo, ahorrado}
};

// ---------- Atajos al DOM ----------
const $ = id => document.getElementById(id);
const campos = ["ingreso", "gastosFijos", "ahorroMeta", "ahorroActual"];

// ---------- Utilidades ----------
const fmt = n => "$" + (Number(n) || 0).toLocaleString("es-ES", {minimumFractionDigits: 2, maximumFractionDigits: 2});

function cargar() {
  try {
    const datos = JSON.parse(localStorage.getItem(CLAVE));
    if (datos) estado = Object.assign(estado, datos);
  } catch (e) { /* datos corruptos: empezamos de cero */ }
}
function guardar() { localStorage.setItem(CLAVE, JSON.stringify(estado)); }
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
}

// ---------- Cálculos ----------
function cuotasMensuales() {
  return estado.deudas.reduce((s, d) => s + (Number(d.cuota) || 0), 0);
}
function deudaPendiente() {
  return estado.deudas.reduce((s, d) => {
    const restantes = Math.max(0, (Number(d.totalCuotas) || 0) - (Number(d.pagadas) || 0));
    return s + restantes * (Number(d.cuota) || 0);
  }, 0);
}
function totalMetas() {
  return estado.metas.reduce((s, m) => s + (Number(m.ahorrado) || 0), 0);
}
function dineroLibre() {
  return estado.ingreso - estado.gastosFijos - cuotasMensuales() - estado.ahorroMeta;
}
function porcentajeComprometido() {
  if (estado.ingreso <= 0) return 0;
  const comprometido = estado.gastosFijos + cuotasMensuales() + estado.ahorroMeta;
  return Math.min(100, (comprometido / estado.ingreso) * 100);
}

// ---------- Evaluación de riesgo ----------
function evaluarRiesgo() {
  const libre = dineroLibre();
  const pct = porcentajeComprometido();
  const muchasCuotasRestantes = estado.deudas.some(d =>
    (Number(d.totalCuotas) - Number(d.pagadas)) > 18);

  if (estado.ingreso <= 0) {
    return { nivel: 0, titulo: "Sin datos aún",
      desc: "Ingresa tus ingresos para conocer tu nivel de riesgo." };
  }
  if (libre < 0 || pct > 100) {
    return { nivel: 4, titulo: "🔴 CRÍTICO: déficit mensual",
      desc: `Gastas más de lo que ganas. Te faltan ${fmt(Math.abs(libre))} cada mes. ` +
            "Esto ya es insostenible: endeudarte más empeorará todo." };
  }
  if (pct >= 90) {
    return { nivel: 3, titulo: "🟠 ALTO RIESGO",
      desc: "Más del 90% de tus ingresos están comprometidos. Un solo imprevisto " +
            "(una enfermedad, una avería, un despido) te puede hundir financieramente." };
  }
  if (pct >= 75) {
    return { nivel: 2, titulo: "🟡 PRECAUCIÓN",
      desc: "Casi 3 de cada 4 dólares que ganas ya tienen dueño. Tienes poco margen " +
            "para imprevistos; evita nuevas deudas." };
  }
  let desc = "¡Buen trabajo! Tienes un margen sano de maniobra.";
  if (estado.deudas.length === 0) desc += " No tienes deudas, estás en una posición envidiable. 💪";
  if (muchasCuotasRestantes) desc += " Ojo: tienes deudas con muchas cuotas restantes; considera pagarlas antes.";
  return { nivel: 1, titulo: "🟢 ESTABLE", desc };
}

// ---------- Consejos ----------
function generarConsejos() {
  const consejos = [];
  const libre = dineroLibre();
  const pct = porcentajeComprometido();
  const pendiente = deudaPendiente();
  const ingreso = estado.ingreso;

  if (ingreso <= 0) {
    consejos.push({ tipo: "info",
      texto: "Primero registra cuánto ganaste este mes para recibir recomendaciones personalizadas." });
    return consejos;
  }

  if (libre < 0) {
    consejos.push({ tipo: "peligro",
      texto: `⚠️ DÉFICIT: gastas ${fmt(Math.abs(libre))} más de lo que ingresas. ` +
             "Revisa YA qué gasto puedes recortar o negocia tus deudas. No uses tarjetas para cubrir el hueco." });
  } else if (pct >= 90) {
    consejos.push({ tipo: "peligro",
      texto: "⚠️ Tus deudas están en ZONA PELIGROSA: cualquier imprevisto te puede arruinar este mes. " +
             "Crea un fondo de emergencia ANTES de ahorrar para otras cosas." });
  } else if (pct >= 75) {
    consejos.push({ tipo: "advertencia",
      texto: "⚠️ Margen estrecho: procura tener al menos el 10-20% de tus ingresos libres para imprevistos." });
  } else {
    consejos.push({ tipo: "ok",
      texto: `✅ Tu dinero libre es ${fmt(libre)}. Usa una parte para tu fondo de emergencia (ideal: 3-6 meses de gastos).` });
  }

  if (estado.deudas.length > 0) {
    const masPesada = estado.deudas.reduce((a, b) => (b.cuota > a.cuota ? b : a));
    consejos.push({ tipo: "info",
      texto: `💡 Tu cuota más pesada es "${masPesada.nombre}" (${fmt(masPesada.cuota)}/mes). ` +
             "Si puedes pagarla antes o renegociarla, liberas mucho flujo mensual." });
    if (pendiente > ingreso * 6) {
      consejos.push({ tipo: "advertencia",
        texto: `⚠️ Tu deuda total pendiente (${fmt(pendiente)}) supera 6 meses de ingresos. ` +
               "Considera el 'método bola de nieve': paga primero la deuda más pequeña para liberar cuotas.`" });
    }
  }

  if (estado.ahorroMeta <= 0) {
    consejos.push({ tipo: "info",
      texto: "🐷 No tienes ahorro planeado este mes. Lo ideal es apartar al menos el 10% de tus ingresos, aunque sea poco." });
  } else if (estado.ahorroMeta < ingreso * 0.1) {
    consejos.push({ tipo: "info",
      texto: "Tu ahorro planeado es menor al 10% de tus ingresos. Si puedes, súbelo un poco; el hábito importa más que la cantidad." });
  }

  if (estado.ahorroActual > 0 && pendiente > 0) {
    const ratio = estado.ahorroActual / pendiente;
    if (ratio > 0.5) {
      consejos.push({ tipo: "ok",
        texto: "Tienes un colchón de ahorro sólido frente a tus deudas. ¡Eso te protege de los imprevistos!" });
    } else if (ratio < 0.15) {
      consejos.push({ tipo: "advertencia",
        texto: `Tu ahorro (${fmt(estado.ahorroActual)}) es muy bajo comparado con tu deuda pendiente (${fmt(pendiente)}). ` +
               "Prioriza el fondo de emergencia." });
    }
  }

  // Consejos de metas
  if (estado.metas.length > 0) {
    const completadas = estado.metas.filter(m => Number(m.ahorrado) >= Number(m.objetivo));
    if (completadas.length > 0) {
      consejos.push({ tipo: "ok",
        texto: `🏆 ¡Meta cumplida: "${completadas[0].nombre}"! Lograrlo demuestra disciplina. Celebra sin descuidar el presupuesto.` });
    } else {
      const proxima = estado.metas
        .map(m => ({ ...m, falta: Number(m.objetivo) - Number(m.ahorrado) }))
        .sort((a, b) => (a.falta / Math.max(estado.ahorroMeta, 1)) - (b.falta / Math.max(estado.ahorroMeta, 1)))[0];
      const meses = estado.ahorroMeta > 0 ? Math.ceil(proxima.falta / estado.ahorroMeta) : null;
      consejos.push({ tipo: "info",
        texto: meses
          ? `🎯 Si mantienes tu ahorro mensual, lograrás "${proxima.nombre}" en aprox. ${meses} meses.`
          : `🎯 Tu meta más cercana es "${proxima.nombre}" (faltan ${fmt(proxima.falta)}). Define un ahorro mensual para estimar cuándo la lograrás.` });
    }
  }

  return consejos;
}

// ---------- Render ----------
function render() {
  campos.forEach(c => { $(c).value = estado[c] || ""; });

  // Deudas
  const lista = $("listaDeudas");
  lista.innerHTML = "";
  $("sinDeudas").style.display = estado.deudas.length ? "none" : "block";
  estado.deudas.forEach(d => {
    const restantes = Math.max(0, (Number(d.totalCuotas) || 0) - (Number(d.pagadas) || 0));
    const pctPagado = d.totalCuotas > 0 ? Math.min(100, (d.pagadas / d.totalCuotas) * 100) : 0;
    const div = document.createElement("div");
    div.className = "deuda-item";
    div.innerHTML = `
      <div class="fila1">
        <span class="nombre">📌 ${escapeHtml(d.nombre || "Deuda sin nombre")}</span>
        <span class="acciones">
          <button title="Editar" onclick="editarDeuda(${d.id})">✏️</button>
          <button title="Eliminar" onclick="eliminarDeuda(${d.id})">🗑️</button>
        </span>
      </div>
      <div class="deuda-datos">
        <span>Total: <strong>${fmt(d.total)}</strong></span>
        <span>Cuota: <strong>${fmt(d.cuota)}/mes</strong></span>
        <span>Pagadas: ${d.pagadas}/${d.totalCuotas}</span>
        <span>Faltan: <strong>${restantes} cuotas</strong></span>
        <span>Pendiente: <strong>${fmt(restantes * d.cuota)}</strong></span>
      </div>
      <div class="progreso"><div class="progreso-relleno" style="width:${pctPagado}%"></div></div>`;
    lista.appendChild(div);
  });

  // Metas
  const listaMetas = $("listaMetas");
  listaMetas.innerHTML = "";
  $("sinMetas").style.display = estado.metas.length ? "none" : "block";
  estado.metas.forEach(m => {
    const objetivo = Number(m.objetivo) || 0;
    const ahorrado = Number(m.ahorrado) || 0;
    const pctMeta = objetivo > 0 ? Math.min(100, (ahorrado / objetivo) * 100) : 0;
    const completada = objetivo > 0 && ahorrado >= objetivo;
    const div = document.createElement("div");
    div.className = "meta-item" + (completada ? " completada" : "");
    div.innerHTML = `
      <div class="fila1">
        <span class="nombre">🎯 ${escapeHtml(m.nombre || "Meta sin nombre")}${completada ? '<span class="badge-completada">¡LOGRADA! 🏆</span>' : ''}</span>
        <span class="acciones">
          <button title="Sumar dinero" onclick="abrirSumar(${m.id})">➕💵</button>
          <button title="Editar" onclick="editarMeta(${m.id})">✏️</button>
          <button title="Eliminar" onclick="eliminarMeta(${m.id})">🗑️</button>
        </span>
      </div>
      <div class="meta-datos">
        <span>Ahorrado: <strong>${fmt(ahorrado)}</strong></span>
        <span>Meta: <strong>${fmt(objetivo)}</strong></span>
        <span>Falta: <strong>${fmt(Math.max(0, objetivo - ahorrado))}</strong></span>
        <span>${pctMeta.toFixed(0)}%</span>
      </div>
      <div class="progreso-meta"><div class="progreso-meta-relleno" style="width:${pctMeta}%"></div></div>`;
    listaMetas.appendChild(div);
  });

  // Resumen
  const libre = dineroLibre();
  $("rIngreso").textContent = fmt(estado.ingreso);
  $("rGastos").textContent = fmt(estado.gastosFijos);
  $("rCuotas").textContent = fmt(cuotasMensuales());
  $("rAhorro").textContent = fmt(estado.ahorroMeta);
  $("rLibre").textContent = fmt(libre);
  $("rDeudaTotal").textContent = fmt(deudaPendiente());
  $("rMetasTotal").textContent = fmt(totalMetas());

  // Semáforo
  const riesgo = evaluarRiesgo();
  ["luzVerde","luzAmarilla","luzNaranja","luzRoja"].forEach(id => $(id).classList.remove("activa"));
  const luces = { 1: "luzVerde", 2: "luzAmarilla", 3: "luzNaranja", 4: "luzRoja" };
  if (luces[riesgo.nivel]) $(luces[riesgo.nivel]).classList.add("activa");
  $("riesgoTitulo").textContent = riesgo.titulo;
  $("riesgoDesc").textContent = riesgo.desc;
  const pct = porcentajeComprometido();
  $("riesgoPct").textContent = pct.toFixed(0);
  const relleno = $("riesgoRelleno");
  relleno.style.width = pct + "%";
  relleno.style.background = pct >= 90 ? "var(--rojo)" : pct >= 75 ? "var(--amarillo)" : "var(--verde)";

  // Consejos
  const ul = $("listaConsejos");
  ul.innerHTML = "";
  generarConsejos().forEach(c => {
    const li = document.createElement("li");
    li.className = c.tipo;
    li.textContent = c.texto;
    ul.appendChild(li);
  });

  dibujarGrafico();
}

// ---------- Gráfico ----------
function dibujarGrafico() {
  const cv = $("grafico");
  const ctx = cv.getContext("2d");
  ctx.clearRect(0, 0, cv.width, cv.height);

  const datos = [
    { nombre: "Libre",      valor: Math.max(0, dineroLibre()),  color: "#9b6ef3" },
    { nombre: "Gastos fijos", valor: estado.gastosFijos,          color: "#e8c547" },
    { nombre: "Cuotas",     valor: cuotasMensuales(),             color: "#ef8636" },
    { nombre: "Ahorro",     valor: estado.ahorroMeta,             color: "#4f8ff7" }
  ];
  const total = datos.reduce((s, d) => s + d.valor, 0);
  if (total <= 0) {
    ctx.fillStyle = "#8b98a9";
    ctx.font = "14px Segoe UI";
    ctx.textAlign = "center";
    ctx.fillText("Ingresa datos para ver el gráfico", cv.width / 2, cv.height / 2);
    return;
  }
  const margen = 20, barraY = 40, barraH = 50;
  let x = margen;
  datos.forEach(d => {
    const w = (d.valor / total) * (cv.width - margen * 2);
    ctx.fillStyle = d.color;
    ctx.fillRect(x, barraY, w, barraH);
    if (w > 40) {
      ctx.fillStyle = "#0d1117";
      ctx.font = "bold 12px Segoe UI";
      ctx.textAlign = "center";
      ctx.fillText(d.nombre, x + w / 2, barraY + barraH / 2 + 4);
    }
    x += w;
  });
  let lx = margen, ly = 130;
  ctx.font = "12px Segoe UI";
  datos.forEach(d => {
    ctx.fillStyle = d.color;
    ctx.fillRect(lx, ly, 12, 12);
    ctx.fillStyle = "#e8edf4";
    ctx.textAlign = "left";
    ctx.fillText(`${d.nombre}: ${fmt(d.valor)}`, lx + 18, ly + 11);
    lx += 150;
    if (lx > cv.width - 140) { lx = margen; ly += 22; }
  });
}

// ---------- CRUD Deudas ----------
function abrirModalDeuda(deuda = null) {
  $("modalDeudaTitulo").textContent = deuda ? "Editar deuda" : "Nueva deuda";
  $("dId").value = deuda ? deuda.id : "";
  $("dNombre").value = deuda ? deuda.nombre : "";
  $("dTotal").value = deuda ? deuda.total : "";
  $("dCuota").value = deuda ? deuda.cuota : "";
  $("dTotalCuotas").value = deuda ? deuda.totalCuotas : "";
  $("dPagadas").value = deuda ? deuda.pagadas : "";
  $("modalDeuda").classList.add("abierto");
  $("dNombre").focus();
}
function guardarDeuda() {
  const nombre = $("dNombre").value.trim();
  const total = parseFloat($("dTotal").value) || 0;
  const cuota = parseFloat($("dCuota").value) || 0;
  const totalCuotas = parseInt($("dTotalCuotas").value) || 1;
  const pagadas = Math.min(parseInt($("dPagadas").value) || 0, totalCuotas);
  const id = $("dId").value;
  if (!nombre) { alert("Ponle un nombre a la deuda 😊"); return; }
  if (id) {
    const d = estado.deudas.find(x => x.id == id);
    Object.assign(d, { nombre, total, cuota, totalCuotas, pagadas });
  } else {
    estado.deudas.push({ id: Date.now(), nombre, total, cuota, totalCuotas, pagadas });
  }
  guardar(); cerrarModal("modalDeuda"); render();
}
function editarDeuda(id) { abrirModalDeuda(estado.deudas.find(d => d.id === id)); }
function eliminarDeuda(id) {
  if (!confirm("¿Eliminar esta deuda?")) return;
  estado.deudas = estado.deudas.filter(d => d.id !== id);
  guardar(); render();
}

// ---------- CRUD Metas ----------
function abrirModalMeta(meta = null) {
  $("modalMetaTitulo").textContent = meta ? "Editar meta" : "Nueva meta";
  $("mId").value = meta ? meta.id : "";
  $("mNombre").value = meta ? meta.nombre : "";
  $("mObjetivo").value = meta ? meta.objetivo : "";
  $("mAhorrado").value = meta ? meta.ahorrado : "";
  $("modalMeta").classList.add("abierto");
  $("mNombre").focus();
}
function guardarMeta() {
  const nombre = $("mNombre").value.trim();
  const objetivo = parseFloat($("mObjetivo").value) || 0;
  const ahorrado = parseFloat($("mAhorrado").value) || 0;
  const id = $("mId").value;
  if (!nombre) { alert("Ponle un nombre a tu meta 😊"); return; }
  if (objetivo <= 0) { alert("Define cuánto necesitas en total para esa meta."); return; }
  if (id) {
    const m = estado.metas.find(x => x.id == id);
    Object.assign(m, { nombre, objetivo, ahorrado });
  } else {
    estado.metas.push({ id: Date.now(), nombre, objetivo, ahorrado });
  }
  guardar(); cerrarModal("modalMeta"); render();
}
function editarMeta(id) { abrirModalMeta(estado.metas.find(m => m.id === id)); }
function eliminarMeta(id) {
  if (!confirm("¿Eliminar esta meta? El dinero ahorrado en ella se perderá del registro.")) return;
  estado.metas = estado.metas.filter(m => m.id !== id);
  guardar(); render();
}

// ---------- Sumar dinero a meta (se acumula mes a mes) ----------
function abrirSumar(id) {
  const m = estado.metas.find(x => x.id === id);
  if (!m) return;
  $("sId").value = id;
  $("sumarTitulo").textContent = `Sumar dinero a "${m.nombre}"`;
  $("sumarInfo").textContent =
    `Llevas ${fmt(m.ahorrado)} de ${fmt(m.objetivo)}. ` +
    `Lo que sumes se acumula mes a mes hasta completar la meta.`;
  $("sMonto").value = "";
  $("modalSumar").classList.add("abierto");
  $("sMonto").focus();
}
function confirmarSumar() {
  const monto = parseFloat($("sMonto").value) || 0;
  if (monto <= 0) { alert("Ingresa un monto mayor a 0."); return; }
  const m = estado.metas.find(x => x.id == $("sId").value);
  if (!m) return;
  m.ahorrado = (Number(m.ahorrado) || 0) + monto;
  // Lo sumado a metas también suma al ahorro total general
  estado.ahorroActual = (Number(estado.ahorroActual) || 0) + monto;
  guardar(); cerrarModal("modalSumar"); render();
}

// ---------- Modales genéricos ----------
function cerrarModal(id) { $(id).classList.remove("abierto"); }
document.querySelectorAll("[data-cerrar]").forEach(b =>
  b.addEventListener("click", () => cerrarModal(b.dataset.cerrar)));
["modalDeuda", "modalMeta", "modalSumar"].forEach(id =>
  $(id).addEventListener("click", e => { if (e.target === $(id)) cerrarModal(id); }));

// ---------- Eventos ----------
campos.forEach(c => {
  $(c).addEventListener("input", e => {
    estado[c] = parseFloat(e.target.value) || 0;
    guardar(); render();
  });
});
$("btnAgregarDeuda").addEventListener("click", () => abrirModalDeuda());
$("btnGuardarDeuda").addEventListener("click", guardarDeuda);
$("btnAgregarMeta").addEventListener("click", () => abrirModalMeta());
$("btnGuardarMeta").addEventListener("click", guardarMeta);
$("btnConfirmarSumar").addEventListener("click", confirmarSumar);

$("btnReset").addEventListener("click", () => {
  if (!confirm("¿Seguro que quieres borrar TODOS los datos?")) return;
  localStorage.removeItem(CLAVE);
  estado = { ingreso: 0, gastosFijos: 0, ahorroMeta: 0, ahorroActual: 0, deudas: [], metas: [] };
  render();
});

/* ============================================================
   BOTÓN "DESCARGAR APP" (PWA)
   ============================================================ */
let eventoInstalacion = null;
const esIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
const esMovil = /android|iphone|ipad|ipod/i.test(navigator.userAgent);
const yaInstalada = window.matchMedia("(display-mode: standalone)").matches
                 || navigator.standalone === true;

window.addEventListener("beforeinstallprompt", e => {
  e.preventDefault();
  eventoInstalacion = e;
  mostrarBotonInstalar();
});

function mostrarBotonInstalar() {
  const btn = $("btnInstalar");
  if (yaInstalada) return; // ya está instalada, no mostrar botón

  if (eventoInstalacion) {
    // Android / Chrome: instalación nativa con un toque
    btn.textContent = "📲 Descargar app";
    btn.classList.remove("instalar-ios");
    btn.style.display = "inline-block";
    btn.onclick = async () => {
      eventoInstalacion.prompt();
      const { outcome } = await eventoInstalacion.userChoice;
      if (outcome === "accepted") {
        btn.style.display = "none";
      }
      eventoInstalacion = null;
    };
  } else if (esIOS) {
    // iOS no permite instalación programática: mostramos instrucciones
    btn.textContent = "📲 Instalar en iPhone";
    btn.classList.add("instalar-ios");
    btn.style.display = "inline-block";
    const nota = $("notaIos");
    nota.innerHTML = "En iPhone/iPad: toca el botón ⬆️ <em>Compartir</em> de Safari y luego <strong>“Agregar a pantalla de inicio”</strong>.";
    nota.style.display = "block";
    btn.onclick = () => {
      alert("📲 Para instalarla en tu iPhone:\n\n1. Abre esta página en Safari\n2. Toca el botón Compartir (⬆️ cuadrado con flecha)\n3. Baja y toca «Agregar a pantalla de inicio»\n4. Toca «Agregar» ✅\n\n¡Tendrás el ícono en tu pantalla de inicio como una app normal!");
    };
  } else if (esMovil) {
    btn.textContent = "📲 Descargar app";
    btn.style.display = "inline-block";
    btn.onclick = () => {
      alert("📲 Para instalarla:\n\n1. Abre el menú de tu navegador (⋮)\n2. Toca «Agregar a pantalla de inicio» o «Instalar app»\n3. Confirma ✅\n\nFuncionará sin internet una vez instalada.");
    };
  }
}

// ---------- Service Worker (funciona sin internet) ----------
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(() => { /* falla en file://, ignorar */ });
  });
}

// ---------- Init ----------
cargar();
render();
mostrarBotonInstalar();

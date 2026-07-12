/* ==========================================================================
   To-Do Bar - Logica (Paso 1)

   Por ahora TODO es de mentira ("mock"): cuando escribes una tarea y das Enter,
   simulamos que Claude la ordeno y mostramos una tarjeta de ejemplo.

   En el Paso 2 reemplazaremos la funcion "ordenarTareaFake" por una llamada
   real al Cloudflare Worker (que a su vez llama a Claude). El resto de la
   pantalla no tendra que cambiar.
   ========================================================================== */

// --- Referencias a los elementos de la pagina ---
const form = document.getElementById("task-form");
const input = document.getElementById("task-input");
const result = document.getElementById("result");

// --- Sensacion de foco: oscurecer el fondo mientras escribes ---
input.addEventListener("focus", () => document.body.classList.add("typing"));
input.addEventListener("blur", () => document.body.classList.remove("typing"));

// --- Enter envia la tarea (explicito, para que sea 100% confiable) ---
input.addEventListener("keydown", (evento) => {
  if (evento.key === "Enter" && !evento.shiftKey) {
    evento.preventDefault();
    form.requestSubmit();
  }
});

// --- Atajo de teclado: Cmd+K (Mac) o Ctrl+K (Windows) envia la tarea ---
document.addEventListener("keydown", (evento) => {
  if ((evento.metaKey || evento.ctrlKey) && evento.key.toLowerCase() === "k") {
    evento.preventDefault();
    form.requestSubmit(); // dispara el mismo flujo que el boton Send
  }
});

// --- Cuando el usuario envia la tarea ---
form.addEventListener("submit", async (evento) => {
  evento.preventDefault();

  const textoCrudo = input.value.trim();
  if (!textoCrudo) return;

  // 1) Mostrar estado de "pensando..."
  mostrarCargando();

  // 2) Pedir la tarea ordenada al Worker (que a su vez llama a Claude)
  try {
    const tarea = await ordenarTarea(textoCrudo);
    mostrarResultado(tarea);
  } catch (e) {
    mostrarError(e);
  }
});

/* --------------------------------------------------------------------------
   Llama al Worker (que a su vez llama a Claude) y devuelve la tarea ordenada.
   -------------------------------------------------------------------------- */
const WORKER_URL = "https://todo-bar.5d55dk4xxn.workers.dev/";

async function ordenarTarea(textoCrudo) {
  const respuesta = await fetch(WORKER_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ texto: textoCrudo }),
  });

  const data = await respuesta.json();
  if (!respuesta.ok || data.error) {
    throw new Error(data.error || `Error ${respuesta.status}`);
  }
  return data;
}

/* --------------------------------------------------------------------------
   Muestra el estado de "pensando..."
   -------------------------------------------------------------------------- */
function mostrarCargando() {
  result.hidden = false;
  result.innerHTML = `
    <div class="card">
      <div class="loading">
        <span class="spinner"></span>
        <span>Ordenando tu tarea...</span>
      </div>
    </div>
  `;
}

/* --------------------------------------------------------------------------
   Pinta la tarjeta con la tarea ya ordenada.
   -------------------------------------------------------------------------- */
function mostrarResultado(tarea) {
  // Clase de color segun prioridad
  const claseP =
    tarea.prioridad === "alta"
      ? "chip--prio-high"
      : tarea.prioridad === "media"
      ? "chip--prio-mid"
      : "chip--prio-low";

  const etiquetaP =
    tarea.prioridad === "ninguna" ? "Sin prioridad" : `Prioridad ${tarea.prioridad}`;

  // Chip de fecha (solo si Claude detectó una)
  const chipFecha = tarea.fecha
    ? `<span class="chip"><i data-lucide="calendar"></i> ${escapar(formatearFecha(tarea.fecha))}</span>`
    : "";

  // Chips de tags (solo si hay)
  const chipsTags = (tarea.tags || [])
    .map((t) => `<span class="chip"><i data-lucide="tag"></i> ${escapar(t)}</span>`)
    .join("");

  result.innerHTML = `
    <div class="card">
      <div class="card__label">
        <i data-lucide="wand-2"></i> Tarea ordenada
      </div>
      <div class="card__title">${escapar(tarea.titulo)}</div>

      <div class="chips">
        <span class="chip"><i data-lucide="list"></i> ${escapar(tarea.lista)}</span>
        <span class="chip ${claseP}"><i data-lucide="flag"></i> ${etiquetaP}</span>
        <span class="chip"><i data-lucide="columns-3"></i> ${escapar(tarea.columna)}</span>
        ${chipFecha}
        ${chipsTags}
      </div>

      <div class="card__body">
        <div class="body-block">
          <div class="body-block__head">Contexto</div>
          <div class="body-block__text">${escapar(tarea.contexto)}</div>
        </div>
        <div class="body-block">
          <div class="body-block__head">Qué hacer</div>
          <div class="body-block__text">${escapar(tarea.queHacer)}</div>
        </div>
      </div>

      <div class="actions">
        <button class="btn btn--primary" id="btn-ticktick"><i data-lucide="send"></i> Enviar a TickTick</button>
        <button class="btn btn--ghost" id="btn-editar"><i data-lucide="pencil"></i> Editar</button>
      </div>
    </div>
    <p class="demo-note" id="estado-tt">Ordenada por Claude. Revísala y envíala a TickTick.</p>
  `;

  // Redibujar los iconos que acabamos de insertar
  window.lucide.createIcons();

  // Conectar el botón "Enviar a TickTick"
  document
    .getElementById("btn-ticktick")
    .addEventListener("click", () => enviarATickTick(tarea));
}

/* --------------------------------------------------------------------------
   Envía la tarea ordenada a TickTick (vía el Worker).
   -------------------------------------------------------------------------- */
async function enviarATickTick(tarea) {
  const boton = document.getElementById("btn-ticktick");
  const estado = document.getElementById("estado-tt");
  boton.disabled = true;
  boton.textContent = "Enviando…";

  try {
    const r = await fetch(WORKER_URL + "crear", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tarea }),
    });
    const data = await r.json();
    if (!r.ok || data.error) {
      throw new Error(data.error || `Error ${r.status}`);
    }
    boton.innerHTML = '<i data-lucide="check"></i> ¡Enviada!';
    if (estado) estado.textContent = "Creada en TickTick ✅";
  } catch (e) {
    boton.disabled = false;
    boton.innerHTML = '<i data-lucide="send"></i> Reintentar';
    if (estado) estado.textContent = "No se pudo enviar: " + (e.message || e);
  }
  window.lucide.createIcons();
}

/* --------------------------------------------------------------------------
   Muestra una tarjeta de error (si el Worker o Claude fallan).
   -------------------------------------------------------------------------- */
function mostrarError(error) {
  result.hidden = false;
  result.innerHTML = `
    <div class="card">
      <div class="card__label"><i data-lucide="alert-triangle"></i> Algo falló</div>
      <div class="body-block__text">${escapar(error.message || String(error))}</div>
    </div>
  `;
  window.lucide.createIcons();
}

/* --------------------------------------------------------------------------
   Formatea la fecha ISO a algo legible en zona Bogotá.
   -------------------------------------------------------------------------- */
function formatearFecha(iso) {
  try {
    return new Intl.DateTimeFormat("es-CO", {
      timeZone: "America/Bogota",
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch (_) {
    return iso;
  }
}

/* --------------------------------------------------------------------------
   Utilidad: evita que texto con < > rompa el HTML
   -------------------------------------------------------------------------- */
function escapar(texto) {
  const div = document.createElement("div");
  div.textContent = texto;
  return div.innerHTML;
}

/* ==========================================================================
   MENU DE DISEÑO: cambiar color de acento y fondo.
   Las opciones se guardan en el navegador (localStorage) para que se
   recuerden la proxima vez que abras la barra.
   ========================================================================== */

// --- Opciones de color de acento ---
const ACENTOS = [
  { nombre: "Índigo", color: "#6b5cff" },
  { nombre: "Azul", color: "#3b82f6" },
  { nombre: "Verde", color: "#30a46c" },
  { nombre: "Naranja", color: "#f2760c" },
  { nombre: "Rosa", color: "#ec4899" },
  { nombre: "Rojo", color: "#e5484d" },
  { nombre: "Negro", color: "#1c1a17" },
];

// --- Opciones de fondo ---
// colores = los 3 colores de la luz. base = color de la pagina (claro por
// defecto). oscuro = marca los fondos oscuros (para adaptar el diseño luego).
const FONDOS = [
  { nombre: "Aurora", colores: ["#b8b0ff", "#ffc8a8", "#a8e6d4"] },
  { nombre: "Atardecer", colores: ["#ffc8a8", "#ffb0c4", "#ffd8a8"] },
  { nombre: "Océano", colores: ["#a8d0ff", "#a8e6f0", "#b0c4ff"] },
  { nombre: "Lavanda", colores: ["#c8b0ff", "#e0c8ff", "#d0b8ff"] },
  { nombre: "Bosque", colores: ["#a8e6d4", "#c8e6a8", "#a8e0c0"] },
  { nombre: "Neutro", colores: ["#dcd6d0", "#e4ded8", "#d4cec8"] },
  {
    nombre: "Medianoche",
    colores: ["#4a3b7d", "#3d5a7a", "#5a3d6b"],
    base: "#15141c",
    oscuro: true,
  },
];

// Referencias del menu
const designBtn = document.getElementById("design-btn");
const designPanel = document.getElementById("design-panel");
const accentSwatches = document.getElementById("accent-swatches");
const bgSwatches = document.getElementById("bg-swatches");
const bgLayer = document.querySelector(".bg");
const bgImg = document.getElementById("bg-img");
const imgControls = document.getElementById("img-controls");
const slBlur = document.getElementById("sl-blur");
const slExp = document.getElementById("sl-exp");
const slSat = document.getElementById("sl-sat");
const slTransp = document.getElementById("sl-transp");
const slFrost = document.getElementById("sl-frost");
const slFill = document.getElementById("sl-fill");

// --- Aplicar un color de acento ---
function aplicarAcento(color) {
  document.documentElement.style.setProperty("--accent", color);
  localStorage.setItem("tdb-acento", color);
  marcarSeleccion(accentSwatches, color);
}

// --- Aplicar un fondo de color (recibe el objeto del preset) ---
function aplicarFondo(fondo) {
  // Quitar cualquier imagen de fondo previa
  bgImg.style.backgroundImage = "";
  bgLayer.classList.remove("has-image");
  document.body.classList.remove("has-bg-image");
  imgControls.hidden = true;
  localStorage.removeItem("tdb-fondo-img");

  const raiz = document.documentElement.style;
  raiz.setProperty("--blob1", fondo.colores[0]);
  raiz.setProperty("--blob2", fondo.colores[1]);
  raiz.setProperty("--blob3", fondo.colores[2]);
  raiz.setProperty("--bg-base", fondo.base || "#f6f5f4");
  // Marca si es un fondo oscuro (para adaptar el diseño)
  document.body.classList.toggle("on-dark", !!fondo.oscuro);

  localStorage.setItem("tdb-fondo", JSON.stringify(fondo));
  marcarSeleccion(bgSwatches, fondo.colores.join(","));
}

// --- Aplicar una imagen como fondo ---
function aplicarImagenFondo(dataUrl, persistir = true) {
  bgImg.style.backgroundImage = `url("${dataUrl}")`;
  bgLayer.classList.add("has-image");
  document.body.classList.add("has-bg-image"); // sombra reforzada de la barra
  document.body.classList.remove("on-dark"); // se decide al medir el brillo
  detectarBrilloYAplicarModo(dataUrl); // claro u oscuro segun la foto
  imgControls.hidden = false; // mostrar los sliders
  aplicarFiltros(); // aplicar blur/exposicion/saturacion guardados
  if (persistir) {
    try {
      localStorage.setItem("tdb-fondo-img", dataUrl);
      localStorage.removeItem("tdb-fondo");
    } catch (e) {
      // La imagen puede ser muy pesada para guardarla; se usa solo esta sesion.
      console.warn("No se pudo recordar la imagen (muy grande):", e);
    }
  }
  // Ningun preset de color queda marcado
  marcarSeleccion(bgSwatches, "__imagen__");
}

// --- Medir el brillo de la foto y activar modo claro u oscuro ---
function detectarBrilloYAplicarModo(dataUrl) {
  const img = new Image();
  img.onload = () => {
    // Dibujamos la foto pequeñita y promediamos su luminosidad
    const c = document.createElement("canvas");
    const w = (c.width = 32);
    const h = (c.height = 32);
    const ctx = c.getContext("2d");
    ctx.drawImage(img, 0, 0, w, h);
    const px = ctx.getImageData(0, 0, w, h).data;
    let suma = 0;
    let n = 0;
    for (let i = 0; i < px.length; i += 4) {
      // luminancia perceptual (0 = negro, 255 = blanco)
      suma += 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
      n++;
    }
    const brillo = suma / n;
    document.body.classList.toggle("on-dark", brillo < 120);
  };
  img.src = dataUrl;
}

// --- Aplicar los filtros de la imagen (segun los sliders) ---
function aplicarFiltros() {
  // "Magnet": si Exposicion o Saturacion pasan cerca del punto neutro (1,
  // que es "sin ajuste"), se pegan exactamente ahi para volver rapido a cero.
  if (Math.abs(parseFloat(slExp.value) - 1) < 0.08) slExp.value = 1;
  if (Math.abs(parseFloat(slSat.value) - 1) < 0.12) slSat.value = 1;

  const raiz = document.documentElement.style;
  raiz.setProperty("--bg-blur", `${slBlur.value}px`);
  raiz.setProperty("--bg-exposure", slExp.value);
  raiz.setProperty("--bg-saturate", slSat.value);
  localStorage.setItem("tdb-img-blur", slBlur.value);
  localStorage.setItem("tdb-img-exp", slExp.value);
  localStorage.setItem("tdb-img-sat", slSat.value);
}

// Los sliders aplican en vivo mientras los mueves
[slBlur, slExp, slSat].forEach((s) =>
  s.addEventListener("input", aplicarFiltros)
);

// --- Sliders del vidrio: transparencia, frost y relleno de la barra ---
function aplicarVidrio() {
  const raiz = document.documentElement.style;
  raiz.setProperty("--transp", slTransp.value);
  raiz.setProperty("--frost", `${slFrost.value}px`);
  raiz.setProperty("--bar-fill", slFill.value);
  localStorage.setItem("tdb-transp", slTransp.value);
  localStorage.setItem("tdb-frost", slFrost.value);
  localStorage.setItem("tdb-fill", slFill.value);
}
[slTransp, slFrost, slFill].forEach((s) =>
  s.addEventListener("input", aplicarVidrio)
);

// Marca visualmente cual swatch esta activo
function marcarSeleccion(contenedor, valor) {
  contenedor.querySelectorAll(".swatch").forEach((s) => {
    s.setAttribute("aria-pressed", s.dataset.valor === valor ? "true" : "false");
  });
}

// --- Construir los circulitos de acento ---
ACENTOS.forEach((opcion) => {
  const boton = document.createElement("button");
  boton.className = "swatch";
  boton.dataset.valor = opcion.color;
  boton.style.background = opcion.color;
  boton.title = opcion.nombre;
  boton.setAttribute("aria-label", `Acento ${opcion.nombre}`);
  boton.addEventListener("click", () => aplicarAcento(opcion.color));
  accentSwatches.appendChild(boton);
});

// --- Color picker propio (circulo arcoiris con un input de color oculto) ---
const acentoCustom = document.createElement("label");
acentoCustom.className = "swatch swatch--custom";
acentoCustom.title = "Elegir un color propio";
acentoCustom.innerHTML =
  '<i data-lucide="pipette"></i><input type="color" aria-label="Color de acento personalizado" />';
acentoCustom
  .querySelector("input")
  .addEventListener("input", (e) => aplicarAcento(e.target.value));
accentSwatches.appendChild(acentoCustom);

// --- Construir los circulitos de fondo (con los 3 colores en degradado) ---
FONDOS.forEach((opcion) => {
  const boton = document.createElement("button");
  boton.className = "swatch";
  boton.dataset.valor = opcion.colores.join(",");
  boton.style.background = `linear-gradient(135deg, ${opcion.colores[0]}, ${opcion.colores[1]}, ${opcion.colores[2]})`;
  boton.title = opcion.nombre;
  boton.setAttribute("aria-label", `Fondo ${opcion.nombre}`);
  boton.addEventListener("click", () => aplicarFondo(opcion));
  bgSwatches.appendChild(boton);
});

// --- Subir una imagen del computador como fondo ---
const fondoUpload = document.createElement("label");
fondoUpload.className = "swatch swatch--upload";
fondoUpload.title = "Subir una imagen de tu computador";
fondoUpload.innerHTML =
  '<i data-lucide="image-plus"></i><input type="file" accept="image/*" aria-label="Subir imagen de fondo" />';
fondoUpload.querySelector("input").addEventListener("change", (e) => {
  const archivo = e.target.files[0];
  if (!archivo) return;
  const lector = new FileReader();
  lector.onload = () => aplicarImagenFondo(lector.result);
  lector.readAsDataURL(archivo);
});
bgSwatches.appendChild(fondoUpload);

// --- Abrir / cerrar el panel ---
function togglePanel(forzarCerrar) {
  const abierto = !designPanel.hidden;
  const nuevoEstado = forzarCerrar ? false : !abierto;
  designPanel.hidden = !nuevoEstado;
  designBtn.setAttribute("aria-expanded", String(nuevoEstado));
}

designBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  togglePanel();
});

// Cerrar al hacer clic fuera
document.addEventListener("click", (e) => {
  if (!designPanel.hidden && !e.target.closest("#design")) {
    togglePanel(true);
  }
});

// Cerrar con Escape
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") togglePanel(true);
});

// --- Cargar lo que el usuario haya elegido antes ---
const acentoGuardado = localStorage.getItem("tdb-acento");
if (acentoGuardado) aplicarAcento(acentoGuardado);
else marcarSeleccion(accentSwatches, ACENTOS[0].color);

// Recordar los ajustes del vidrio
if (localStorage.getItem("tdb-transp")) slTransp.value = localStorage.getItem("tdb-transp");
if (localStorage.getItem("tdb-frost")) slFrost.value = localStorage.getItem("tdb-frost");
if (localStorage.getItem("tdb-fill")) slFill.value = localStorage.getItem("tdb-fill");
if (
  localStorage.getItem("tdb-transp") ||
  localStorage.getItem("tdb-frost") ||
  localStorage.getItem("tdb-fill")
)
  aplicarVidrio();

// Recordar la posicion de los sliders (si habia)
if (localStorage.getItem("tdb-img-blur")) slBlur.value = localStorage.getItem("tdb-img-blur");
if (localStorage.getItem("tdb-img-exp")) slExp.value = localStorage.getItem("tdb-img-exp");
if (localStorage.getItem("tdb-img-sat")) slSat.value = localStorage.getItem("tdb-img-sat");

const imagenGuardada = localStorage.getItem("tdb-fondo-img");
const fondoGuardado = localStorage.getItem("tdb-fondo");
if (imagenGuardada) {
  aplicarImagenFondo(imagenGuardada, false);
} else if (fondoGuardado) {
  // Compatibilidad: antes se guardaba solo el array de colores
  const g = JSON.parse(fondoGuardado);
  aplicarFondo(Array.isArray(g) ? { colores: g } : g);
} else {
  marcarSeleccion(bgSwatches, FONDOS[0].colores.join(","));
}

// Dibujar los iconos iniciales al cargar la pagina
window.lucide.createIcons();

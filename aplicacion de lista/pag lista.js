const STORAGE_KEY = "pase_lista_3d_v1";
const API_URL = "api/state.php";
const LOGIN_API_URL = "api/login.php";
const ASISTENCIAS_API_URL = "api/asistencias.php";
const EXPORT_API_URL = "api/export_asistencias.php";
const PROF_AUTH_KEY = "prof_auth_ok";
const ALUMNO_CODIGO_KEY = "alumno_codigo";
const ALUMNO_GRUPO_KEY = "alumno_grupo";

const NOMBRES_INICIALES = [
  "ANTONIO MERCED JOSE MIGUEL",
  "CASIMIRO MARTINEZ IAN",
  "DE LA CRUZ DOMINGO DYLAN",
  "DE LA CRUZ GONZALEZ LITZY CATHAY",
  "DE LA CRUZ SEGUNDO MARIANA",
  "DURAN GABRIEL NASHLY VALERIA",
  "DURAN LOPEZ CARLOS IVAN",
  "ELEUTERIO FIDEL GAEL",
  "GONZALEZ CLAUDIO BRAYAN",
  "GONZALEZ MEJIA DIEGO",
  "HERNANDEZ CLAUDIO VIANNEY JOSABETH",
  "HERNANDEZ MARTINEZ MARIA GUADALUPE",
  "JULIAN CLAUDIO MERARI",
  "LOVERA CHIMAL XIMENA",
  "MARGARITO ALVAREZ SERGIO",
  "MARTINEZ FELIX CESAR JULIAN",
  "MARTINEZ HERNANDEZ BEZALEEL",
  "MARTINEZ LOVERA ALYN MAIRANY",
  "MATEO AGUILAR ERICK JOEL",
  "MATIAS ESCOBAR ABIGAIL MARGARITA",
  "MENDOZA MENDOZA JETHZAMANY",
  "NIETO ALTAMIRANO JARETH ALEXANDER",
  "NUNEZ PEREZ MARIA JOSE",
  "OLMOS MIRANDA RENATA",
  "PASCUAL ANTONIO JAIME",
  "REYES MARTINEZ MARCELINO",
  "SANCHEZ MARTINEZ GAEL AARON",
  "VEGA NIETO ANDRES LUCA"
];

let state = null;

function codigoPorIndice(index) {
  return `3D-${String(index + 1).padStart(3, "0")}`;
}

function crearGrupoInicial() {
  return {
    id: "grp-3d",
    nombre: "3D",
    horario: { inicio: "07:00", fin: "07:20" },
    alumnos: NOMBRES_INICIALES.map((nombre, index) => ({
      id: `alu-${index + 1}`,
      nombre,
      codigo: codigoPorIndice(index),
      estado: "ausente",
      justificacion: "",
      ultimoRegistro: ""
    }))
  };
}

function datosIniciales() {
  const grupo = crearGrupoInicial();
  return {
    meta: {
      escuela: "Martires De Cananea",
      docente: "Marialena Felix Armenta"
    },
    grupoActivoId: grupo.id,
    grupos: [grupo]
  };
}

function normalizarAlumno(a, index, prefijo) {
  return {
    id: a.id || `alu-${index + 1}`,
    nombre: a.nombre || `Alumno ${index + 1}`,
    codigo: a.codigo || `${prefijo}-${String(index + 1).padStart(3, "0")}`,
    estado: a.estado || "ausente",
    justificacion: a.justificacion || "",
    ultimoRegistro: a.ultimoRegistro || ""
  };
}

function normalizarDatos(data) {
  const base = datosIniciales();
  const source = data && typeof data === "object" ? data : {};
  const metaSrc = source.meta && typeof source.meta === "object" ? source.meta : {};

  if (Array.isArray(source.grupos) && source.grupos.length > 0) {
    const grupos = source.grupos.map((g, gi) => {
      const nombre = (g.nombre || `Grupo ${gi + 1}`).trim() || `Grupo ${gi + 1}`;
      const prefijo = nombre.replace(/\s+/g, "").toUpperCase() || `GRP${gi + 1}`;
      const alumnosRaw = Array.isArray(g.alumnos) ? g.alumnos : [];

      return {
        id: g.id || `grp-${gi + 1}`,
        nombre,
        horario: {
          inicio: g.horario?.inicio || "07:00",
          fin: g.horario?.fin || "07:20"
        },
        alumnos: alumnosRaw.map((a, ai) => normalizarAlumno(a, ai, prefijo))
      };
    });

    const grupoActivoId = grupos.some((g) => g.id === source.grupoActivoId)
      ? source.grupoActivoId
      : grupos[0].id;

    return {
      meta: {
        escuela: metaSrc.escuela || base.meta.escuela,
        docente: metaSrc.docente || base.meta.docente
      },
      grupoActivoId,
      grupos
    };
  }

  return base;
}

async function cargarDesdeApi() {
  const res = await fetch(API_URL, { method: "GET" });
  if (!res.ok) throw new Error("API no disponible");
  const json = await res.json();
  if (!json || json.ok !== true) throw new Error("Respuesta API invalida");
  if (!json.data) return datosIniciales();
  return normalizarDatos(json.data);
}

async function guardarEnApi(data) {
  const res = await fetch(API_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data)
  });
  if (!res.ok) throw new Error("No se pudo guardar en API");
}

async function cargarDatos() {
  try {
    const remoto = await cargarDesdeApi();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(remoto));
    return remoto;
  } catch {
    const guardado = localStorage.getItem(STORAGE_KEY);
    if (!guardado) {
      const init = datosIniciales();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(init));
      return init;
    }

    try {
      return normalizarDatos(JSON.parse(guardado));
    } catch {
      const init = datosIniciales();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(init));
      return init;
    }
  }
}

async function persistirDatos() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  try {
    await guardarEnApi(state);
  } catch {
    // respaldo en localStorage
  }
}

function fechaHoyISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

async function sincronizarAsistenciasHoy(grupo) {
  if (!grupo) return;

  try {
    await fetch(ASISTENCIAS_API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fecha: fechaHoyISO(),
        grupoId: grupo.id,
        alumnos: grupo.alumnos
      })
    });
  } catch {
    // no bloquear UI
  }
}

function getGrupoActivo() {
  return state.grupos.find((g) => g.id === state.grupoActivoId) || state.grupos[0] || null;
}

function getAlumnoDesdeSesion() {
  const codigo = (sessionStorage.getItem(ALUMNO_CODIGO_KEY) || "").trim();
  const grupoId = (sessionStorage.getItem(ALUMNO_GRUPO_KEY) || "").trim();
  if (!codigo) return null;

  let grupo = null;
  if (grupoId) grupo = state.grupos.find((g) => g.id === grupoId) || null;
  if (!grupo) grupo = state.grupos.find((g) => g.alumnos.some((a) => a.codigo.toLowerCase() === codigo.toLowerCase())) || null;
  if (!grupo) return null;

  const alumno = grupo.alumnos.find((a) => a.codigo.toLowerCase() === codigo.toLowerCase()) || null;
  if (!alumno) return null;
  return { grupo, alumno };
}

async function cargarResumenPersonal(grupoId, codigo) {
  try {
    const res = await fetch(`${ASISTENCIAS_API_URL}?grupoId=${encodeURIComponent(grupoId)}&codigo=${encodeURIComponent(codigo)}&resumen=1`);
    const json = await res.json();
    if (!json.ok || !json.data) throw new Error();
    return json.data;
  } catch {
    return { presentes: 0, faltas: 0, justificados: 0 };
  }
}

function fechaHoy() {
  return new Date().toLocaleDateString("es-MX", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric"
  });
}

function fechaHoraAhora() {
  return new Date().toLocaleString("es-MX", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function textoEstado(estado) {
  if (estado === "presente") return "Presente";
  if (estado === "justificado") return "Justificado";
  return "Ausente";
}

function estaDentroHorario(horario) {
  if (!horario || !horario.inicio || !horario.fin) return true;
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  const actual = `${hh}:${mm}`;
  return actual >= horario.inicio && actual <= horario.fin;
}

function qrUrlDesdeLink(link) {
  return `https://api.qrserver.com/v1/create-qr-code/?size=110x110&data=${encodeURIComponent(link)}`;
}

function urlRegistro(codigo, grupoId) {
  const base = new URL("pag-lista.html", window.location.href);
  base.searchParams.set("registro", codigo);
  if (grupoId) base.searchParams.set("grupo", grupoId);
  return base.toString();
}

async function copiarTexto(texto) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(texto);
    return;
  }

  const temp = document.createElement("input");
  temp.value = texto;
  document.body.appendChild(temp);
  temp.select();
  document.execCommand("copy");
  temp.remove();
}

async function procesarRegistroAutomatico(avisoEl) {
  const params = new URLSearchParams(window.location.search);
  const codigo = (params.get("registro") || "").trim();
  const grupoId = (params.get("grupo") || "").trim();

  if (!codigo) {
    avisoEl.textContent = "";
    return;
  }

  let grupoIndex = -1;
  let alumnoIndex = -1;

  if (grupoId) {
    grupoIndex = state.grupos.findIndex((g) => g.id === grupoId);
    if (grupoIndex >= 0) {
      alumnoIndex = state.grupos[grupoIndex].alumnos.findIndex(
        (a) => a.codigo.toLowerCase() === codigo.toLowerCase()
      );
    }
  }

  if (grupoIndex < 0 || alumnoIndex < 0) {
    for (let gi = 0; gi < state.grupos.length; gi += 1) {
      const ai = state.grupos[gi].alumnos.findIndex(
        (a) => a.codigo.toLowerCase() === codigo.toLowerCase()
      );
      if (ai >= 0) {
        grupoIndex = gi;
        alumnoIndex = ai;
        break;
      }
    }
  }

  if (grupoIndex < 0 || alumnoIndex < 0) {
    avisoEl.textContent = `No existe alumno con codigo ${codigo}.`;
    return;
  }

  const grupo = state.grupos[grupoIndex];
  sessionStorage.setItem(ALUMNO_CODIGO_KEY, codigo);
  sessionStorage.setItem(ALUMNO_GRUPO_KEY, grupo.id);

  if (!estaDentroHorario(grupo.horario)) {
    avisoEl.textContent = `Fuera de horario QR (${grupo.horario.inicio} - ${grupo.horario.fin}).`;
    return;
  }

  const alumno = grupo.alumnos[alumnoIndex];
  grupo.alumnos[alumnoIndex] = {
    ...alumno,
    estado: "presente",
    justificacion: "",
    ultimoRegistro: fechaHoraAhora()
  };

  state.grupoActivoId = grupo.id;
  await persistirDatos();
  await sincronizarAsistenciasHoy(grupo);

  avisoEl.textContent = `Registro correcto: ${alumno.nombre} marcado como presente.`;

  const cleanUrl = new URL(window.location.href);
  cleanUrl.searchParams.delete("registro");
  cleanUrl.searchParams.delete("grupo");
  window.history.replaceState({}, "", cleanUrl);
}

async function renderAlumnoPage() {
  const escuelaEl = document.getElementById("escuela");
  const panelEl = document.getElementById("alumnoPanel");
  if (!escuelaEl || !panelEl) return;

  const docenteEl = document.getElementById("docente");
  const grupoEl = document.getElementById("grupo");
  const horarioEl = document.getElementById("horarioQr");
  const fechaEl = document.getElementById("fecha");
  const misPresenciasEl = document.getElementById("misPresencias");
  const misFaltasEl = document.getElementById("misFaltas");
  const misJustificadosEl = document.getElementById("misJustificados");
  const avisoEl = document.getElementById("avisoRegistro");

  const alumnoNombreEl = document.getElementById("alumnoNombre");
  const alumnoCodigoEl = document.getElementById("alumnoCodigo");
  const alumnoEstadoEl = document.getElementById("alumnoEstado");
  const alumnoFaltaEl = document.getElementById("alumnoFalta");
  const alumnoJustEl = document.getElementById("alumnoJustificacion");
  const alumnoRegEl = document.getElementById("alumnoRegistro");
  const alumnoQrEl = document.getElementById("alumnoQr");
  const alumnoLinkEl = document.getElementById("alumnoLink");

  escuelaEl.textContent = state.meta.escuela;
  docenteEl.textContent = state.meta.docente;
  fechaEl.textContent = fechaHoy();

  const visible = getAlumnoDesdeSesion();
  if (!visible) {
    grupoEl.textContent = "-";
    horarioEl.textContent = "-";
    misPresenciasEl.textContent = "0";
    misFaltasEl.textContent = "0";
    misJustificadosEl.textContent = "0";
    panelEl.style.display = "none";
    avisoEl.textContent = "Ingresa con tu enlace de asistencia personal para ver tu registro.";
    return;
  }

  panelEl.style.display = "grid";
  const { grupo, alumno } = visible;
  const linkAsistencia = urlRegistro(alumno.codigo, grupo.id);

  grupoEl.textContent = grupo.nombre;
  horarioEl.textContent = `${grupo.horario.inicio} - ${grupo.horario.fin}`;
  alumnoNombreEl.textContent = alumno.nombre;
  alumnoCodigoEl.textContent = `Codigo: ${alumno.codigo}`;
  alumnoEstadoEl.className = `estado ${alumno.estado}`;
  alumnoEstadoEl.textContent = textoEstado(alumno.estado);
  alumnoFaltaEl.textContent = `Falta: ${alumno.estado === "ausente" ? "Si" : "No"}`;
  alumnoJustEl.textContent = `Justificacion: ${alumno.justificacion || "-"}`;
  alumnoRegEl.textContent = `Ultimo registro: ${alumno.ultimoRegistro || "Sin registro"}`;
  alumnoQrEl.src = qrUrlDesdeLink(linkAsistencia);
  alumnoLinkEl.href = linkAsistencia;

  const resumen = await cargarResumenPersonal(grupo.id, alumno.codigo);
  misPresenciasEl.textContent = String(resumen.presentes || 0);
  misFaltasEl.textContent = String(resumen.faltas || 0);
  misJustificadosEl.textContent = String(resumen.justificados || 0);
}

function generarCodigoUnico(grupo) {
  const prefijo = (grupo.nombre || "GRUPO").replace(/\s+/g, "").toUpperCase();
  const existentes = new Set(grupo.alumnos.map((a) => a.codigo));
  let n = grupo.alumnos.length + 1;
  while (existentes.has(`${prefijo}-${String(n).padStart(3, "0")}`)) n += 1;
  return `${prefijo}-${String(n).padStart(3, "0")}`;
}

function renderProfesorPage() {
  const escuelaInput = document.getElementById("escuelaInput");
  if (!escuelaInput) return;

  const loginPanel = document.getElementById("loginPanel");
  const panelProfesor = document.getElementById("panelProfesor");
  const loginUsuario = document.getElementById("loginUsuario");
  const loginClave = document.getElementById("loginClave");
  const loginBtn = document.getElementById("loginBtn");
  const logoutBtn = document.getElementById("logoutBtn");
  const loginAviso = document.getElementById("loginAviso");

  const docenteInput = document.getElementById("docenteInput");
  const grupoInput = document.getElementById("grupoInput");
  const grupoSelect = document.getElementById("grupoSelect");
  const nuevoGrupoInput = document.getElementById("nuevoGrupoInput");
  const crearGrupoBtn = document.getElementById("crearGrupoBtn");
  const inicioInput = document.getElementById("inicioInput");
  const finInput = document.getElementById("finInput");
  const guardarConfigBtn = document.getElementById("guardarConfigBtn");
  const alumnoInput = document.getElementById("alumnoInput");
  const agregarAlumnoBtn = document.getElementById("agregarAlumnoBtn");
  const buscarAlumnoInput = document.getElementById("buscarAlumnoInput");
  const avisoEl = document.getElementById("profAviso");
  const listaEl = document.getElementById("profLista");

  const historialFechaInput = document.getElementById("historialFechaInput");
  const verHistorialBtn = document.getElementById("verHistorialBtn");
  const exportCsvBtn = document.getElementById("exportCsvBtn");
  const exportPdfBtn = document.getElementById("exportPdfBtn");
  const historialBody = document.getElementById("historialBody");

  const totalEl = document.getElementById("profTotal");
  const presentesEl = document.getElementById("profPresentes");
  const faltasEl = document.getElementById("profFaltas");
  const justificadosEl = document.getElementById("profJustificados");
  const btnFiltroTotal = document.getElementById("btnFiltroTotal");
  const btnFiltroPresentes = document.getElementById("btnFiltroPresentes");
  const btnFiltroFaltas = document.getElementById("btnFiltroFaltas");
  const btnFiltroJustificados = document.getElementById("btnFiltroJustificados");

  let filtro = "";
  let filtroEstado = "total";

  const grupoActivo = () => getGrupoActivo();

  const setAuthUI = () => {
    const ok = sessionStorage.getItem(PROF_AUTH_KEY) === "1";
    if (ok) {
      panelProfesor.classList.remove("oculto");
      loginPanel.classList.remove("oculto");
      loginAviso.textContent = "Sesion activa";
    } else {
      panelProfesor.classList.add("oculto");
      loginPanel.classList.remove("oculto");
      loginAviso.textContent = "Inicia sesion para administrar";
    }
  };

  const guardarYRender = async (mensaje) => {
    await persistirDatos();
    await sincronizarAsistenciasHoy(grupoActivo());
    render();
    if (mensaje) avisoEl.textContent = mensaje;
  };

  const setEstado = async (id, estado, justificacion = "") => {
    const grupo = grupoActivo();
    if (!grupo) return;

    grupo.alumnos = grupo.alumnos.map((a) => {
      if (a.id !== id) return a;
      return {
        ...a,
        estado,
        justificacion,
        ultimoRegistro: estado === "presente" ? fechaHoraAhora() : a.ultimoRegistro
      };
    });
    await guardarYRender("Asistencia actualizada.");
  };

  const renderHistorial = (rows) => {
    historialBody.innerHTML = "";
    rows.forEach((r) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>${r.nombre || ""}</td>
        <td>${r.codigo || ""}</td>
        <td>${r.estado || ""}</td>
        <td>${r.justificacion || ""}</td>
        <td>${r.registrado_en || ""}</td>
      `;
      historialBody.appendChild(tr);
    });
  };

  const cargarHistorial = async () => {
    const grupo = grupoActivo();
    if (!grupo) return;

    const fecha = historialFechaInput.value || fechaHoyISO();
    try {
      const res = await fetch(`${ASISTENCIAS_API_URL}?fecha=${encodeURIComponent(fecha)}&grupoId=${encodeURIComponent(grupo.id)}`);
      const json = await res.json();
      if (!json.ok) throw new Error();
      renderHistorial(json.data || []);
    } catch {
      avisoEl.textContent = "No se pudo cargar historial.";
      renderHistorial([]);
    }
  };

  const render = () => {
    const grupo = grupoActivo();
    if (!grupo) return;

    escuelaInput.value = state.meta.escuela;
    docenteInput.value = state.meta.docente;
    grupoInput.value = grupo.nombre;
    inicioInput.value = grupo.horario.inicio;
    finInput.value = grupo.horario.fin;
    if (!historialFechaInput.value) historialFechaInput.value = fechaHoyISO();

    grupoSelect.innerHTML = "";
    state.grupos.forEach((g) => {
      const opt = document.createElement("option");
      opt.value = g.id;
      opt.textContent = g.nombre;
      if (g.id === state.grupoActivoId) opt.selected = true;
      grupoSelect.appendChild(opt);
    });

    const q = filtro.trim().toLowerCase();
    const alumnosFiltrados = grupo.alumnos.filter((a) => {
      const okEstado = filtroEstado === "total" ? true : a.estado === filtroEstado;
      if (!okEstado) return false;
      if (!q) return true;
      return a.nombre.toLowerCase().includes(q) || a.codigo.toLowerCase().includes(q) || a.id.toLowerCase().includes(q);
    });

    listaEl.innerHTML = "";
    alumnosFiltrados.forEach((alumno) => {
      const li = document.createElement("li");
      const info = document.createElement("div");
      info.className = "info";
      info.innerHTML = `
        <span class="nombre">${alumno.nombre}</span>
        <span class="meta-linea">Codigo: ${alumno.codigo}</span>
        <span class="estado ${alumno.estado}">${textoEstado(alumno.estado)}</span>
        <span class="meta-linea">Falta: ${alumno.estado === "ausente" ? "Si" : "No"}</span>
        <span class="meta-linea">Justificacion: ${alumno.justificacion || "-"}</span>
        <span class="meta-linea">Ultimo registro: ${alumno.ultimoRegistro || "Sin registro"}</span>
      `;

      const acciones = document.createElement("div");
      acciones.className = "acciones";
      const linkAsistencia = urlRegistro(alumno.codigo, grupo.id);

      const qr = document.createElement("img");
      qr.className = "qr-img";
      qr.src = qrUrlDesdeLink(linkAsistencia);
      qr.alt = `QR ${alumno.nombre}`;

      const enlace = document.createElement("a");
      enlace.className = "enlace";
      enlace.href = linkAsistencia;
      enlace.textContent = "Abrir link";

      const mkBtn = (txt, cls, fn) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = cls;
        b.textContent = txt;
        b.addEventListener("click", fn);
        return b;
      };

      const btnCopiar = mkBtn("Copiar link", "btn-mid", async () => {
        try { await copiarTexto(linkAsistencia); avisoEl.textContent = "Link copiado."; }
        catch { avisoEl.textContent = "No se pudo copiar."; }
      });

      const btnPresente = mkBtn("Presente", "btn-ok", () => setEstado(alumno.id, "presente"));
      const btnAusente = mkBtn("Ausente", "btn-warn", () => setEstado(alumno.id, "ausente", ""));
      const btnQuitar = mkBtn("Quitar falta", "btn-ok", () => setEstado(alumno.id, "presente", ""));
      const btnJust = mkBtn("Justificar", "btn-mid", async () => {
        const texto = prompt("Escribe justificacion:", alumno.justificacion || "");
        if (texto === null) return;
        await setEstado(alumno.id, "justificado", texto.trim());
      });
      const btnEditar = mkBtn("Editar", "btn-mid", async () => {
        const nn = prompt("Editar nombre:", alumno.nombre);
        if (nn === null) return;
        const nc = prompt("Editar codigo unico:", alumno.codigo);
        if (nc === null) return;
        const nombre = nn.trim();
        const codigo = nc.trim();
        if (!nombre || !codigo) { avisoEl.textContent = "Nombre y codigo son obligatorios."; return; }

        grupo.alumnos = grupo.alumnos.map((a) => (a.id === alumno.id ? { ...a, nombre, codigo } : a));
        await guardarYRender("Alumno editado.");
      });
      const btnEliminar = mkBtn("Eliminar", "btn-danger", async () => {
        grupo.alumnos = grupo.alumnos.filter((a) => a.id !== alumno.id);
        await guardarYRender("Alumno eliminado.");
      });

      acciones.append(qr, enlace, btnCopiar, btnPresente, btnAusente, btnQuitar, btnJust, btnEditar, btnEliminar);
      li.append(info, acciones);
      listaEl.appendChild(li);
    });

    const presentes = grupo.alumnos.filter((a) => a.estado === "presente").length;
    const faltas = grupo.alumnos.filter((a) => a.estado === "ausente").length;
    const justificados = grupo.alumnos.filter((a) => a.estado === "justificado").length;

    totalEl.textContent = String(grupo.alumnos.length);
    presentesEl.textContent = String(presentes);
    faltasEl.textContent = String(faltas);
    justificadosEl.textContent = String(justificados);

    btnFiltroTotal.classList.toggle("activo", filtroEstado === "total");
    btnFiltroPresentes.classList.toggle("activo", filtroEstado === "presente");
    btnFiltroFaltas.classList.toggle("activo", filtroEstado === "ausente");
    btnFiltroJustificados.classList.toggle("activo", filtroEstado === "justificado");
  };

  loginBtn.addEventListener("click", async () => {
    const usuario = (loginUsuario.value || "").trim();
    const clave = (loginClave.value || "").trim();
    if (!usuario || !clave) { loginAviso.textContent = "Escribe usuario y clave."; return; }

    try {
      const res = await fetch(LOGIN_API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ usuario, clave })
      });
      const json = await res.json();
      if (!json.ok) throw new Error();

      sessionStorage.setItem(PROF_AUTH_KEY, "1");
      loginAviso.textContent = "Acceso correcto.";
      setAuthUI();
      render();
      await cargarHistorial();
    } catch {
      loginAviso.textContent = "Usuario o clave incorrectos.";
    }
  });

  logoutBtn.addEventListener("click", () => {
    sessionStorage.removeItem(PROF_AUTH_KEY);
    setAuthUI();
  });

  guardarConfigBtn.addEventListener("click", async () => {
    const grupo = grupoActivo();
    const escuela = escuelaInput.value.trim();
    const docente = docenteInput.value.trim();
    const nombreGrupo = grupoInput.value.trim();
    const inicio = inicioInput.value;
    const fin = finInput.value;

    if (!escuela || !docente || !nombreGrupo) { avisoEl.textContent = "Escuela, docente y grupo son obligatorios."; return; }
    if (!inicio || !fin || inicio >= fin) { avisoEl.textContent = "Horario QR invalido."; return; }

    state.meta = { escuela, docente };
    grupo.nombre = nombreGrupo;
    grupo.horario = { inicio, fin };
    await guardarYRender("Configuracion guardada.");
  });

  grupoSelect.addEventListener("change", async (e) => {
    state.grupoActivoId = e.target.value;
    await persistirDatos();
    render();
    await cargarHistorial();
  });

  crearGrupoBtn.addEventListener("click", async () => {
    const nombre = (nuevoGrupoInput.value || "").trim();
    if (!nombre) { avisoEl.textContent = "Escribe el nombre del nuevo grupo."; return; }
    if (state.grupos.some((g) => g.nombre.toLowerCase() === nombre.toLowerCase())) { avisoEl.textContent = "Ese grupo ya existe."; return; }

    const baseHorario = grupoActivo()?.horario || { inicio: "07:00", fin: "07:20" };
    const nuevo = {
      id: `grp-${Date.now()}-${Math.random().toString(16).slice(2)}`,
      nombre,
      horario: { ...baseHorario },
      alumnos: []
    };

    state.grupos.push(nuevo);
    state.grupoActivoId = nuevo.id;
    nuevoGrupoInput.value = "";
    await guardarYRender("Nuevo grupo creado.");
    await cargarHistorial();
  });

  agregarAlumnoBtn.addEventListener("click", async () => {
    const grupo = grupoActivo();
    const nombre = alumnoInput.value.trim();
    if (!nombre) { avisoEl.textContent = "Escribe un nombre de alumno."; return; }

    grupo.alumnos.push({
      id: `alu-${Date.now()}-${Math.random().toString(16).slice(2)}`,
      nombre,
      codigo: generarCodigoUnico(grupo),
      estado: "ausente",
      justificacion: "",
      ultimoRegistro: ""
    });

    alumnoInput.value = "";
    await guardarYRender("Alumno agregado con codigo, QR y enlace.");
  });

  alumnoInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") agregarAlumnoBtn.click();
  });

  buscarAlumnoInput.addEventListener("input", (e) => {
    filtro = e.target.value || "";
    render();
  });

  btnFiltroTotal.addEventListener("click", () => { filtroEstado = "total"; render(); });
  btnFiltroPresentes.addEventListener("click", () => { filtroEstado = "presente"; render(); });
  btnFiltroFaltas.addEventListener("click", () => { filtroEstado = "ausente"; render(); });
  btnFiltroJustificados.addEventListener("click", () => { filtroEstado = "justificado"; render(); });

  verHistorialBtn.addEventListener("click", cargarHistorial);

  exportCsvBtn.addEventListener("click", () => {
    const grupo = grupoActivo();
    const fecha = historialFechaInput.value || fechaHoyISO();
    const url = `${EXPORT_API_URL}?format=csv&fecha=${encodeURIComponent(fecha)}&grupoId=${encodeURIComponent(grupo.id)}`;
    window.open(url, "_blank");
  });

  exportPdfBtn.addEventListener("click", () => {
    const grupo = grupoActivo();
    const fecha = historialFechaInput.value || fechaHoyISO();
    const url = `${EXPORT_API_URL}?format=pdf&fecha=${encodeURIComponent(fecha)}&grupoId=${encodeURIComponent(grupo.id)}`;
    window.open(url, "_blank");
  });

  setAuthUI();
  if (sessionStorage.getItem(PROF_AUTH_KEY) === "1") {
    render();
    cargarHistorial();
  }
}

async function init() {
  state = await cargarDatos();

  const avisoAlumnos = document.getElementById("avisoRegistro");
  if (avisoAlumnos) {
    await procesarRegistroAutomatico(avisoAlumnos);
    await renderAlumnoPage();
  }

  renderProfesorPage();
}

init();


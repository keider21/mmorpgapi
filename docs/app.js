'use strict';

// ---- Configuración de los avisos ----
const AVISO_INICIAL_MIN = 120; // primer aviso: 2 horas antes
const INTERVALO_MIN = 5;       // después: cada 5 minutos
const CLAVE = 'agenda.eventos.v1';

// Minutos antes del evento en que se avisa: 120, 115, 110, ..., 5, 0
const OFFSETS = [];
for (let m = AVISO_INICIAL_MIN; m >= 0; m -= INTERVALO_MIN) OFFSETS.push(m);

const ICONOS = { reunion: '🤝', carrera: '🏃', cita: '🩺', clase: '📚', otro: '📌' };
const MIN = 60 * 1000;

const $ = (id) => document.getElementById(id);
let eventos = cargar();
let swReg = null;
let audioCtx = null;

// Dentro de la app Android existe window.AgendaNativa: las alarmas las programa
// el teléfono y avisan aunque la app esté cerrada.
const NATIVA = window.AgendaNativa || null;
let firmaSincronizada = null;
let modoPermiso = 'notif';

// ---------- Almacenamiento ----------
function cargar() {
  try {
    const datos = JSON.parse(localStorage.getItem(CLAVE) || '[]');
    return Array.isArray(datos) ? datos : [];
  } catch {
    return [];
  }
}

function guardar() {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(eventos));
  } catch (e) {
    console.warn('No se pudo guardar', e);
  }
  sincronizarNativa();
}

// Envía la lista a Android solo si cambió algo que afecte a las alarmas.
function sincronizarNativa(forzar = false) {
  if (!NATIVA) return;
  const lista = eventos.map(({ id, titulo, tipo, notas, inicio }) => ({ id, titulo, tipo, notas, inicio }));
  const firma = JSON.stringify(lista);
  if (!forzar && firma === firmaSincronizada) return;
  firmaSincronizada = firma;
  try { NATIVA.sincronizar(firma); } catch (e) { console.warn(e); }
}

// ---------- Formato ----------
function formatoFecha(ms) {
  return new Date(ms).toLocaleString('es', {
    weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit',
  });
}

function formatoFalta(msRestantes) {
  if (msRestantes <= 0) return '¡Es ahora!';
  const totalMin = Math.ceil(msRestantes / MIN);
  const d = Math.floor(totalMin / 1440);
  const h = Math.floor((totalMin % 1440) / 60);
  const m = totalMin % 60;
  const partes = [];
  if (d) partes.push(`${d} d`);
  if (h) partes.push(`${h} h`);
  if (m || !partes.length) partes.push(`${m} min`);
  return 'Faltan ' + partes.join(' ');
}

// ---------- Lista ----------
function pintar() {
  const lista = $('lista');
  const tpl = $('tplEvento');
  const ahora = Date.now();
  lista.replaceChildren();

  const ordenados = [...eventos].sort((a, b) => a.inicio - b.inicio);
  for (const ev of ordenados) {
    const nodo = tpl.content.firstElementChild.cloneNode(true);
    const resta = ev.inicio - ahora;
    nodo.querySelector('.icono').textContent = ICONOS[ev.tipo] || '📌';
    nodo.querySelector('.t').textContent = ev.titulo;
    nodo.querySelector('.cuando').textContent = formatoFecha(ev.inicio);
    nodo.querySelector('.notas').textContent = ev.notas || '';
    nodo.querySelector('.falta').textContent =
      resta < -5 * MIN ? 'Ya pasó' : formatoFalta(resta);
    if (resta < -5 * MIN) nodo.classList.add('pasado');
    else if (resta <= AVISO_INICIAL_MIN * MIN) nodo.classList.add('pronto');

    nodo.querySelector('.borrar').addEventListener('click', () => borrar(ev.id));
    nodo.querySelector('.ics').addEventListener('click', () => descargarIcs(ev));
    lista.appendChild(nodo);
  }
  $('vacio').hidden = eventos.length > 0;
}

function borrar(id) {
  const ev = eventos.find((e) => e.id === id);
  if (!ev || !confirm(`¿Borrar "${ev.titulo}"?`)) return;
  eventos = eventos.filter((e) => e.id !== id);
  guardar();
  pintar();
}

// ---------- Formulario ----------
function prepararFormulario() {
  const ahora = new Date();
  const local = new Date(ahora.getTime() - ahora.getTimezoneOffset() * MIN);
  $('fecha').value = local.toISOString().slice(0, 10);
  $('fecha').min = local.toISOString().slice(0, 10);

  $('form').addEventListener('submit', (e) => {
    e.preventDefault();
    desbloquearAudio();
    const [y, mo, d] = $('fecha').value.split('-').map(Number);
    const [h, mi] = $('hora').value.split(':').map(Number);
    const inicio = new Date(y, mo - 1, d, h, mi).getTime();
    if (Number.isNaN(inicio)) return;
    if (inicio < Date.now() - MIN && !confirm('Esa hora ya pasó. ¿Agendar igualmente?')) return;

    eventos.push({
      id: (crypto.randomUUID && crypto.randomUUID()) || String(Date.now() + Math.random()),
      titulo: $('titulo').value.trim(),
      tipo: $('tipo').value,
      notas: $('notas').value.trim(),
      inicio,
      ultimoAviso: null, // minutos-antes del último aviso enviado
    });
    guardar();
    $('titulo').value = '';
    $('notas').value = '';
    $('hora').value = '';
    pintar();
    revisar();
    pedirPermisoSiHaceFalta();
  });
}

// ---------- Permisos y notificaciones ----------
function actualizarAvisoPermiso() {
  if (NATIVA) {
    let st = { notif: true, pantalla: true };
    try { st = JSON.parse(NATIVA.estadoPermisos()); } catch { /* versión antigua */ }
    const texto = $('permiso').querySelector('p');
    if (!st.notif) {
      modoPermiso = 'notif';
      texto.textContent = 'Activa las notificaciones para que suenen las alarmas.';
      $('btnPermiso').textContent = '🔔 Activar notificaciones';
    } else if (!st.pantalla) {
      modoPermiso = 'pantalla';
      texto.textContent = 'Para que la alarma salga en pantalla completa con el teléfono bloqueado, ' +
        'activa “Notificaciones de pantalla completa” para Mi Agenda.';
      $('btnPermiso').textContent = '📱 Permitir pantalla completa';
    }
    $('permiso').hidden = st.notif && st.pantalla;
    return;
  }
  const soportado = 'Notification' in window;
  $('permiso').hidden = !soportado || Notification.permission === 'granted';
  if (soportado && Notification.permission === 'denied') {
    $('permiso').querySelector('p').textContent =
      'Las notificaciones están bloqueadas. Actívalas en los ajustes del navegador para esta página.';
    $('btnPermiso').hidden = true;
  }
}

window.actualizarAvisoPermiso = actualizarAvisoPermiso;

async function pedirPermisoSiHaceFalta() {
  if (NATIVA) return actualizarAvisoPermiso();
  if ('Notification' in window && Notification.permission === 'default') {
    await Notification.requestPermission();
  }
  actualizarAvisoPermiso();
}

async function notificar(titulo, cuerpo, tag) {
  // 1) Alerta dentro de la app (siempre)
  $('alertaTitulo').textContent = titulo;
  $('alertaTexto').textContent = cuerpo;
  $('alerta').hidden = false;
  document.title = '⏰ ' + titulo;
  if (NATIVA) return; // en Android la notificación (con sonido) la manda el sistema
  sonar();
  if (navigator.vibrate) navigator.vibrate([300, 150, 300, 150, 300]);

  // 2) Notificación del sistema
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const opciones = {
    body: cuerpo,
    tag,
    renotify: true,
    requireInteraction: true,
    icon: 'icon.svg',
    badge: 'icon.svg',
    vibrate: [300, 150, 300],
  };
  try {
    if (swReg) await swReg.showNotification(titulo, opciones);
    else new Notification(titulo, opciones);
  } catch (e) {
    try { new Notification(titulo, opciones); } catch { /* sin notificaciones */ }
  }
}

// ---------- Sonido ----------
function desbloquearAudio() {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
  } catch { /* sin audio */ }
}

function sonar() {
  if (!audioCtx) return;
  const t0 = audioCtx.currentTime;
  [0, 0.35, 0.7].forEach((retraso) => {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.0001, t0 + retraso);
    gain.gain.exponentialRampToValueAtTime(0.3, t0 + retraso + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + retraso + 0.25);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(t0 + retraso);
    osc.stop(t0 + retraso + 0.3);
  });
}

// ---------- Motor de avisos ----------
// Devuelve el aviso que toca ahora (minutos antes), o null si no toca ninguno.
function avisoQueToca(ev, ahora) {
  let toca = null;
  for (const off of OFFSETS) {
    if (ahora >= ev.inicio - off * MIN) toca = off; // OFFSETS va de mayor a menor
  }
  return toca;
}

function revisar() {
  const ahora = Date.now();
  let cambios = false;

  for (const ev of eventos) {
    // Si abriste la app mucho después de la hora, no avisamos de algo viejo.
    if (ahora > ev.inicio + 2 * MIN) {
      if (ev.ultimoAviso !== 0) { ev.ultimoAviso = 0; cambios = true; }
      continue;
    }
    const toca = avisoQueToca(ev, ahora);
    if (toca === null) continue;
    if (ev.ultimoAviso !== null && toca >= ev.ultimoAviso) continue; // ya avisado

    ev.ultimoAviso = toca;
    cambios = true;
    const icono = ICONOS[ev.tipo] || '📌';
    const hora = new Date(ev.inicio).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
    const titulo = `${icono} ${ev.titulo}`;
    const cuerpo = toca === 0
      ? `¡Es ahora! (${hora})${ev.notas ? ' · ' + ev.notas : ''}`
      : `${formatoFalta(ev.inicio - ahora)} · a las ${hora}${ev.notas ? ' · ' + ev.notas : ''}`;
    notificar(titulo, cuerpo, ev.id);
  }

  // Limpieza: borra eventos que pasaron hace más de 1 día
  const antes = eventos.length;
  eventos = eventos.filter((e) => e.inicio > ahora - 24 * 60 * MIN);
  if (eventos.length !== antes) cambios = true;

  if (cambios) guardar();
  pintar();
}

// ---------- Exportar a calendario (.ics) ----------
function icsFecha(ms) {
  return new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

function icsTexto(s) {
  return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

function descargarIcs(ev) {
  const lineas = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Mi Agenda//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${ev.id}@mi-agenda`,
    `DTSTAMP:${icsFecha(Date.now())}`,
    `DTSTART:${icsFecha(ev.inicio)}`,
    `DTEND:${icsFecha(ev.inicio + 60 * MIN)}`,
    `SUMMARY:${icsTexto((ICONOS[ev.tipo] || '') + ' ' + ev.titulo)}`,
  ];
  if (ev.notas) lineas.push(`DESCRIPTION:${icsTexto(ev.notas)}`);
  for (const off of OFFSETS) {
    lineas.push(
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${icsTexto(off ? `Faltan ${off} min: ${ev.titulo}` : `¡Es ahora!: ${ev.titulo}`)}`,
      `TRIGGER:-PT${off}M`,
      'END:VALARM',
    );
  }
  lineas.push('END:VEVENT', 'END:VCALENDAR');

  const blob = new Blob([lineas.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const nombre = ev.titulo.replace(/[^\w\- áéíóúñÁÉÍÓÚÑ]/g, '').trim().slice(0, 40);
  a.download = (nombre || 'evento') + '.ics';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

// ---------- Arranque ----------
async function iniciar() {
  prepararFormulario();
  actualizarAvisoPermiso();

  if (NATIVA) {
    document.body.classList.add('nativa');
    $('btnPermiso').addEventListener('click', () => {
      if (modoPermiso === 'pantalla') NATIVA.activarPantallaCompleta();
      else NATIVA.activarNotificaciones();
    });
    $('btnProbar').addEventListener('click', () => NATIVA.probar());
    sincronizarNativa(true);
  } else {
    $('btnPermiso').addEventListener('click', () => { desbloquearAudio(); pedirPermisoSiHaceFalta(); });
  }
  $('btnCerrarAlerta').addEventListener('click', () => {
    $('alerta').hidden = true;
    document.title = 'Mi Agenda';
  });
  document.addEventListener('click', desbloquearAudio, { once: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) revisar(); });

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    try { swReg = await navigator.serviceWorker.register('sw.js'); } catch (e) { console.warn(e); }
  }

  revisar();
  setInterval(revisar, 15 * 1000);
}

iniciar();

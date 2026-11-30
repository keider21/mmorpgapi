'use strict';

// ---- Configuración de los avisos ----
const AVISO_INICIAL_MIN = 120; // primer aviso: 2 horas antes
const INTERVALO_MIN = 5;       // después: cada 5 minutos
const CLAVE = 'agenda.eventos.v1';

// Minutos antes del evento en que se avisa: 120, 115, 110, ..., 5, 0
const OFFSETS = [];
for (let m = AVISO_INICIAL_MIN; m >= 0; m -= INTERVALO_MIN) OFFSETS.push(m);

const DURACION_DEF = 60; // minutos, para eventos sin duración guardada
const MARGEN_MIN = 30;   // avisa si entre dos citas quedan menos de 30 min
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

// ---------- Utilidades de fecha ----------
const duracion = (ev) => ev.duracion || DURACION_DEF;
const fin = (ev) => ev.inicio + duracion(ev) * MIN;
const dos = (n) => String(n).padStart(2, '0');

function claveDia(fechaOms) {
  const d = new Date(fechaOms);
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}

function horaCorta(ms) {
  return new Date(ms).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
}

function rango(ev) {
  return `${horaCorta(ev.inicio)} – ${horaCorta(fin(ev))}`;
}

function eventosDelDia(clave) {
  return eventos.filter((e) => claveDia(e.inicio) === clave).sort((a, b) => a.inicio - b.inicio);
}

// ---------- Calendario para elegir el día ----------
const hoy = new Date();
let mesVisto = { y: hoy.getFullYear(), m: hoy.getMonth() };

function pintarCalendario() {
  const { y, m } = mesVisto;
  const titulo = new Date(y, m, 1).toLocaleDateString('es', { month: 'long', year: 'numeric' });
  $('mesTitulo').textContent = titulo.charAt(0).toUpperCase() + titulo.slice(1);
  $('mesAnt').disabled = y < hoy.getFullYear() || (y === hoy.getFullYear() && m <= hoy.getMonth());

  const porDia = new Map();
  for (const ev of eventos) {
    const k = claveDia(ev.inicio);
    porDia.set(k, (porDia.get(k) || 0) + 1);
  }

  const claveHoy = claveDia(Date.now());
  const elegido = $('fecha').value;
  const huecos = (new Date(y, m, 1).getDay() + 6) % 7; // semana empieza en lunes
  const diasMes = new Date(y, m + 1, 0).getDate();
  const cont = $('calDias');
  cont.replaceChildren();

  for (let i = 0; i < huecos; i++) cont.appendChild(document.createElement('span'));
  for (let d = 1; d <= diasMes; d++) {
    const clave = `${y}-${dos(m + 1)}-${dos(d)}`;
    const n = porDia.get(clave) || 0;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'dia';
    if (clave === claveHoy) b.classList.add('hoy');
    if (clave === elegido) b.classList.add('sel');
    b.disabled = clave < claveHoy;
    const num = document.createElement('span');
    num.textContent = d;
    b.appendChild(num);
    if (n) {
      const marca = document.createElement('span');
      marca.className = 'cuenta';
      marca.textContent = n;
      b.appendChild(marca);
      b.classList.add('ocupado');
    }
    b.setAttribute('aria-label', `${d}${n ? `, ${n} ${n === 1 ? 'cita' : 'citas'}` : ''}`);
    b.addEventListener('click', () => elegirDia(clave));
    cont.appendChild(b);
  }
}

function cambiarMes(delta) {
  const d = new Date(mesVisto.y, mesVisto.m + delta, 1);
  mesVisto = { y: d.getFullYear(), m: d.getMonth() };
  pintarCalendario();
}

function elegirDia(clave) {
  $('fecha').value = clave;
  pintarCalendario();
  pintarDia();
}

// Lo que el usuario está a punto de agendar (o null si falta la hora).
function propuesta() {
  if (!$('fecha').value || !$('hora').value) return null;
  const [y, mo, d] = $('fecha').value.split('-').map(Number);
  const [h, mi] = $('hora').value.split(':').map(Number);
  const inicio = new Date(y, mo - 1, d, h, mi).getTime();
  if (Number.isNaN(inicio)) return null;
  return { inicio, duracion: Number($('duracion').value) || DURACION_DEF };
}

function choquesDe(p) {
  return eventos.filter((e) => p.inicio < fin(e) && e.inicio < fin(p));
}

function cercanosDe(p) {
  const margen = MARGEN_MIN * MIN;
  return eventos.filter((e) => {
    if (p.inicio < fin(e) && e.inicio < fin(p)) return false;
    const hueco = e.inicio >= fin(p) ? e.inicio - fin(p) : p.inicio - fin(e);
    return hueco < margen;
  });
}

// Lista de "ese día" + aviso de choque de horas.
function pintarDia() {
  const clave = $('fecha').value;
  const [y, mo, d] = clave.split('-').map(Number);
  const nombre = new Date(y, mo - 1, d).toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' });
  const delDia = eventosDelDia(clave);
  $('diaTitulo').textContent = delDia.length
    ? `El ${nombre} ya tienes:`
    : `El ${nombre} no tienes nada agendado ✅`;

  const p = propuesta();
  const choques = p ? choquesDe(p) : [];
  const cercanos = p ? cercanosDe(p) : [];

  const lista = $('diaLista');
  lista.replaceChildren();
  for (const ev of delDia) {
    const li = document.createElement('li');
    if (choques.includes(ev)) li.classList.add('choca');
    else if (cercanos.includes(ev)) li.classList.add('cerca');
    const h = document.createElement('span');
    h.className = 'hora';
    h.textContent = rango(ev);
    const t = document.createElement('span');
    t.textContent = `${ICONOS[ev.tipo] || '📌'} ${ev.titulo}`;
    li.append(h, t);
    lista.appendChild(li);
  }

  const caja = $('choque');
  if (!p) { caja.hidden = true; return; }
  caja.hidden = false;
  const nombres = (arr) => arr.map((e) => `“${e.titulo}” (${rango(e)})`).join(', ');
  if (choques.length) {
    caja.className = 'choque mal';
    caja.textContent = `⚠️ Choca con ${nombres(choques)}. Elige otra hora.`;
  } else if (cercanos.length) {
    caja.className = 'choque ojo';
    caja.textContent = `Ojo: queda menos de ${MARGEN_MIN} min de margen con ${nombres(cercanos)}.`;
  } else {
    caja.className = 'choque bien';
    caja.textContent = `✅ De ${horaCorta(p.inicio)} a ${horaCorta(fin(p))} estás libre.`;
  }
}

// ---------- Lista ----------
function pintar() {
  pintarCalendario();
  pintarDia();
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
    nodo.querySelector('.cuando').textContent = `${formatoFecha(ev.inicio)} – ${horaCorta(fin(ev))}`;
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
  $('fecha').value = claveDia(Date.now());
  $('mesAnt').addEventListener('click', () => cambiarMes(-1));
  $('mesSig').addEventListener('click', () => cambiarMes(1));
  for (const id of ['hora', 'duracion']) {
    $(id).addEventListener('input', pintarDia);
    $(id).addEventListener('change', pintarDia);
  }

  $('form').addEventListener('submit', (e) => {
    e.preventDefault();
    desbloquearAudio();
    const p = propuesta();
    if (!p) return;
    const { inicio } = p;
    if (inicio < Date.now() - MIN && !confirm('Esa hora ya pasó. ¿Agendar igualmente?')) return;
    const choques = choquesDe(p);
    if (choques.length) {
      const lista = choques.map((e) => `• ${e.titulo} (${rango(e)})`).join('\n');
      if (!confirm(`A esa hora ya tienes:\n${lista}\n\n¿Agendar igualmente?`)) return;
    }

    eventos.push({
      id: (crypto.randomUUID && crypto.randomUUID()) || String(Date.now() + Math.random()),
      titulo: $('titulo').value.trim(),
      tipo: $('tipo').value,
      notas: $('notas').value.trim(),
      inicio,
      duracion: p.duracion,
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
    `DTEND:${icsFecha(fin(ev))}`,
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

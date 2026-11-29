# 📅 Mi Agenda

App web sencilla para no olvidarte de nada: agendas una reunión, una carrera, una cita…
y te avisa **2 horas antes** y luego **cada 5 minutos** hasta que llegue la hora.

## Cómo usarla

1. Abre `index.html` desde un servidor (ver abajo) en el móvil o el ordenador.
2. Pulsa **🔔 Activar notificaciones**.
3. Escribe qué es, el tipo, la fecha y la hora → **Agendar**.
4. Recibirás avisos a: 2 h, 1 h 55, 1 h 50 … 10 min, 5 min y "¡Es ahora!".

Cada aviso suena, vibra (en móvil), muestra una alerta en la app y una notificación del sistema.
Los eventos se guardan en tu navegador (no se envían a ningún servidor).

### ⚠️ Si cierras la app

Una app web solo puede avisar mientras está abierta (aunque esté en segundo plano).
Para que te avise **aunque la cierres o apagues la pantalla**, pulsa **📆 Al calendario**
en el evento: se descarga un archivo `.ics` con los mismos avisos y tu calendario del
teléfono (Apple Calendar, Outlook…) se encarga de recordártelo.
*(Google Calendar al importar suele quedarse solo con los primeros 5 avisos.)*

## Ejecutar en local

```bash
python3 -m http.server 8000
# abre http://localhost:8000
```

## Publicarla gratis (GitHub Pages)

En GitHub: **Settings → Pages → Branch: `main` / root → Save**.
En un minuto estará en `https://<tu-usuario>.github.io/<repo>/`.
Ábrela en el móvil y usa *"Añadir a pantalla de inicio"* para tenerla como app.

## Archivos

| Archivo | Para qué |
|---|---|
| `index.html` | La interfaz |
| `styles.css` | Estilos (modo claro/oscuro) |
| `app.js` | Agenda, avisos y exportar a calendario |
| `sw.js` | Service worker: notificaciones y uso sin conexión |
| `manifest.json`, `icon.svg` | Para instalarla como app |

Para cambiar los tiempos, edita al inicio de `app.js`:

```js
const AVISO_INICIAL_MIN = 120; // primer aviso: 2 horas antes
const INTERVALO_MIN = 5;       // después: cada 5 minutos
```

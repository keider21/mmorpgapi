# 📅 Mi Agenda

App para no olvidarte de nada: agendas una reunión, una carrera, una cita…
y te avisa **2 horas antes** y luego **cada 5 minutos** hasta que llegue la hora.

## 📱 App para Android (recomendada)

La app de Android **avisa aunque esté cerrada** o con el teléfono bloqueado
(usa las alarmas del sistema y las vuelve a programar si reinicias el teléfono).

### Instalarla

1. En el teléfono, abre la página **Releases** de este repositorio
   (`https://github.com/keider21/mmorpgapi/releases/latest`).
2. Descarga **MiAgenda.apk** y ábrelo.
3. Si Android pregunta, permite *“Instalar apps de origen desconocido”* para tu navegador.
4. Abre **Mi Agenda** y acepta el permiso de **notificaciones**.
5. Pulsa **“🔔 Probar la alarma ahora”** para comprobar que te llegan.

> Si en tu marca de teléfono (Xiaomi, Samsung, Huawei…) algún aviso no llega:
> *Ajustes → Aplicaciones → Mi Agenda → Batería → Sin restricciones*.

Cada vez que se cambia algo en `android/` o `docs/`, GitHub Actions compila un APK
nuevo y lo publica en Releases. Al instalarlo encima se conservan tus eventos.

## 🌐 Versión web

La misma interfaz está en `docs/` y funciona en cualquier navegador, pero
solo avisa mientras la página está abierta. Para publicarla gratis:
*Settings → Pages → Branch `main` / carpeta `/docs` → Save*.

Probar en local:

```bash
cd docs && python3 -m http.server 8000   # abre http://localhost:8000
```

## Estructura

| Carpeta / archivo | Qué es |
|---|---|
| `docs/` | Interfaz (HTML/CSS/JS). La usan la web y la app Android |
| `android/` | Proyecto Android (Java): alarmas, notificaciones, reinicio |
| `android/app/src/main/java/com/miagenda/app/Avisos.java` | Motor de avisos |
| `.github/workflows/android.yml` | Compila el APK y lo publica en Releases |

### Cambiar los tiempos de aviso

Hay que cambiarlo en dos sitios (web y Android):

- `docs/app.js` → `AVISO_INICIAL_MIN` y `INTERVALO_MIN`
- `android/app/src/main/java/com/miagenda/app/Avisos.java` → las mismas constantes

### Compilar el APK en tu ordenador

Con Android Studio, o con el SDK de Android instalado:

```bash
cd android && ./gradlew assembleRelease
# APK en android/app/build/outputs/apk/release/app-release.apk
```

La firma (`android/app/miagenda.keystore`) es una clave de uso personal incluida
en el repo para que las actualizaciones se instalen encima. No la uses para Google Play.

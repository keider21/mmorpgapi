package com.miagenda.app;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.drawable.Icon;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;

import java.text.DateFormat;
import java.util.Date;
import java.util.List;

/**
 * Motor de avisos: primer aviso 2 horas antes y luego cada 5 minutos hasta la hora.
 * Cada evento tiene programada solo su próxima alarma; al sonar, se programa la siguiente.
 */
final class Avisos {
    static final int AVISO_INICIAL_MIN = 120;
    static final int INTERVALO_MIN = 5;
    // Android no deja cambiar el sonido de un canal ya creado: por eso es un canal nuevo.
    static final String CANAL = "alarma_eventos";
    private static final String CANAL_VIEJO = "avisos_eventos";
    /** Cuánto tiempo suena cada alarma si no la detienes. */
    static final long DURACION_ALARMA_MS = 60_000L;
    private static final long MIN = 60_000L;

    private Avisos() {}

    static void crearCanal(Context c) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        nm.deleteNotificationChannel(CANAL_VIEJO);

        Uri sonido = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
        if (sonido == null) sonido = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
        if (sonido == null) sonido = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);

        NotificationChannel canal = new NotificationChannel(
                CANAL, "Alarmas de eventos", NotificationManager.IMPORTANCE_HIGH);
        canal.setDescription("Suena como alarma 2 horas antes y luego cada 5 minutos");
        // Sonido de ALARMA: usa el volumen de alarma y suena aunque el móvil esté en silencio.
        canal.setSound(sonido, new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build());
        canal.enableVibration(true);
        canal.setVibrationPattern(new long[]{0, 800, 400, 800, 400, 800});
        canal.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        canal.setBypassDnd(true);
        nm.createNotificationChannel(canal);
    }

    /** Android 14+: permiso para mostrar la alarma a pantalla completa con el móvil bloqueado. */
    static boolean pantallaCompletaPermitida(Context c) {
        if (Build.VERSION.SDK_INT >= 34) {
            return c.getSystemService(NotificationManager.class).canUseFullScreenIntent();
        }
        return true;
    }

    static boolean notificacionesActivas(Context c) {
        if (Build.VERSION.SDK_INT >= 33
                && c.checkSelfPermission("android.permission.POST_NOTIFICATIONS")
                != PackageManager.PERMISSION_GRANTED) {
            return false;
        }
        return c.getSystemService(NotificationManager.class).areNotificationsEnabled();
    }

    /** La interfaz cambió la lista: cancela lo anterior y programa lo nuevo. */
    static void sincronizar(Context c, String json) {
        for (Evento e : Almacen.leer(c)) cancelar(c, e.id);
        Almacen.guardar(c, json);
        for (Evento e : Almacen.leer(c)) programar(c, e, AVISO_INICIAL_MIN);
    }

    /** Tras reiniciar el teléfono, cambiar la hora o abrir la app. */
    static void reprogramarTodo(Context c) {
        List<Evento> eventos = Almacen.leer(c);
        for (Evento e : eventos) {
            cancelar(c, e.id);
            programar(c, e, AVISO_INICIAL_MIN);
        }
    }

    /**
     * Programa el próximo aviso del evento que aún no haya pasado,
     * empezando como máximo por {@code maxMinAntes} minutos antes.
     */
    static void programar(Context c, Evento e, int maxMinAntes) {
        long ahora = System.currentTimeMillis();
        int off = maxMinAntes - (maxMinAntes % INTERVALO_MIN);
        for (; off >= 0; off -= INTERVALO_MIN) {
            if (e.inicio - off * MIN > ahora) break;
        }
        if (off < 0) return; // el evento ya llegó

        long cuando = e.inicio - off * MIN;
        PendingIntent pi = intentAviso(c, e.id, off, PendingIntent.FLAG_UPDATE_CURRENT);
        AlarmManager am = c.getSystemService(AlarmManager.class);
        boolean exacta = Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms();
        try {
            if (exacta) {
                // setAlarmClock es lo más fiable: suena aunque el teléfono esté en reposo.
                PendingIntent abrir = PendingIntent.getActivity(c, 0,
                        new Intent(c, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
                am.setAlarmClock(new AlarmManager.AlarmClockInfo(cuando, abrir), pi);
            } else {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, cuando, pi);
            }
        } catch (SecurityException ex) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, cuando, pi);
        }
    }

    static void cancelar(Context c, String id) {
        PendingIntent pi = intentAviso(c, id, 0, PendingIntent.FLAG_NO_CREATE);
        if (pi != null) {
            c.getSystemService(AlarmManager.class).cancel(pi);
            pi.cancel();
        }
    }

    private static PendingIntent intentAviso(Context c, String id, int off, int flags) {
        Intent i = new Intent(c, AvisoReceiver.class)
                .setData(Uri.parse("miagenda://aviso/" + Uri.encode(id)))
                .putExtra(AvisoReceiver.EXTRA_ID, id)
                .putExtra(AvisoReceiver.EXTRA_OFF, off);
        return PendingIntent.getBroadcast(c, 0, i, flags | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Muestra la notificación del evento. */
    static void mostrar(Context c, Evento e, int off) {
        String hora = DateFormat.getTimeInstance(DateFormat.SHORT).format(new Date(e.inicio));
        String notas = e.notas == null || e.notas.isEmpty() ? "" : " · " + e.notas;
        String cuerpo = off == 0
                ? "¡Es ahora! (" + hora + ")" + notas
                : falta(e.inicio - System.currentTimeMillis()) + " · a las " + hora + notas;
        mostrar(c, e.icono() + " " + e.titulo, cuerpo, e.id.hashCode());
    }

    static void mostrar(Context c, String titulo, String cuerpo, int idNotificacion) {
        if (!notificacionesActivas(c)) return;
        crearCanal(c); // por si la app se actualizó y aún no se ha abierto

        // Pantalla de alarma (como la del reloj) cuando el teléfono está bloqueado.
        Intent alarma = new Intent(c, AlarmaActivity.class)
                .putExtra(AlarmaActivity.EXTRA_TITULO, titulo)
                .putExtra(AlarmaActivity.EXTRA_CUERPO, cuerpo)
                .putExtra(AlarmaActivity.EXTRA_NOTIF, idNotificacion)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_USER_ACTION);
        PendingIntent piAlarma = PendingIntent.getActivity(c, idNotificacion, alarma,
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);

        Intent detener = new Intent(c, DetenerReceiver.class)
                .putExtra(DetenerReceiver.EXTRA_NOTIF, idNotificacion);
        PendingIntent piDetener = PendingIntent.getBroadcast(c, idNotificacion, detener,
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);

        Intent abrir = new Intent(c, MainActivity.class)
                .setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(c, idNotificacion, abrir,
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification n = new Notification.Builder(c, CANAL)
                .setSmallIcon(R.drawable.ic_aviso)
                .setContentTitle(titulo)
                .setContentText(cuerpo)
                .setStyle(new Notification.BigTextStyle().bigText(cuerpo))
                .setCategory(Notification.CATEGORY_ALARM)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setColor(0xFF4F46E5)
                .setContentIntent(pi)
                .setFullScreenIntent(piAlarma, true)
                .addAction(new Notification.Action.Builder(
                        Icon.createWithResource(c, R.drawable.ic_aviso), "⏹ Detener", piDetener).build())
                .setAutoCancel(true)
                .setShowWhen(true)
                .setTimeoutAfter(DURACION_ALARMA_MS)
                .build();
        // INSISTENT: el sonido se repite sin parar hasta que la detienes (o pasa 1 minuto).
        n.flags |= Notification.FLAG_INSISTENT;
        try {
            c.getSystemService(NotificationManager.class).notify(idNotificacion, n);
        } catch (SecurityException ignored) {
            // sin permiso de notificaciones
        }
    }

    static String falta(long ms) {
        if (ms <= 0) return "¡Es ahora!";
        long totalMin = (ms + MIN - 1) / MIN;
        long h = totalMin / 60, m = totalMin % 60;
        StringBuilder sb = new StringBuilder("Faltan ");
        if (h > 0) sb.append(h).append(" h");
        if (m > 0 || h == 0) {
            if (h > 0) sb.append(' ');
            sb.append(m).append(" min");
        }
        return sb.toString();
    }
}

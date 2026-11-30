package com.miagenda.app;

import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Botón "Detener" de la notificación: la quita y así deja de sonar. */
public class DetenerReceiver extends BroadcastReceiver {
    static final String EXTRA_NOTIF = "notif";

    @Override
    public void onReceive(Context c, Intent intent) {
        int id = intent.getIntExtra(EXTRA_NOTIF, 0);
        c.getSystemService(NotificationManager.class).cancel(id);
        c.sendBroadcast(new Intent(AlarmaActivity.ACCION_CERRAR).setPackage(c.getPackageName()));
    }
}

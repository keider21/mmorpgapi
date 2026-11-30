package com.miagenda.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Suena una alarma: muestra el aviso y programa el siguiente (5 minutos después). */
public class AvisoReceiver extends BroadcastReceiver {
    static final String EXTRA_ID = "id";
    static final String EXTRA_OFF = "off";

    @Override
    public void onReceive(Context c, Intent intent) {
        String id = intent.getStringExtra(EXTRA_ID);
        int off = intent.getIntExtra(EXTRA_OFF, -1);
        Evento e = Almacen.buscar(c, id);
        if (e == null || off < 0) return; // el evento se borró

        // Si la alarma llegó muy tarde (teléfono apagado, etc.) no avisamos de algo pasado.
        if (System.currentTimeMillis() <= e.inicio + 2 * 60_000L) {
            Avisos.mostrar(c, e, off);
        }
        if (off > 0) Avisos.programar(c, e, off - Avisos.INTERVALO_MIN);
    }
}

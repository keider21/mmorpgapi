package com.miagenda.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Al reiniciar el teléfono, actualizar la app o cambiar la hora: reprograma los avisos. */
public class ArranqueReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent intent) {
        Avisos.reprogramarTodo(c);
    }
}

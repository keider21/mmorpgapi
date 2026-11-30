package com.miagenda.app;

import android.app.Activity;
import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.text.DateFormat;
import java.util.Date;

/** Pantalla de alarma a pantalla completa (también con el teléfono bloqueado). */
public class AlarmaActivity extends Activity {
    static final String EXTRA_TITULO = "titulo";
    static final String EXTRA_CUERPO = "cuerpo";
    static final String EXTRA_NOTIF = "notif";
    static final String ACCION_CERRAR = "com.miagenda.app.CERRAR_ALARMA";

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable cerrar = this::finish;
    private TextView tvHora, tvTitulo, tvCuerpo;
    private int idNotificacion;

    private final BroadcastReceiver receptorCerrar = new BroadcastReceiver() {
        @Override
        public void onReceive(Context c, Intent i) {
            finish();
        }
    };

    @Override
    protected void onCreate(Bundle estado) {
        super.onCreate(estado);
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        } else {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                    | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        float dp = getResources().getDisplayMetrics().density;
        LinearLayout raiz = new LinearLayout(this);
        raiz.setOrientation(LinearLayout.VERTICAL);
        raiz.setGravity(Gravity.CENTER);
        raiz.setBackgroundColor(Color.parseColor("#1E1B4B"));
        int pad = (int) (32 * dp);
        raiz.setPadding(pad, pad, pad, pad);

        TextView icono = texto("⏰", 72, Color.WHITE, false);
        tvHora = texto("", 52, Color.WHITE, true);
        tvTitulo = texto("", 30, Color.WHITE, true);
        tvCuerpo = texto("", 20, Color.parseColor("#C7D2FE"), false);

        Button detener = new Button(this);
        detener.setText("Detener");
        detener.setAllCaps(false);
        detener.setTextSize(24);
        detener.setTypeface(Typeface.DEFAULT_BOLD);
        detener.setTextColor(Color.parseColor("#1E1B4B"));
        GradientDrawable fondo = new GradientDrawable();
        fondo.setColor(Color.WHITE);
        fondo.setCornerRadius(40 * dp);
        detener.setBackground(fondo);
        detener.setOnClickListener(v -> detener());
        LinearLayout.LayoutParams lpBoton = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, (int) (72 * dp));
        lpBoton.topMargin = (int) (48 * dp);

        raiz.addView(icono);
        raiz.addView(tvHora);
        raiz.addView(tvTitulo);
        raiz.addView(tvCuerpo);
        raiz.addView(detener, lpBoton);
        setContentView(raiz);

        IntentFilter filtro = new IntentFilter(ACCION_CERRAR);
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(receptorCerrar, filtro, RECEIVER_NOT_EXPORTED);
        else registerReceiver(receptorCerrar, filtro);

        mostrarDatos(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        mostrarDatos(intent);
    }

    @Override
    protected void onDestroy() {
        handler.removeCallbacks(cerrar);
        unregisterReceiver(receptorCerrar);
        super.onDestroy();
    }

    private void mostrarDatos(Intent i) {
        idNotificacion = i.getIntExtra(EXTRA_NOTIF, 0);
        tvHora.setText(DateFormat.getTimeInstance(DateFormat.SHORT).format(new Date()));
        tvTitulo.setText(i.getStringExtra(EXTRA_TITULO));
        tvCuerpo.setText(i.getStringExtra(EXTRA_CUERPO));
        handler.removeCallbacks(cerrar);
        handler.postDelayed(cerrar, Avisos.DURACION_ALARMA_MS);
    }

    private void detener() {
        getSystemService(NotificationManager.class).cancel(idNotificacion);
        finish();
    }

    private TextView texto(String t, int sp, int color, boolean negrita) {
        TextView tv = new TextView(this);
        tv.setText(t);
        tv.setTextSize(sp);
        tv.setTextColor(color);
        tv.setGravity(Gravity.CENTER);
        if (negrita) tv.setTypeface(Typeface.DEFAULT_BOLD);
        tv.setPadding(0, 8, 0, 8);
        return tv;
    }
}

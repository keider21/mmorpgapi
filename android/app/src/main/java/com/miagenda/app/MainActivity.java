package com.miagenda.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/** Pantalla principal: muestra la interfaz (la misma que la web) y la conecta con las alarmas. */
public class MainActivity extends Activity {
    private static final int PEDIR_NOTIF = 1;
    private WebView web;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle estado) {
        super.onCreate(estado);
        Avisos.crearCanal(this);

        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);
        web.setWebViewClient(new WebViewClient());
        web.setWebChromeClient(new WebChromeClient()); // necesario para confirm()
        web.addJavascriptInterface(new Puente(), "AgendaNativa");
        setContentView(web);
        web.loadUrl("file:///android_asset/index.html");

        pedirPermisoNotificaciones();
        Avisos.reprogramarTodo(this);
    }

    @Override
    protected void onResume() {
        super.onResume();
        refrescarPermisoEnPantalla();
    }

    @Override
    public void onRequestPermissionsResult(int codigo, String[] permisos, int[] resultados) {
        super.onRequestPermissionsResult(codigo, permisos, resultados);
        refrescarPermisoEnPantalla();
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    private void pedirPermisoNotificaciones() {
        if (Build.VERSION.SDK_INT >= 33
                && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, PEDIR_NOTIF);
        }
    }

    private void refrescarPermisoEnPantalla() {
        if (web != null) {
            web.evaluateJavascript(
                    "window.actualizarAvisoPermiso && window.actualizarAvisoPermiso()", null);
        }
    }

    /** Funciones que la interfaz (app.js) puede llamar como window.AgendaNativa.xxx() */
    private class Puente {
        @JavascriptInterface
        public void sincronizar(String json) {
            Avisos.sincronizar(MainActivity.this, json);
        }

        @JavascriptInterface
        public boolean notificacionesActivas() {
            return Avisos.notificacionesActivas(MainActivity.this);
        }

        @JavascriptInterface
        public void activarNotificaciones() {
            runOnUiThread(() -> {
                boolean puedePreguntar = Build.VERSION.SDK_INT >= 33
                        && shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS);
                if (puedePreguntar) {
                    pedirPermisoNotificaciones();
                    return;
                }
                Intent i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                        .putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
                try {
                    startActivity(i);
                } catch (Exception e) {
                    startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                            Uri.parse("package:" + getPackageName())));
                }
            });
        }

        @JavascriptInterface
        public String estadoPermisos() {
            return "{\"notif\":" + Avisos.notificacionesActivas(MainActivity.this)
                    + ",\"pantalla\":" + Avisos.pantallaCompletaPermitida(MainActivity.this) + "}";
        }

        @JavascriptInterface
        public void activarPantallaCompleta() {
            if (Build.VERSION.SDK_INT < 34) return;
            runOnUiThread(() -> {
                try {
                    startActivity(new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT,
                            Uri.parse("package:" + getPackageName())));
                } catch (Exception e) {
                    startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                            Uri.parse("package:" + getPackageName())));
                }
            });
        }

        @JavascriptInterface
        public void probar() {
            Avisos.mostrar(MainActivity.this, "🔔 Mi Agenda",
                    "¡Funciona! Así sonarán tus alarmas. Pulsa Detener para pararla.", 1);
        }
    }
}

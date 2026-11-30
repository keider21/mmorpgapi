package com.miagenda.app;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/** Guarda la lista de eventos en el teléfono para poder avisar con la app cerrada. */
final class Almacen {
    private static final String PREFS = "agenda";
    private static final String CLAVE = "eventos";

    private Almacen() {}

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static void guardar(Context c, String json) {
        prefs(c).edit().putString(CLAVE, json).apply();
    }

    static List<Evento> leer(Context c) {
        return parsear(prefs(c).getString(CLAVE, "[]"));
    }

    static Evento buscar(Context c, String id) {
        if (id == null) return null;
        for (Evento e : leer(c)) if (id.equals(e.id)) return e;
        return null;
    }

    static List<Evento> parsear(String json) {
        List<Evento> lista = new ArrayList<>();
        try {
            JSONArray arr = new JSONArray(json == null ? "[]" : json);
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.optJSONObject(i);
                if (o == null || !o.has("id") || !o.has("inicio")) continue;
                lista.add(new Evento(
                        o.optString("id"),
                        o.optString("titulo", "Evento"),
                        o.optString("tipo", "otro"),
                        o.optString("notas", ""),
                        o.optLong("inicio")));
            }
        } catch (Exception ignored) {
            // JSON dañado: se trata como lista vacía
        }
        return lista;
    }
}

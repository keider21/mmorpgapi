package com.miagenda.app;

/** Un evento de la agenda (los mismos campos que guarda la interfaz web). */
final class Evento {
    final String id;
    final String titulo;
    final String tipo;
    final String notas;
    final long inicio; // milisegundos desde 1970

    Evento(String id, String titulo, String tipo, String notas, long inicio) {
        this.id = id;
        this.titulo = titulo;
        this.tipo = tipo;
        this.notas = notas;
        this.inicio = inicio;
    }

    String icono() {
        switch (tipo == null ? "" : tipo) {
            case "reunion": return "🤝";
            case "carrera": return "🏃";
            case "cita": return "🩺";
            case "clase": return "📚";
            default: return "📌";
        }
    }
}

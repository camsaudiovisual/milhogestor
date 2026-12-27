package br.com.camsaudiovisual.milhogestor;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Um aviso por manhã com o que cai no dia. A página entrega a lista pronta, e aqui só se guarda, agenda e mostra. */
public final class Avisos extends BroadcastReceiver {
    private static final String CANAL = "agenda", LISTA = "lista", ULTIMO = "ultimo";
    private static final LocalTime HORA = LocalTime.of(6, 30);

    private static SharedPreferences guardados(Context c) {
        return c.getSharedPreferences("avisos", Context.MODE_PRIVATE);
    }

    /** Lista vazia desliga tudo, inclusive o aviso que estiver na barra. */
    static void guardar(Context c, String json) {
        if (json == null || json.length() > 200000) return;
        guardados(c).edit().putString(LISTA, json).apply();
        if (json.isEmpty()) c.getSystemService(NotificationManager.class).cancelAll();
        agendar(c);
    }

    private static JSONArray lista(Context c) {
        try {
            return new JSONArray(guardados(c).getString(LISTA, ""));
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    private static PendingIntent chamada(Context c) {
        return PendingIntent.getBroadcast(c, 0, new Intent(c, Avisos.class), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Marca só a próxima manhã com aviso. Horário aproximado: não pede a permissão de alarme exato. */
    private static void agendar(Context c) {
        AlarmManager alarmes = c.getSystemService(AlarmManager.class);
        ZonedDateTime agora = ZonedDateTime.now(), proxima = null;
        JSONArray lista = lista(c);
        for (int i = 0; i < lista.length(); i++) {
            JSONObject aviso = lista.optJSONObject(i);
            if (aviso == null) continue;
            try {
                ZonedDateTime quando = LocalDate.parse(aviso.optString("dia")).atTime(HORA).atZone(ZoneId.systemDefault());
                if (quando.isAfter(agora) && (proxima == null || quando.isBefore(proxima))) proxima = quando;
            } catch (java.time.DateTimeException e) {
                // Dia ilegível: os outros continuam valendo.
            }
        }
        if (proxima == null) alarmes.cancel(chamada(c));
        else alarmes.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, proxima.toInstant().toEpochMilli(), chamada(c));
    }

    /** Chega na hora marcada, ao ligar o celular e depois de atualizar o app, que são as vezes em que o Android esquece os alarmes. */
    @Override public void onReceive(Context c, Intent chamada) {
        String hoje = LocalDate.now().toString();
        if (!LocalTime.now().isBefore(HORA) && !hoje.equals(guardados(c).getString(ULTIMO, ""))) {
            JSONArray lista = lista(c);
            for (int i = 0; i < lista.length(); i++) {
                JSONObject aviso = lista.optJSONObject(i);
                if (aviso == null || !hoje.equals(aviso.optString("dia"))) continue;
                mostrar(c, aviso.optString("titulo"), aviso.optString("texto"));
                guardados(c).edit().putString(ULTIMO, hoje).apply();
            }
        }
        agendar(c);
    }

    private static void mostrar(Context c, String titulo, String texto) {
        NotificationManager barra = c.getSystemService(NotificationManager.class);
        barra.createNotificationChannel(new NotificationChannel(CANAL, "Agenda da lavoura", NotificationManager.IMPORTANCE_DEFAULT));
        Intent abrir = new Intent(c, MainActivity.class).setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        barra.notify(1, new Notification.Builder(c, CANAL)
            .setSmallIcon(c.getResources().getIdentifier("aviso", "drawable", c.getPackageName()))
            .setColor(0xff075b25)
            .setContentTitle(titulo)
            .setContentText(texto)
            .setStyle(new Notification.BigTextStyle().bigText(texto))
            .setVisibility(Notification.VISIBILITY_PRIVATE)
            .setContentIntent(PendingIntent.getActivity(c, 0, abrir, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE))
            .setAutoCancel(true)
            .build());
    }
}

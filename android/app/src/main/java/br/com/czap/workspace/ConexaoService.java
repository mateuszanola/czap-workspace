package br.com.czap.workspace;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Mantem a conexao com o computador (o mesmo fluxo de eventos que o app usa) e avisa por notificacao
 * quando uma tarefa termina ou o Claude precisa de voce. Sem Google/Firebase.
 */
public class ConexaoService extends Service {
    private static final String CANAL_FIXO = "conexao";
    private static final String CANAL_AVISOS = "avisos";

    private volatile boolean rodando;
    private Thread fio;
    private Config cfg;
    private NotificationManager nm;
    private final Handler principal = new Handler(Looper.getMainLooper());
    private final Map<String, String> estados = new ConcurrentHashMap<>();
    private boolean primeiraLeitura = true;

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (rodando) return START_STICKY;
        cfg = new Config(this);
        nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        criarCanais();
        Notification fixa = fixa("Conectando ao computador…");
        if (Build.VERSION.SDK_INT >= 34) startForeground(1, fixa, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        else startForeground(1, fixa);
        rodando = true;
        fio = new Thread(this::laco, "czap-conexao");
        fio.start();
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        rodando = false;
        if (fio != null) fio.interrupt();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent i) {
        return null;
    }

    private void criarCanais() {
        if (Build.VERSION.SDK_INT < 26) return;
        nm.createNotificationChannel(new NotificationChannel(CANAL_FIXO, "Conexão com o computador", NotificationManager.IMPORTANCE_MIN));
        NotificationChannel a = new NotificationChannel(CANAL_AVISOS, "Avisos das conversas", NotificationManager.IMPORTANCE_HIGH);
        nm.createNotificationChannel(a);
    }

    private PendingIntent abrirApp() {
        return PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private Notification.Builder construtor(String canal) {
        return Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, canal) : new Notification.Builder(this);
    }

    private Notification fixa(String texto) {
        return construtor(CANAL_FIXO).setSmallIcon(R.drawable.ic_stat).setContentTitle("CZAP A.I Workspace")
                .setContentText(texto).setContentIntent(abrirApp()).setOngoing(true).build();
    }

    private void atualizarFixa(String texto) {
        nm.notify(1, fixa(texto));
    }

    private void dormir(long ms) {
        try { Thread.sleep(ms); } catch (InterruptedException e) { /* servico parando */ }
    }

    /** Procura o computador, ouve os eventos e reconecta sozinho se cair. */
    private void laco() {
        long espera = 2000;
        while (rodando) {
            String base = Rede.alcancavel(cfg.urls(), cfg.token());
            if (base == null) {
                atualizarFixa("Sem conexão com o computador");
                dormir(espera);
                espera = Math.min(espera * 2, 30000);
                continue;
            }
            espera = 2000;
            atualizarFixa("Conectado ao computador");
            try {
                ouvir(base);
            } catch (Exception e) {
                // cai e reconecta
            }
            if (rodando) {
                atualizarFixa("Reconectando…");
                dormir(3000);
            }
        }
    }

    private void ouvir(String base) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(base + "/api/eventos?origem=android&t=" + URLEncoder.encode(cfg.token(), "UTF-8")).openConnection();
        c.setConnectTimeout(5000);
        c.setReadTimeout(60000); // o computador manda um sinal a cada 20 s; 60 s sem nada = caiu
        c.setRequestProperty("Accept", "text/event-stream");
        try (BufferedReader r = new BufferedReader(new InputStreamReader(c.getInputStream(), "UTF-8"))) {
            String linha;
            primeiraLeitura = true;
            while (rodando && (linha = r.readLine()) != null) {
                if (linha.startsWith("data: ")) tratar(linha.substring(6));
            }
        } finally {
            c.disconnect();
        }
    }

    private void tratar(String json) {
        try {
            JSONObject raiz = new JSONObject(json);
            JSONObject av = raiz.optJSONObject("aviso"); // aviso pedido pelo Claude ("me avise quando...")
            if (av != null) { avisar("claude", av.optString("titulo", "CZAP A.I Workspace"), av.optString("corpo", "")); return; }
            JSONArray abas = raiz.getJSONArray("abas");
            Set<String> vistos = new HashSet<>();
            for (int i = 0; i < abas.length(); i++) {
                JSONObject a = abas.getJSONObject(i);
                String id = a.getString("id"), estado = a.optString("estado", ""), antes = estados.get(id);
                String nome = a.optString("nome", "Conversa");
                boolean quer = a.optBoolean("avisar", true);
                vistos.add(id);
                estados.put(id, estado);
                if (primeiraLeitura || !quer) continue; // a primeira leitura so registra o estado atual
                if ("precisa".equals(estado) && !"precisa".equals(antes)) {
                    avisar(id, nome + ": precisa de você", a.optString("pergunta", ""));
                } else if ("pronto".equals(estado) && "trabalhando".equals(antes)) {
                    // confirma depois de 4 s, para nao avisar entre um passo e outro
                    principal.postDelayed(() -> { if ("pronto".equals(estados.get(id))) avisar(id, nome + ": tarefa concluída", ""); }, 4000);
                }
            }
            estados.keySet().retainAll(vistos);
            primeiraLeitura = false;
        } catch (Exception e) {
            // evento que nao entendemos: ignora
        }
    }

    private void avisar(String id, String titulo, String texto) {
        if (!cfg.avisos() || MainActivity.visivel) return; // com o app aberto, nao precisa de aviso
        Notification n = construtor(CANAL_AVISOS).setSmallIcon(R.drawable.ic_stat).setContentTitle(titulo)
                .setContentText(texto).setContentIntent(abrirApp()).setAutoCancel(true).build();
        nm.notify(100 + Math.abs(id.hashCode() % 100000), n);
    }
}

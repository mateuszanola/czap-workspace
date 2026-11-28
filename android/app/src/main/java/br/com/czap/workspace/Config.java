package br.com.czap.workspace;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/** Guarda a conexao com o computador (enderecos e codigo) e a opcao de avisos. */
final class Config {
    private final SharedPreferences p;

    Config(Context c) {
        p = c.getSharedPreferences("czap", Context.MODE_PRIVATE);
    }

    boolean temConexao() {
        return !token().isEmpty() && !urls().isEmpty();
    }

    String token() {
        return p.getString("token", "");
    }

    List<String> urls() {
        List<String> r = new ArrayList<>();
        try {
            JSONArray a = new JSONArray(p.getString("urls", "[]"));
            for (int i = 0; i < a.length(); i++) r.add(a.getString(i));
        } catch (JSONException e) { /* lista vazia */ }
        return r;
    }

    boolean avisos() {
        return p.getBoolean("avisos", true);
    }

    void avisos(boolean v) {
        p.edit().putBoolean("avisos", v).apply();
    }

    void limpar() {
        p.edit().remove("urls").remove("token").apply();
    }

    /** QR do workspace: link https do Tailscale (acima) ou, pelo Wi-Fi: {"v":1,"urls":["http://192.168.0.10:8787",...],"t":"codigo"}. false se nao for um QR do CZAP. */
    boolean lerQr(String texto) {
        // QR unico do workspace (o mesmo do iPhone): https://nome-do-pc.xxxx.ts.net/?t=codigo
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("^https://([A-Za-z0-9.-]{3,100})(:[0-9]{2,5})?/?[?#]t=([A-Za-z0-9_-]{16,128})$").matcher(texto.trim());
        if (m.matches()) {
            List<String> um = new ArrayList<>();
            um.add("https://" + m.group(1) + (m.group(2) == null ? "" : m.group(2)));
            p.edit().putString("urls", new JSONArray(um).toString()).putString("token", m.group(3)).apply();
            return true;
        }
        try {
            JSONObject o = new JSONObject(texto);
            if (o.getInt("v") != 1) return false;
            String t = o.getString("t");
            JSONArray a = o.getJSONArray("urls");
            List<String> urls = new ArrayList<>();
            for (int i = 0; i < a.length(); i++) {
                String u = a.getString(i);
                if (u.matches("^http://[0-9.]{7,15}:[0-9]{2,5}$")) urls.add(u);
            }
            if (urls.isEmpty() || !t.matches("^[A-Za-z0-9_-]{16,128}$")) return false;
            p.edit().putString("urls", new JSONArray(urls).toString()).putString("token", t).apply();
            return true;
        } catch (JSONException e) {
            return false;
        }
    }
}

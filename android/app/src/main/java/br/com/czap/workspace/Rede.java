package br.com.czap.workspace;

import java.net.HttpURLConnection;
import java.net.URL;
import java.util.List;

/** Descobre qual endereco do computador responde agora (Wi-Fi ou Tailscale). */
final class Rede {
    private Rede() { }

    /** Primeiro endereco que responde 200 com o codigo certo, ou null. */
    static String alcancavel(List<String> urls, String token) {
        for (String base : urls) {
            HttpURLConnection c = null;
            try {
                c = (HttpURLConnection) new URL(base + "/api/estado").openConnection();
                c.setConnectTimeout(2500);
                c.setReadTimeout(3000);
                c.setRequestProperty("x-token", token);
                if (c.getResponseCode() == 200) return base;
            } catch (Exception e) {
                // tenta o proximo
            } finally {
                if (c != null) c.disconnect();
            }
        }
        return null;
    }
}

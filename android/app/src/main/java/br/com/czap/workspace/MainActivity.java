package br.com.czap.workspace;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Typeface;
import android.os.Build;
import android.os.Bundle;
import android.speech.RecognizerIntent;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONObject;
import java.util.ArrayList;

import com.google.zxing.integration.android.IntentIntegrator;
import com.google.zxing.integration.android.IntentResult;

/** Tela unica: mostra o app do celular (servido pelo workspace no computador) ou a tela de conectar. */
public class MainActivity extends Activity {
    static volatile boolean visivel;

    private static final int COR_FUNDO = 0xFFD5D8D3;
    private static final int COR_TINTA = 0xFF1D2125;

    private Config cfg;
    private WebView web;
    private LinearLayout tela;
    private TextView msg;
    private Button btnTentar;
    private String baseAtual;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        cfg = new Config(this);
        getWindow().setStatusBarColor(COR_FUNDO);
        getWindow().setNavigationBarColor(COR_FUNDO);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);

        FrameLayout raiz = new FrameLayout(this);
        raiz.setBackgroundColor(COR_FUNDO);
        raiz.setFitsSystemWindows(true);
        montarWeb(raiz);
        montarTelaConectar(raiz);
        setContentView(raiz);

        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 1);
        }
        if (cfg.temConexao()) conectar();
        else mostrarConectar("Para começar, escaneie o QR do CZAP A.I Workspace.\n\nNo computador: Conexões, Celular.", false);
    }

    private void montarWeb(FrameLayout raiz) {
        web = new WebView(this);
        web.setBackgroundColor(COR_FUNDO);
        web.setVisibility(View.GONE);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        web.addJavascriptInterface(new Ponte(), "CZAP");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                String u = r.getUrl().toString();
                if (baseAtual != null && u.startsWith(baseAtual)) return false;
                startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl())); // links de fora abrem no navegador
                return true;
            }

            @Override
            public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (r.isForMainFrame()) {
                    runOnUiThread(() -> mostrarConectar("Não consegui abrir o CZAP A.I Workspace.\n\nO computador está ligado, com o programa aberto?", true));
                }
            }
        });
        raiz.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    }

    private void montarTelaConectar(FrameLayout raiz) {
        tela = new LinearLayout(this);
        tela.setOrientation(LinearLayout.VERTICAL);
        tela.setGravity(Gravity.CENTER);
        tela.setBackgroundColor(COR_FUNDO);
        int p = (int) (28 * getResources().getDisplayMetrics().density);
        tela.setPadding(p, p, p, p);

        TextView titulo = new TextView(this);
        titulo.setText("CZAP A.I Workspace");
        titulo.setTextSize(24);
        titulo.setTextColor(COR_TINTA);
        titulo.setTypeface(Typeface.DEFAULT_BOLD);
        titulo.setGravity(Gravity.CENTER);
        tela.addView(titulo);

        msg = new TextView(this);
        msg.setTextSize(16);
        msg.setTextColor(0xFF474E54);
        msg.setGravity(Gravity.CENTER);
        msg.setPadding(0, p / 2, 0, p);
        tela.addView(msg);

        Button qr = botao("Escanear QR", true);
        qr.setOnClickListener(v -> escanear());
        tela.addView(qr);

        btnTentar = botao("Tentar de novo", false);
        btnTentar.setOnClickListener(v -> conectar());
        tela.addView(btnTentar);

        raiz.addView(tela, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    }

    private Button botao(String texto, boolean escuro) {
        Button b = new Button(this);
        b.setText(texto);
        b.setAllCaps(false);
        b.setTextSize(16);
        b.setTextColor(escuro ? 0xFFF4F5F1 : COR_TINTA);
        b.setBackgroundColor(escuro ? COR_TINTA : 0xFFE6E8E3);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, (int) (52 * getResources().getDisplayMetrics().density));
        lp.setMargins(0, 0, 0, (int) (10 * getResources().getDisplayMetrics().density));
        b.setLayoutParams(lp);
        return b;
    }

    private void mostrarConectar(String texto, boolean podeTentar) {
        msg.setText(texto);
        btnTentar.setVisibility(podeTentar && cfg.temConexao() ? View.VISIBLE : View.GONE);
        web.setVisibility(View.GONE);
        tela.setVisibility(View.VISIBLE);
    }

    private void conectar() {
        mostrarConectar("Conectando ao computador…", false);
        new Thread(() -> {
            String base = Rede.alcancavel(cfg.urls(), cfg.token());
            runOnUiThread(() -> {
                if (base == null) {
                    mostrarConectar("Não encontrei o computador.\n\nEle está ligado, com o CZAP A.I Workspace aberto, e na mesma rede (ou com o Tailscale ligado)?", true);
                    return;
                }
                baseAtual = base;
                tela.setVisibility(View.GONE);
                web.setVisibility(View.VISIBLE);
                web.loadUrl(base + "/#t=" + cfg.token());
                iniciarServico();
            });
        }).start();
    }

    private void iniciarServico() {
        if (!cfg.avisos()) return;
        Intent i = new Intent(this, ConexaoService.class);
        if (Build.VERSION.SDK_INT >= 26) startForegroundService(i); else startService(i);
    }

    private void escanear() {
        new IntentIntegrator(this)
                .setDesiredBarcodeFormats(IntentIntegrator.QR_CODE)
                .setPrompt("Aponte para o QR do CZAP A.I Workspace")
                .setBeepEnabled(false)
                .setOrientationLocked(false)
                .initiateScan();
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        if (req == REQ_VOZ) { // ditado: o texto volta para a pagina (window.czapVoz)
            String texto = "";
            if (res == RESULT_OK && data != null) {
                ArrayList<String> r = data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
                if (r != null && !r.isEmpty()) texto = r.get(0);
            }
            web.evaluateJavascript("window.czapVoz && window.czapVoz(" + JSONObject.quote(texto) + ")", null);
            return;
        }
        IntentResult r = IntentIntegrator.parseActivityResult(req, res, data);
        if (r != null && r.getContents() != null) {
            if (cfg.lerQr(r.getContents())) conectar();
            else mostrarConectar("Esse QR não é do CZAP A.I Workspace.\n\nNo computador, abra Conexões, Celular.", false);
        } else {
            super.onActivityResult(req, res, data);
        }
    }

    @Override
    public void onBackPressed() {
        if (web.getVisibility() != View.VISIBLE) { moveTaskToBack(true); return; }
        // voltar dentro do app (conversa, janelas) antes de sair
        web.evaluateJavascript("(function(){var d=document.querySelector('dialog[open]');if(d){d.close();return 1}var b=document.getElementById('voltar');if(b&&!b.hidden){b.click();return 1}return 0})()",
                v -> { if (!"1".equals(v)) moveTaskToBack(true); });
    }

    @Override
    protected void onResume() {
        super.onResume();
        visivel = true;
        web.onResume();
    }

    @Override
    protected void onPause() {
        visivel = false;
        web.onPause();
        super.onPause();
    }

    /** O que o app web (dentro do WebView) pode pedir ao Android. So paginas do proprio computador carregam aqui. */
    private static final int REQ_VOZ = 7411;

    private final class Ponte {
        /** Ditado pela tela de voz do Android (o WebView nao tem reconhecimento de voz proprio). */
        @JavascriptInterface
        public void falar() {
            runOnUiThread(() -> {
                Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "pt-BR");
                i.putExtra(RecognizerIntent.EXTRA_PROMPT, "Fale o seu pedido");
                try {
                    startActivityForResult(i, REQ_VOZ);
                } catch (ActivityNotFoundException e) {
                    web.evaluateJavascript("window.czapVoz && window.czapVoz('', 'sem-servico')", null);
                }
            });
        }

        @JavascriptInterface
        public boolean avisos() { return cfg.avisos(); }

        @JavascriptInterface
        public void definirAvisos(boolean ligar) {
            cfg.avisos(ligar);
            runOnUiThread(() -> {
                if (ligar) iniciarServico(); else stopService(new Intent(MainActivity.this, ConexaoService.class));
            });
        }

        @JavascriptInterface
        public void sair() {
            runOnUiThread(() -> {
                stopService(new Intent(MainActivity.this, ConexaoService.class));
                cfg.limpar();
                web.loadUrl("about:blank");
                mostrarConectar("Desconectado.\n\nEscaneie o QR para conectar de novo.", false);
            });
        }

        @JavascriptInterface
        public String versao() { return "1.3.12"; }
    }
}

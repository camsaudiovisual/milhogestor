package br.com.camsaudiovisual.milhogestor;

import android.app.Activity;
import android.Manifest;
import android.app.AlertDialog;
import android.app.NotificationManager;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.MediaStore;
import android.speech.RecognizerIntent;
import android.util.Base64;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.*;
import android.widget.FrameLayout;
import android.widget.Toast;
import java.io.*;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.concurrent.atomic.AtomicReference;
import org.json.JSONObject;

public final class MainActivity extends Activity {
    private static final String ORIGEM = "https://appassets.androidplatform.net/";
    /** Preço do milho no CEPEA e, por estado, na Conab. São os mesmos endereços do cotacao.ts. */
    private static final List<String> PRECOS = Arrays.asList(
        "https://www.cepea.org.br/br/widgetproduto.js.php?id_indicador%5B%5D=77",
        "https://raw.githubusercontent.com/camsaudiovisual/milhogestor/precos/milho-por-estado.json");
    /** Previsão do tempo e busca do município, com os parâmetros montados pelo tempo.ts. */
    private static final List<String> TEMPO = Arrays.asList(
        "https://api.open-meteo.com/v1/forecast", "https://geocoding-api.open-meteo.com/v1/search");
    private static final int ABRIR = 1, CAPTURAR = 2, SALVAR = 3, OUVIR = 4, LOCALIZAR = 5, AVISAR = 6;
    private final AtomicReference<String> retorno = new AtomicReference<>("");
    private String servidor = "";
    private WebView web;
    private FrameLayout raiz;
    private Atualizacoes atualizacoes;
    private ValueCallback<Uri[]> selecao;
    private Uri foto;
    private byte[] pendente;
    private GeolocationPermissions.Callback localizacao;

    private static boolean compativel(PackageInfo pacote) {
        if (pacote == null || pacote.versionName == null) return false;
        try {
            return Integer.parseInt(pacote.versionName.split("\\.", 2)[0]) >= 111;
        } catch (NumberFormatException e) {
            return false;
        }
    }

    /** Barras do celular e fundo da abertura na cor do tema, que fica guardada para a próxima vez. */
    private void pintar(boolean escuro) {
        int fundo = escuro ? 0xff0b130e : 0xfff3f5f3;
        raiz.setBackgroundColor(fundo);
        web.setBackgroundColor(fundo);
        getWindow().setStatusBarColor(fundo);
        getWindow().setNavigationBarColor(fundo);
        getWindow().getDecorView().setSystemUiVisibility(escuro ? 0 : View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
    }

    @Override protected void onCreate(Bundle estado) {
        super.onCreate(estado);
        PackageInfo pacote = WebView.getCurrentWebViewPackage();
        if (!compativel(pacote)) {
            new AlertDialog.Builder(this).setTitle("Atualize o Android System WebView")
                .setMessage("O MilhoGestor precisa da versão 111 ou mais recente. Atualize o WebView e o Chrome na loja de aplicativos e abra o MilhoGestor de novo.")
                .setPositiveButton("Fechar", (d, i) -> finish()).setOnCancelListener(d -> finish()).show();
            return;
        }

        Arquivos.limpar(this);
        servidor = lerServidor();
        atualizacoes = new Atualizacoes(this, servidor);
        raiz = new FrameLayout(this);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            raiz.setOnApplyWindowInsetsListener((v, janela) -> {
                Insets bordas = janela.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(bordas.left, bordas.top, bordas.right, bordas.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        web = new WebView(this);
        pintar(getPreferences(MODE_PRIVATE).getBoolean("escuro", false));
        raiz.addView(web);
        setContentView(raiz);
        WebSettings config = web.getSettings();
        // Aumente a fonte base para que os espaços e as colunas em rem acompanhem
        // a letra do Android. O zoom de texto do WebView ampliaria a letra duas vezes.
        config.setDefaultFontSize(Math.round(config.getDefaultFontSize() * getResources().getConfiguration().fontScale));
        config.setTextZoom(100);
        config.setJavaScriptEnabled(true);
        config.setDomStorageEnabled(true);
        config.setAllowFileAccess(false);
        config.setAllowContentAccess(false);
        config.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        config.setSupportMultipleWindows(false);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest pedido) {
                if (pedido.isForMainFrame() && pedido.hasGesture() && "mailto".equals(pedido.getUrl().getScheme())) {
                    try {
                        startActivity(new Intent(Intent.ACTION_SENDTO, pedido.getUrl()));
                    } catch (android.content.ActivityNotFoundException e) {
                        Toast.makeText(MainActivity.this, "Abra seu e-mail e escreva para o endereço informado.", Toast.LENGTH_LONG).show();
                    }
                    return true;
                }
                return !pedido.isForMainFrame() || !pedido.getUrl().toString().startsWith(ORIGEM);
            }

            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest pedido) {
                Uri uri = pedido.getUrl();
                if (!pedido.isForMainFrame() && (doServidor(uri) || (!Distribuicao.COMERCIAL && (PRECOS.contains(uri.toString()) || doTempo(uri))))) return null;
                if (!uri.toString().startsWith(ORIGEM) || !"GET".equals(pedido.getMethod())) return negado();
                String caminho = uri.getPath();
                if (caminho == null || caminho.contains("..") || !caminho.matches("/[A-Za-z0-9_./-]*")) return negado();
                if (pedido.isForMainFrame()) caminho = "/index.html";
                else if (!caminho.matches("/(assets|icones|fotos)/[^/]+|/manifest\\.webmanifest")) return negado();
                try {
                    return new WebResourceResponse(tipo(caminho), null, getAssets().open("web" + caminho));
                } catch (IOException e) {
                    return negado();
                }
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> retorno, FileChooserParams pedido) {
                return escolher(retorno, pedido);
            }

            /** A página só pede a localização quando a pessoa toca no botão. O Android pergunta na primeira vez. */
            @Override public void onGeolocationPermissionsShowPrompt(String origem, GeolocationPermissions.Callback resposta) {
                if (origem == null || !ORIGEM.equals(origem.endsWith("/") ? origem : origem + "/")) resposta.invoke(origem, false, false);
                else if (tem(Manifest.permission.ACCESS_COARSE_LOCATION)) resposta.invoke(origem, true, false);
                else {
                    localizacao = resposta;
                    requestPermissions(new String[] { Manifest.permission.ACCESS_COARSE_LOCATION }, LOCALIZAR);
                }
            }

            @Override public void onGeolocationPermissionsHidePrompt() { localizacao = null; }
        });
        web.addJavascriptInterface(new Ponte(), "MilhoGestor");
        if (Build.VERSION.SDK_INT >= 33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0, this::voltar);
        // Ao recriar a tela ou reabrir pela lista de recentes, o Android repete o login antigo, que já foi usado.
        if (estado == null && (getIntent().getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) == 0) receberLogin(getIntent());
        web.loadUrl(ORIGEM);
    }

    /** Endereço do servidor gravado na compilação. Vazio quando o APK só tem perfis locais. */
    private String lerServidor() {
        try (BufferedReader leitor = new BufferedReader(new InputStreamReader(getAssets().open("servidor.txt")))) {
            String linha = leitor.readLine();
            return linha == null ? "" : linha;
        } catch (IOException e) {
            return "";
        }
    }

    private boolean doServidor(Uri uri) {
        return !servidor.isEmpty() && servidor.equals(uri.getScheme() + "://" + uri.getEncodedAuthority());
    }

    private static boolean doTempo(Uri uri) {
        return TEMPO.contains(uri.getScheme() + "://" + uri.getEncodedAuthority() + uri.getEncodedPath());
    }

    private boolean tem(String permissao) {
        return checkSelfPermission(permissao) == PackageManager.PERMISSION_GRANTED;
    }

    @Override public void onRequestPermissionsResult(int pedido, String[] permissoes, int[] respostas) {
        super.onRequestPermissionsResult(pedido, permissoes, respostas);
        if (pedido == LOCALIZAR && localizacao != null) {
            localizacao.invoke(ORIGEM, tem(Manifest.permission.ACCESS_COARSE_LOCATION), false);
            localizacao = null;
        } else if (pedido == AVISAR) responderAvisos();
    }

    private void responderAvisos() {
        evento("milho-avisos", getSystemService(NotificationManager.class).areNotificationsEnabled() ? "'ok'" : "'negado'");
    }

    private void ouvirFala() {
        // O reconhecedor do sistema usa o microfone. O MilhoGestor recebe apenas o texto.
        Intent ouvir = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "pt-BR")
            .putExtra(RecognizerIntent.EXTRA_PROMPT, "Fale o que você fez");
        try {
            startActivityForResult(ouvir, OUVIR);
        } catch (SecurityException e) {
            evento("milho-fala", "{falha:'permissao'}");
        } catch (RuntimeException e) {
            evento("milho-fala", "{falha:'indisponivel'}");
        }
    }

    /** O Google recusa login dentro de um WebView. Abre no navegador da pessoa, em uma aba sobre o app quando ele permite. */
    private void abrirLogin(String endereco) {
        Uri uri = Uri.parse(endereco == null ? "" : endereco);
        if (!doServidor(uri) || !"/auth/v1/authorize".equals(uri.getPath())) return;
        Bundle aba = new Bundle();
        aba.putBinder("android.support.customtabs.extra.SESSION", null);
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE).putExtras(aba));
        } catch (RuntimeException e) {
            Toast.makeText(this, "Instale ou ative um navegador para entrar com o Google.", Toast.LENGTH_LONG).show();
        }
    }

    /** Guarda a volta do login até a página pedir. Qualquer site pode chamar este endereço, e quem confere o código é o servidor. */
    private void receberLogin(Intent chamada) {
        Uri uri = chamada == null ? null : chamada.getData();
        if (servidor.isEmpty() || uri == null || !getPackageName().equals(uri.getScheme()) || !"entrar".equals(uri.getHost())) return;
        String volta = uri.getEncodedQuery();
        if (volta == null || volta.length() > 2000) return;
        retorno.set(volta);
        web.evaluateJavascript("window.dispatchEvent(new Event('milho-entrar'))", null);
    }

    @Override protected void onNewIntent(Intent chamada) {
        super.onNewIntent(chamada);
        if (web != null) receberLogin(chamada);
    }

    private static String tipo(String caminho) {
        String extensao = caminho.substring(caminho.lastIndexOf('.') + 1);
        switch (extensao) {
            case "js": return "text/javascript";
            case "css": return "text/css";
            case "html": return "text/html";
            case "svg": return "image/svg+xml";
            case "woff2": return "font/woff2";
            case "webmanifest": return "application/manifest+json";
            case "webp": return "image/webp";
            case "png": return "image/png";
            default: return "application/octet-stream";
        }
    }

    private static WebResourceResponse negado() {
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0]));
    }

    private void voltar() {
        if (web != null && web.canGoBack()) web.goBack();
        else finish();
    }

    @Override public void onBackPressed() { voltar(); }

    @Override protected void onResume() {
        super.onResume();
        if (atualizacoes != null) atualizacoes.visivel(true);
    }

    @Override protected void onStop() {
        super.onStop();
        if (atualizacoes != null) atualizacoes.visivel(false);
    }

    /** Toda saída para outra tela do Android passa por aqui. */
    @Override public void startActivityForResult(Intent intencao, int pedido, Bundle opcoes) {
        super.startActivityForResult(intencao, pedido, opcoes);
        if (atualizacoes != null) atualizacoes.saiuParaVoltar();
    }

    @Override protected void onDestroy() {
        if (selecao != null) selecao.onReceiveValue(null);
        if (atualizacoes != null) atualizacoes.encerrar();
        if (web != null) {
            web.removeJavascriptInterface("MilhoGestor");
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    /** A página empacotada não fornece endereços de rede, caminhos ou destinos de escrita. */
    private final class Ponte {
        @JavascriptInterface public String versao() { return atualizacoes.versao; }
        @JavascriptInterface public void sessaoAtualizacao(String acesso, boolean renovacao) {
            runOnUiThread(() -> atualizacoes.sessao(acesso, renovacao));
        }
        @JavascriptInterface public void verificar() { runOnUiThread(() -> atualizacoes.verificar(true)); }
        @JavascriptInterface public void ocupado(boolean valor) { runOnUiThread(() -> atualizacoes.ocupado(valor)); }
        @JavascriptInterface public void entrar(String endereco) { runOnUiThread(() -> abrirLogin(endereco)); }
        @JavascriptInterface public String retorno() { return retorno.getAndSet(""); }
        @JavascriptInterface public void tema(boolean escuro) {
            getPreferences(MODE_PRIVATE).edit().putBoolean("escuro", escuro).apply();
            runOnUiThread(() -> { if (web != null) pintar(escuro); });
        }
        @JavascriptInterface public void limparHistorico() {
            runOnUiThread(() -> { if (web != null) web.clearHistory(); });
            Arquivos.limpar(MainActivity.this);
            Avisos.guardar(MainActivity.this, "");
        }
        @JavascriptInterface public void ouvir() { runOnUiThread(MainActivity.this::ouvirFala); }
        @JavascriptInterface public void avisos(String json) { Avisos.guardar(MainActivity.this, json); }
        @JavascriptInterface public void pedirAvisos() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 33 && !tem(Manifest.permission.POST_NOTIFICATIONS))
                    requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, AVISAR);
                else responderAvisos();
            });
        }
        @JavascriptInterface public void compartilhar(String texto, String[] fotos) {
            try {
                if (texto == null || texto.length() > 20000 || fotos == null || fotos.length > 10) throw new IllegalArgumentException();
                ArrayList<Uri> uris = new ArrayList<>();
                for (String base64 : fotos) {
                    if (base64 == null || base64.length() > 8000000) throw new IllegalArgumentException();
                    Uri uri = Arquivos.temporario(".jpg");
                    try (OutputStream out = new FileOutputStream(Arquivos.arquivo(MainActivity.this, uri))) {
                        out.write(Base64.decode(base64, Base64.DEFAULT));
                    }
                    uris.add(uri);
                }
                runOnUiThread(() -> compartilharTexto(texto, uris));
            } catch (Exception e) {
                runOnUiThread(() -> concluir("erro"));
            }
        }
        @JavascriptInterface public void salvar(String nome, String base64, boolean compartilhar) {
            try {
                if (nome == null || base64 == null || base64.length() > 32000000 || !nome.matches("[^/\\\\\\p{Cntrl}]{1,180}\\.(pdf|json|csv|zip)"))
                    throw new IllegalArgumentException();
                byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
                if (compartilhar) {
                    if (!nome.endsWith(".pdf")) throw new IllegalArgumentException();
                    Uri uri = Arquivos.temporario(".pdf");
                    try (OutputStream out = new FileOutputStream(Arquivos.arquivo(MainActivity.this, uri))) {
                        out.write(bytes);
                    }
                    runOnUiThread(() -> compartilharPdf(uri));
                } else {
                    runOnUiThread(() -> salvarComo(nome, bytes));
                }
            } catch (Exception e) {
                runOnUiThread(() -> concluir("erro"));
            }
        }
    }

    private void concluir(String resultado) {
        evento("milho-arquivo", "'" + resultado + "'");
    }

    /** O detalhe já vem como código seguro: um valor fixo ou um texto passado por JSONObject.quote. */
    private void evento(String nome, String detalhe) {
        if (web != null) web.evaluateJavascript("window.dispatchEvent(new CustomEvent('" + nome + "',{detail:" + detalhe + "}))", null);
    }

    private void compartilharTexto(String texto, ArrayList<Uri> fotos) {
        Intent enviar = new Intent(fotos.size() > 1 ? Intent.ACTION_SEND_MULTIPLE : Intent.ACTION_SEND)
            .setType(fotos.isEmpty() ? "text/plain" : "image/jpeg").putExtra(Intent.EXTRA_TEXT, texto);
        if (!fotos.isEmpty()) {
            ClipData clip = ClipData.newRawUri("MilhoGestor", fotos.get(0));
            for (Uri uri : fotos.subList(1, fotos.size())) clip.addItem(new ClipData.Item(uri));
            enviar.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION).setClipData(clip);
            if (fotos.size() > 1) enviar.putParcelableArrayListExtra(Intent.EXTRA_STREAM, fotos);
            else enviar.putExtra(Intent.EXTRA_STREAM, fotos.get(0));
        }
        try {
            startActivity(Intent.createChooser(enviar, "Compartilhar"));
            concluir("ok");
        } catch (RuntimeException e) {
            concluir("erro");
        }
    }

    private static String mime(String nome) {
        switch (nome.substring(nome.lastIndexOf('.') + 1)) {
            case "pdf": return "application/pdf";
            case "csv": return "text/csv";
            case "zip": return "application/zip";
            default: return "application/json";
        }
    }

    private void compartilharPdf(Uri uri) {
        Intent enviar = new Intent(Intent.ACTION_SEND).setType("application/pdf").putExtra(Intent.EXTRA_STREAM, uri)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        enviar.setClipData(ClipData.newRawUri("MilhoGestor", uri));
        try {
            startActivity(Intent.createChooser(enviar, "Compartilhar PDF"));
            concluir("ok");
        } catch (RuntimeException e) {
            concluir("erro");
        }
    }

    private void salvarComo(String nome, byte[] bytes) {
        pendente = bytes;
        Intent criar = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
            .setType(mime(nome)).putExtra(Intent.EXTRA_TITLE, nome);
        try {
            startActivityForResult(criar, SALVAR);
        } catch (RuntimeException e) {
            pendente = null;
            concluir("erro");
        }
    }

    private boolean escolher(ValueCallback<Uri[]> retorno, WebChromeClient.FileChooserParams pedido) {
        if (selecao != null) selecao.onReceiveValue(null);
        selecao = retorno;
        try {
            if (pedido.isCaptureEnabled()) {
                foto = Arquivos.temporario(".jpg");
                Intent camera = new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, foto)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
                camera.setClipData(ClipData.newRawUri("Foto", foto));
                startActivityForResult(camera, CAPTURAR);
            } else {
                boolean imagens = String.join(",", pedido.getAcceptTypes()).contains("image/");
                Intent abrir = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType(imagens ? "image/*" : "*/*")
                    .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, imagens && pedido.getMode() == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE);
                if (!imagens) abrir.putExtra(Intent.EXTRA_MIME_TYPES,
                    new String[] { "application/json", "application/zip", "application/x-zip-compressed", "application/octet-stream", "text/plain" });
                startActivityForResult(abrir, ABRIR);
            }
        } catch (RuntimeException e) {
            foto = null;
            selecao = null;
            retorno.onReceiveValue(null);
            Toast.makeText(this, "Não foi possível abrir a câmera ou o seletor de arquivos.", Toast.LENGTH_LONG).show();
        }
        return true;
    }

    private boolean permitido(Uri uri) {
        if (uri == null || !"content".equals(uri.getScheme()) || uri.getAuthority() == null) return false;
        String destino = uri.getAuthority().replaceFirst("^[0-9]+@", "");
        return !destino.isEmpty() && !destino.contains("@") && !Arquivos.AUTORIDADE.equals(destino);
    }

    @Override protected void onActivityResult(int pedido, int resultado, Intent dados) {
        super.onActivityResult(pedido, resultado, dados);
        Uri uri = dados == null ? null : dados.getData();
        if (pedido == OUVIR) {
            List<String> falas = resultado == RESULT_OK && dados != null ? dados.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS) : null;
            evento("milho-fala", "{texto:" + JSONObject.quote(falas == null || falas.isEmpty() ? "" : falas.get(0)) + "}");
        } else if (pedido == SALVAR && pendente != null) {
            byte[] bytes = pendente;
            pendente = null;
            if (resultado != RESULT_OK) concluir("cancelado");
            else if (!permitido(uri)) concluir("erro");
            else new Thread(() -> {
                try (OutputStream out = getContentResolver().openOutputStream(uri, "wt")) {
                    if (out == null) throw new IOException();
                    out.write(bytes);
                } catch (Exception e) {
                    runOnUiThread(() -> concluir("erro"));
                    return;
                }
                runOnUiThread(() -> concluir("ok"));
            }, "exportar").start();
        } else if (selecao != null && (pedido == CAPTURAR || pedido == ABRIR)) {
            List<Uri> arquivos = new ArrayList<>();
            if (pedido == CAPTURAR && foto != null) {
                revokeUriPermission(foto, Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
                if (resultado == RESULT_OK && Arquivos.arquivo(this, foto).length() > 0) arquivos.add(foto);
                foto = null;
            } else if (resultado == RESULT_OK && dados != null) {
                ClipData clip = dados.getClipData();
                if (clip == null && permitido(uri)) arquivos.add(uri);
                if (clip != null) for (int i = 0; i < clip.getItemCount() && i < 6; i++) {
                    Uri item = clip.getItemAt(i).getUri();
                    if (permitido(item)) arquivos.add(item);
                }
            }
            selecao.onReceiveValue(arquivos.isEmpty() ? null : arquivos.toArray(new Uri[0]));
            selecao = null;
        }
    }
}

package br.com.camsaudiovisual.milhogestor;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.widget.Toast;
import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONObject;

/**
 * Procura a versão nova, baixa e instala. O servidor da conta confere a sessão e a compra nas duas consultas.
 * O Android recusa um APK de outro pacote, com outra assinatura ou com versão menor.
 */
final class Atualizacoes {
    private final String servidor;
    // Só em memória. Não incluir a sessão em URLs, arquivos, preferências ou mensagens de erro.
    private String acesso = "";
    private static final String PREFIXO = "atualizacao-";
    private static final String CONFIRMAR = "confirmar-versao";
    private static final String ULTIMA_CONSULTA = "ultima-consulta-concluida";
    private static final long TAMANHO_MAXIMO = 60_000_000L;
    private static final long UMA_HORA = 60 * 60 * 1000L;
    private final Activity tela;
    private final SharedPreferences preferencias;
    private final String resposta;
    final String versao;
    private boolean consultando;
    private boolean solicitada;
    private boolean visivel;
    private boolean instalando;
    /** A página avisa quando dá para fechar o app sem perder nada. Até lá, conta como ocupado. */
    private boolean ocupado = true;
    /** Câmera, arquivos, compartilhamento, navegador: a pessoa saiu, mas vai voltar para terminar algo. */
    private boolean fora;
    private boolean pedindoPermissao;
    /** Falta a permissão. O pedido espera a tela livre, porque alguns Androids fecham o app ao conceder. */
    private boolean semPermissao;
    private volatile int sessaoAtual = -1;
    private volatile int geracao;
    private long ultima;
    private long intervalo = UMA_HORA;
    private String nova;
    private long tamanho;
    private File pronta;
    private AlertDialog aviso;

    private final BroadcastReceiver retorno = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) { instalador(i); }
    };

    Atualizacoes(Activity tela, String servidor) {
        this.servidor = servidor;
        this.tela = tela;
        preferencias = tela.getPreferences(Context.MODE_PRIVATE);
        ultima = preferencias.getLong(ULTIMA_CONSULTA, 0);
        // Antes do Android 13 outro app poderia forjar esta resposta. O sorteio impede.
        resposta = tela.getPackageName() + ".INSTALACAO." + UUID.randomUUID();
        try {
            versao = tela.getPackageManager().getPackageInfo(tela.getPackageName(), 0).versionName;
        } catch (android.content.pm.PackageManager.NameNotFoundException e) {
            throw new IllegalStateException(e);
        }
        if (Build.VERSION.SDK_INT >= 33) tela.registerReceiver(retorno, new IntentFilter(resposta), Context.RECEIVER_NOT_EXPORTED);
        else tela.registerReceiver(retorno, new IntentFilter(resposta));
    }

    void encerrar() {
        acesso = "";
        tela.unregisterReceiver(retorno);
    }

    void sessao(String token, boolean renovacao) {
        String valor = token != null && token.length() <= 8192 && token.matches("[A-Za-z0-9_.-]+") ? token : "";
        if (valor.equals(acesso)) return;
        boolean anterior = !acesso.isEmpty();
        acesso = valor;
        // A renovação automática da mesma conta não descarta uma atualização pronta.
        if (renovacao && anterior && !valor.isEmpty()) {
            if (visivel && nova == null) verificar(false);
            return;
        }
        geracao++;
        solicitada = false;
        semPermissao = false;
        pedindoPermissao = false;
        if (aviso != null) aviso.dismiss();
        if (anterior) {
            int id = sessaoAtual;
            sessaoAtual = -1;
            if (id >= 0) {
                try {
                    tela.getPackageManager().getPackageInstaller().abandonSession(id);
                } catch (RuntimeException e) {
                    // O sistema pode já ter concluído ou descartado a sessão.
                }
            }
            limparArquivos();
            ultima = 0;
            preferencias.edit().remove(CONFIRMAR).remove(ULTIMA_CONSULTA).apply();
        }
        instalando = false;
        nova = null;
        pronta = null;
        if (visivel && !acesso.isEmpty()) verificar(false);
    }

    void saiuParaVoltar() { fora = true; }

    void ocupado(boolean valor) {
        ocupado = valor;
        tentar();
    }

    void visivel(boolean valor) {
        visivel = valor;
        if (valor) {
            fora = false;
            if (pedindoPermissao) {
                pedindoPermissao = false;
                if (tela.getPackageManager().canRequestPackageInstalls()) baixar();
            } else verificar(false);
        }
        tentar();
    }

    void verificar(boolean manual) {
        if (acesso.isEmpty() || !servidor.startsWith("https://")) {
            if (manual) mensagem("Entre na conta da compra para verificar atualizações.");
            return;
        }
        if (instalando || (aviso != null && aviso.isShowing())) return;
        solicitada |= manual;
        long agora = System.currentTimeMillis();
        if (consultando || (!manual && agora >= ultima && agora - ultima < intervalo)) return;
        consultando = true;
        ultima = agora;
        if (manual) mensagem("Procurando atualização…");
        String token = acesso;
        new Thread(() -> {
            String encontrada = null;
            try {
                encontrada = consultar(token);
            } catch (Exception e) {
                // Sem resposta, resultado() avisa quem pediu e tenta de novo depois.
            }
            String achada = encontrada;
            tela.runOnUiThread(() -> {
                if (token.equals(acesso)) resultado(achada);
                else retomarConsulta();
            });
        }, "versao").start();
    }

    private void retomarConsulta() {
        consultando = false;
        ultima = 0;
        if (visivel && !acesso.isEmpty()) verificar(false);
    }

    private HttpsURLConnection abrir(String caminho, String token) throws IOException {
        String url = servidor + caminho;
        HttpsURLConnection conexao = (HttpsURLConnection) new URL(url).openConnection();
        conexao.setConnectTimeout(8000);
        conexao.setReadTimeout(15000);
        conexao.setUseCaches(false);
        conexao.setInstanceFollowRedirects(false);
        conexao.setRequestProperty("Authorization", "Bearer " + token);
        conexao.setRequestProperty("User-Agent", "MilhoGestor-Android");
        return conexao;
    }

    private String consultar(String token) throws Exception {
        HttpsURLConnection conexao = abrir("/android/versao", token);
        try {
            int status = conexao.getResponseCode();
            if (status == 401) return "sessao_encerrada";
            if (status == 403) return "sem_acesso";
            if (status != 200) return null;
            StringBuilder dados = new StringBuilder();
            try (BufferedReader leitor = new BufferedReader(new InputStreamReader(conexao.getInputStream(), StandardCharsets.UTF_8))) {
                char[] bloco = new char[512];
                for (int n; (n = leitor.read(bloco)) > 0; ) {
                    if (dados.length() + n > 4096) return null;
                    dados.append(bloco, 0, n);
                }
            }
            JSONObject resposta = new JSONObject(dados.toString());
            String versao = resposta.getString("versao");
            long bytes = resposta.getLong("tamanho");
            if (!versao.matches("[0-9]{1,9}\\.[0-9]{1,9}\\.[0-9]{1,9}") || bytes <= 0 || bytes > TAMANHO_MAXIMO) return null;
            return versao + " " + bytes;
        } finally {
            conexao.disconnect();
        }
    }

    private boolean maisNova(String nova) {
        if (versao == null || !versao.matches("[0-9]{1,9}\\.[0-9]{1,9}\\.[0-9]{1,9}")) return false;
        String[] candidata = nova.split("\\.");
        String[] instalada = versao.split("\\.");
        for (int i = 0; i < 3; i++) {
            int ordem = Integer.compare(Integer.parseInt(candidata[i]), Integer.parseInt(instalada[i]));
            if (ordem != 0) return ordem > 0;
        }
        return false;
    }

    private void resultado(String achada) {
        consultando = false;
        if (tela.isFinishing() || tela.isDestroyed()) return;
        intervalo = achada == null ? 15 * 60 * 1000L : UMA_HORA;
        if (achada == null) {
            falhou("Não foi possível procurar a atualização. Confira a conexão e tente de novo.");
            return;
        }
        if ("sessao_encerrada".equals(achada)) {
            falhou("Sua sessão venceu. Entre de novo para verificar atualizações.");
            ultima = 0;
            return;
        }
        if ("sem_acesso".equals(achada)) {
            falhou("Entre na conta com a compra confirmada e o plano vigente.");
            ultima = 0;
            return;
        }
        String[] partes = achada.split(" ");
        if (!maisNova(partes[0])) {
            falhou("Você já usa a versão mais recente.");
            aguardarProximaConsulta();
            return;
        }
        // O Android pode fechar o app ao liberar a instalação. Nesse caso, retome ao abrir.
        preferencias.edit().remove(ULTIMA_CONSULTA).apply();
        nova = partes[0];
        tamanho = Long.parseLong(partes[1]);
        semPermissao = !tela.getPackageManager().canRequestPackageInstalls();
        if (semPermissao) tentar();
        else baixar();
    }

    /** Mostra o texto só para quem tocou em Verificar atualização. */
    private void falhou(String texto) {
        if (solicitada) mensagem(texto);
        solicitada = false;
    }

    private void aguardarProximaConsulta() {
        solicitada = false;
        ultima = System.currentTimeMillis();
        preferencias.edit().putLong(ULTIMA_CONSULTA, ultima).apply();
    }

    private void pedirPermissao() {
        aviso = new AlertDialog.Builder(tela)
            .setTitle("Receber as novidades sozinho?")
            .setMessage("A versão " + nova + " está disponível. Na próxima tela, permita que o MilhoGestor instale as próprias atualizações. É só desta vez. Depois, elas entram sozinhas e seus registros continuam no celular.")
            .setNegativeButton("Agora não", (d, i) -> aguardarProximaConsulta())
            .setOnCancelListener(d -> aguardarProximaConsulta())
            .setPositiveButton("Permitir", (d, i) -> {
                try {
                    tela.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + tela.getPackageName())));
                    pedindoPermissao = true;
                } catch (RuntimeException e) {
                    falhou("Abra as configurações do Android e autorize atualizações do MilhoGestor.");
                }
            })
            .show();
    }

    private void baixar() {
        if (consultando || nova == null || acesso.isEmpty()) return;
        String token = acesso;
        consultando = true;
        String esperada = nova;
        long bytes = tamanho;
        if (solicitada) mensagem("Baixando a versão " + esperada + "…");
        new Thread(() -> {
            File apk = null;
            try {
                apk = obter(esperada, bytes, token);
            } catch (Exception e) {
                // Rede ou espaço. A próxima consulta tenta de novo.
            }
            File arquivo = apk;
            tela.runOnUiThread(() -> {
                if (!token.equals(acesso) || tela.isFinishing() || tela.isDestroyed()) {
                    if (arquivo != null) arquivo.delete();
                    if (!tela.isFinishing() && !tela.isDestroyed()) retomarConsulta();
                    return;
                }
                consultando = false;
                pronta = arquivo;
                if (arquivo == null) falhou("Não foi possível baixar a atualização. Tente de novo.");
                else tentar();
            });
        }, "baixar").start();
    }

    private void limparArquivos() {
        File[] antigos = tela.getCacheDir().listFiles((pasta, nome) -> nome.startsWith(PREFIXO) && nome.endsWith(".apk"));
        if (antigos != null) for (File antigo : antigos) antigo.delete();
    }

    private File obter(String esperada, long bytes, String token) throws IOException {
        File destino = new File(tela.getCacheDir(), PREFIXO + esperada + ".apk");
        limparArquivos();
        HttpsURLConnection conexao = abrir("/android/download", token);
        boolean valido = false;
        try {
            if (conexao.getResponseCode() != 200 || !"application/vnd.android.package-archive".equals(conexao.getContentType())) return null;
            try (InputStream entrada = conexao.getInputStream(); OutputStream saida = new FileOutputStream(destino)) {
                byte[] bloco = new byte[65536];
                long total = 0;
                for (int n; (n = entrada.read(bloco)) > 0; ) {
                    total += n;
                    if (total > bytes) throw new IOException("Arquivo maior que o anunciado");
                    saida.write(bloco, 0, n);
                }
            }
            PackageInfo pacote = destino.length() == bytes ? tela.getPackageManager().getPackageArchiveInfo(destino.getPath(), 0) : null;
            valido = pacote != null && tela.getPackageName().equals(pacote.packageName) && esperada.equals(pacote.versionName);
            return valido ? destino : null;
        } finally {
            conexao.disconnect();
            if (!valido) destino.delete();
        }
    }

    /** Antes do Android 12, ou quando o sistema recusa instalar em silêncio, a pessoa confirma. */
    private boolean confirma() {
        return Build.VERSION.SDK_INT < 31 || nova.equals(preferencias.getString(CONFIRMAR, ""));
    }

    /** Em silêncio, só com o app fora da tela, porque o Android fecha o app para trocar. Com confirmação, só com ele aberto. */
    private void tentar() {
        if (semPermissao && visivel && (solicitada || !ocupado)) {
            semPermissao = false;
            pedirPermissao();
        }
        if (acesso.isEmpty() || pronta == null || instalando || ocupado || fora) return;
        if (!solicitada && confirma() != visivel) return;
        File apk = pronta;
        solicitada = false;
        instalando = true;
        int inicio = geracao;
        new Thread(() -> {
            try {
                instalar(apk, inicio);
            } catch (Exception e) {
                tela.runOnUiThread(() -> {
                    if (inicio == geracao) { instalando = false; pronta = null; }
                });
            }
        }, "instalar").start();
    }

    private void instalar(File apk, int inicio) throws IOException {
        if (inicio != geracao) return;
        PackageInstaller instalador = tela.getPackageManager().getPackageInstaller();
        for (PackageInstaller.SessionInfo antiga : instalador.getMySessions()) {
            try {
                instalador.abandonSession(antiga.getSessionId());
            } catch (RuntimeException e) {
                // A sessão já terminou.
            }
        }
        PackageInstaller.SessionParams pedido = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        pedido.setAppPackageName(tela.getPackageName());
        pedido.setSize(apk.length());
        if (Build.VERSION.SDK_INT >= 31) pedido.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
        int id = instalador.createSession(pedido);
        sessaoAtual = id;
        try (PackageInstaller.Session sessao = instalador.openSession(id)) {
            if (inicio != geracao) { sessao.abandon(); return; }
            try (InputStream entrada = new FileInputStream(apk); OutputStream saida = sessao.openWrite("app", 0, apk.length())) {
                byte[] bloco = new byte[65536];
                for (int n; (n = entrada.read(bloco)) > 0; ) saida.write(bloco, 0, n);
                sessao.fsync(saida);
            }
            // O sistema preenche o resultado nesta intenção, por isso ela é mutável. O destino é só este app.
            int mutavel = Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0;
            if (inicio != geracao) { sessao.abandon(); return; }
            sessao.commit(PendingIntent.getBroadcast(tela, id, new Intent(resposta).setPackage(tela.getPackageName()),
                PendingIntent.FLAG_UPDATE_CURRENT | mutavel).getIntentSender());
        }
    }

    private void instalador(Intent i) {
        if (acesso.isEmpty() || sessaoAtual < 0 || i.getIntExtra(PackageInstaller.EXTRA_SESSION_ID, -1) != sessaoAtual) return;
        int situacao = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (situacao == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            if (visivel) {
                Intent confirmar = i.getParcelableExtra(Intent.EXTRA_INTENT);
                if (confirmar != null) tela.startActivity(confirmar);
            } else {
                // Pede na próxima vez que o app abrir, mesmo que o Android encerre este processo.
                preferencias.edit().putString(CONFIRMAR, nova).apply();
                instalando = false;
            }
        } else if (situacao != PackageInstaller.STATUS_SUCCESS) {
            // Recusada ou sem espaço. O arquivo fica, e a próxima consulta oferece de novo.
            instalando = false;
            pronta = null;
        }
    }

    private void mensagem(String texto) {
        Toast.makeText(tela, texto, Toast.LENGTH_LONG).show();
    }
}

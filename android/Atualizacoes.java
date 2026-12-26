package br.com.camsaudiovisual.milhogestor;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.net.Uri;
import android.widget.Toast;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONArray;
import org.json.JSONObject;

/** A consulta envia somente uma requisição pública ao GitHub, sem dados da lavoura. */
final class Atualizacoes {
    private static final String REPO = "camsaudiovisual/milhogestor";
    private static final String API = "https://api.github.com/repos/" + REPO + "/releases/latest";
    private static final String DOWNLOAD = "https://github.com/" + REPO + "/releases/download/";
    private static final String APK = "MilhoGestor.apk";
    private final Activity tela;
    final String versao;
    private boolean consultando;
    private boolean solicitada;
    private long ultima;
    private static final long SEIS_HORAS = 6 * 60 * 60 * 1000L;
    private long intervalo = SEIS_HORAS;
    private AlertDialog aviso;

    Atualizacoes(Activity tela) {
        this.tela = tela;
        try {
            versao = tela.getPackageManager().getPackageInfo(tela.getPackageName(), 0).versionName;
        } catch (android.content.pm.PackageManager.NameNotFoundException e) {
            throw new IllegalStateException(e);
        }
    }

    void verificar(boolean manual) {
        if (aviso != null && aviso.isShowing()) return;
        solicitada |= manual;
        long agora = System.currentTimeMillis();
        if (consultando || (!manual && agora - ultima < intervalo)) return;
        consultando = true;
        ultima = agora;
        if (manual) mensagem("Consultando o GitHub…");
        new Thread(() -> {
            try {
                String encontrada = consultar();
                tela.runOnUiThread(() -> resultado(encontrada));
            } catch (Exception e) {
                tela.runOnUiThread(() -> resultado(null));
            }
        }, "versao").start();
    }

    private String consultar() throws Exception {
        HttpsURLConnection conexao = (HttpsURLConnection) new URL(API).openConnection();
        conexao.setConnectTimeout(8000);
        conexao.setReadTimeout(8000);
        conexao.setInstanceFollowRedirects(false);
        conexao.setUseCaches(false);
        conexao.setRequestProperty("User-Agent", "MilhoGestor-Android");
        conexao.setRequestProperty("Accept", "application/vnd.github+json");
        try {
            if (conexao.getResponseCode() != 200) return null;
            StringBuilder dados = new StringBuilder();
            try (BufferedReader leitor = new BufferedReader(new InputStreamReader(conexao.getInputStream(), StandardCharsets.UTF_8))) {
                String linha;
                while ((linha = leitor.readLine()) != null) {
                    if (linha.length() + dados.length() > 512000) return null;
                    dados.append(linha);
                }
            }
            JSONObject release = new JSONObject(dados.toString());
            String tag = release.getString("tag_name");
            if (!tag.matches("v[0-9]{1,9}\\.[0-9]{1,9}\\.[0-9]{1,9}") || release.optBoolean("draft") || release.optBoolean("prerelease")) return null;
            JSONArray arquivos = release.getJSONArray("assets");
            for (int i = 0; i < arquivos.length(); i++) {
                JSONObject a = arquivos.getJSONObject(i);
                if (APK.equals(a.optString("name")) && "uploaded".equals(a.optString("state")) && a.optLong("size") > 0
                        && (DOWNLOAD + tag + "/" + APK).equals(a.optString("browser_download_url"))) return tag.substring(1);
            }
            return null;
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

    private void resultado(String nova) {
        boolean manual = solicitada;
        solicitada = consultando = false;
        if (tela.isFinishing() || tela.isDestroyed()) return;
        intervalo = nova == null ? 15 * 60 * 1000L : SEIS_HORAS;
        if (nova == null) {
            if (manual) mensagem("Não foi possível consultar o GitHub. Confira a conexão e tente de novo.");
        } else if (!maisNova(nova)) {
            if (manual) mensagem("Você já usa a versão mais recente.");
        } else {
            aviso = new AlertDialog.Builder(tela)
                .setTitle("MilhoGestor " + nova + " disponível")
                .setMessage("Baixe o APK no GitHub e abra o arquivo para atualizar. Mantenha o app instalado para conservar seus dados.")
                .setNegativeButton("Depois", null)
                .setPositiveButton("Baixar", (d, i) -> baixar(DOWNLOAD + "v" + nova + "/" + APK))
                .show();
        }
    }

    private void baixar(String url) {
        try {
            tela.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)).addCategory(Intent.CATEGORY_BROWSABLE));
        } catch (ActivityNotFoundException e) {
            tela.getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("MilhoGestor", url));
            mensagem("Sem navegador disponível. Link do APK copiado.");
        }
    }

    private void mensagem(String texto) {
        Toast.makeText(tela, texto, Toast.LENGTH_LONG).show();
    }
}

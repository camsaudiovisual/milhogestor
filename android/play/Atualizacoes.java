package br.com.camsaudiovisual.milhogestor;

import android.app.Activity;
import android.content.pm.PackageManager;

/** No canal Play o sistema controla toda a instalação, inclusive em segundo plano. */
final class Atualizacoes {
    final String versao;

    Atualizacoes(Activity tela, String servidor) {
        try {
            versao = tela.getPackageManager().getPackageInfo(tela.getPackageName(), 0).versionName;
        } catch (PackageManager.NameNotFoundException e) {
            throw new IllegalStateException(e);
        }
    }

    void sessao(String acesso, boolean renovacao) {}
    void visivel(boolean valor) {}
    void saiuParaVoltar() {}
    void ocupado(boolean valor) {}
    void encerrar() {}
    void verificar(boolean manual) {}
}

package br.com.camsaudiovisual.milhogestor;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.FileNotFoundException;
import java.util.UUID;

/** Concede à câmera ou ao destino de compartilhamento somente o arquivo escolhido. */
public final class Arquivos extends ContentProvider {
    static final String AUTORIDADE = "br.com.camsaudiovisual.milhogestor.arquivos";

    static Uri temporario(String extensao) {
        return new Uri.Builder().scheme("content").authority(AUTORIDADE)
            .appendPath("milho-" + UUID.randomUUID() + extensao).build();
    }

    static File arquivo(Context contexto, Uri uri) {
        if (!AUTORIDADE.equals(uri.getAuthority()) || uri.getPath() == null ||
                !uri.getPath().matches("/milho-[0-9a-f-]{36}\\.(jpg|pdf)")) {
            throw new IllegalArgumentException("Arquivo inválido");
        }
        return new File(contexto.getCacheDir(), uri.getLastPathSegment());
    }

    static void limpar(Context contexto) {
        File[] arquivos = contexto.getCacheDir().listFiles();
        if (arquivos == null) return;
        for (File arquivo : arquivos) {
            if (arquivo.getName().matches("milho-[0-9a-f-]{36}\\.(jpg|pdf)")) arquivo.delete();
        }
    }

    @Override public boolean onCreate() { return true; }

    @Override public ParcelFileDescriptor openFile(Uri uri, String modo) throws FileNotFoundException {
        File arquivo = arquivo(getContext(), uri);
        if (arquivo.getName().endsWith(".pdf") && !"r".equals(modo)) throw new SecurityException();
        return ParcelFileDescriptor.open(arquivo, ParcelFileDescriptor.parseMode(modo));
    }

    @Override public String getType(Uri uri) {
        return arquivo(getContext(), uri).getName().endsWith(".jpg") ? "image/jpeg" : "application/pdf";
    }

    @Override public Cursor query(Uri uri, String[] colunas, String filtro, String[] argumentos, String ordem) {
        File arquivo = arquivo(getContext(), uri);
        if (colunas == null) colunas = new String[] { OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE };
        MatrixCursor cursor = new MatrixCursor(colunas);
        MatrixCursor.RowBuilder linha = cursor.newRow();
        for (String coluna : colunas) {
            if (OpenableColumns.DISPLAY_NAME.equals(coluna))
                linha.add(arquivo.getName().endsWith(".jpg") ? "Foto.jpg" : "MilhoGestor.pdf");
            else if (OpenableColumns.SIZE.equals(coluna)) linha.add(arquivo.length());
            else linha.add(null);
        }
        return cursor;
    }

    @Override public Uri insert(Uri u, ContentValues v) { throw new UnsupportedOperationException(); }
    @Override public int delete(Uri u, String s, String[] a) { throw new UnsupportedOperationException(); }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { throw new UnsupportedOperationException(); }
}

"""Ensaio sem rede, sem chaveiro pessoal e sem acessar a produção. Requer GnuPG 2.4."""
import io
import json
import os
from pathlib import Path
import sqlite3
import subprocess
from contextlib import closing
from zipfile import ZipFile
from operacao_test import Operacao, RAIZ, backup


def ensaiar():
    # Reutiliza o cenário que cria uma conta, registros e foto no WAL do SQLite.
    teste = Operacao("test_recuperar_registros_foto_e_wal")
    teste.setUp()
    try:
        teste.test_recuperar_registros_foto_e_wal()
        pasta = teste.pasta
        with ZipFile(pasta / "dados.zip") as pacote:
            conta, = [n for n in pacote.namelist() if n.startswith("contas/")]
            usuario = Path(conta).stem
            produtor = pacote.read(conta)
            central = pacote.read("central.sql").decode()
            estado = pacote.read("estado.json")
        with closing(sqlite3.connect(":memory:")) as banco:
            banco.executescript(central)
            for arquivo in sorted((RAIZ / "servidor/migracoes").glob("000[2345]_*.sql")):
                banco.executescript(arquivo.read_text(encoding="utf-8"))
            banco.execute("insert into pedidos(id,conta_id,centavos,termos,criado_em,expira_em,estado,pagamento) "
                          "values('exemplo',?,2990,'2026-12-29','2026-12-29','2026-12-30','pago','123')", (usuario,))
            banco.execute("update contas set plano_id='produtor', pedido_atual='exemplo' where id=?", (usuario,))
            banco.commit()
            with ZipFile(pasta / "ensaio.zip", "x") as saida:
                saida.writestr("central.sql", "\n".join(banco.iterdump()))
                saida.writestr(conta, produtor)
                saida.writestr("estado.json", estado)
        privada = pasta / "descartavel"
        privada.mkdir(mode=0o700)
        def gpg(*args):
            return subprocess.check_output(["gpg", "--no-options", "--homedir", privada.name, "--batch", "--no-tty",
                                            "--pinentry-mode", "loopback", "--passphrase", "", *args],
                                           cwd=pasta, timeout=45)
        try:
            gpg("--quick-generate-key", "Simulacao <ensaio@example.invalid>", "rsa2048", "encr", "1d")
            os.environ["BACKUP_PUBLIC_KEY"] = gpg("--armor", "--export", "ensaio@example.invalid").decode("ascii")
            backup.cifrar(pasta / "ensaio.zip", pasta / "cofre.gpg", pasta)
            aberto = gpg("--decrypt", "cofre.gpg")
        finally:
            subprocess.run(["gpgconf", "--homedir", privada.name, "--kill", "all"], cwd=pasta, check=True, timeout=30)
        with ZipFile(io.BytesIO(aberto)) as recuperado:
            assert recuperado.testzip() is None and recuperado.read(conta) == produtor
            assert json.loads(recuperado.read("estado.json")) == {"contas_ausentes": [], "fotos_pendentes": {}}
            sql = pasta / "recuperado.sql"
            sql.write_bytes(recuperado.read("central.sql"))
            with closing(sqlite3.connect(":memory:")) as banco:
                backup.restaurar_sql(sql, banco)
                assert banco.execute("select plano_id,centavos,estado from contas c join pedidos p "
                                     "on c.id=p.conta_id and c.pedido_atual=p.id where c.id=?", (usuario,)).fetchall() == [
                                         ("produtor", 2990, "pago")]
        print("OK: chave descartável, cópia cifrada, conta, plano, pedido, diário e foto recuperados.")
    finally:
        teste.doCleanups()


if __name__ == "__main__":
    ensaiar()

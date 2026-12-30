"""Ensaios isolados. Nenhuma chamada a serviços ou dados de produção."""
import io
import json
import os
import sqlite3
import subprocess
import sys
import unittest
import zipfile
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

RAIZ = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ / ".github"))
import backup
import monitorar
import pulso


class Resposta(io.BytesIO):
    def __init__(self, corpo, tipo="application/json"):
        super().__init__(corpo)
        self.status = 200
        self.headers = {"Content-Type": tipo, "Cache-Control": "no-store"}


class Operacao(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.pasta = Path(temp.name)
        self.sql = self.pasta / "original.sql"

    def test_aviso_externo_sem_dados_do_app(self):
        codigo = "11111111-1111-4111-8111-111111111111"
        with patch.object(pulso, "build_opener") as abrir:
            pulso.enviar("", "success")
            with self.assertRaises(ValueError):
                pulso.enviar("https://outro.invalid", "failure")
            abrir.assert_not_called()
            for estado, sufixo in [("success", ""), ("failure", "/fail"), ("cancelled", "/fail")]:
                abrir.return_value.open.return_value = Resposta(b"OK")
                pulso.enviar(codigo, estado)
                pedido = abrir.return_value.open.call_args.args[0]
                self.assertEqual(pedido.full_url, "https://hc-ping.com/" + codigo + sufixo)
                self.assertEqual(pedido.data, b"")
            abrir.return_value.open.return_value = Resposta(b"invalid")
            with self.assertRaises(ValueError):
                pulso.enviar(codigo, "success")

    def test_cabecalhos_da_demonstracao(self):
        def medir(headers):
            def abrir(pedido, timeout):
                resposta = Resposta(b"<title>MilhoGestor</title>", "text/html")
                resposta.headers.update(headers)
                return resposta
            monitorar.medir("demonstracao", "https://teste.invalid/", abrir)
        completos = {"Content-Security-Policy": "frame-ancestors 'none'", "X-Frame-Options": "DENY",
                     "X-Content-Type-Options": "nosniff", "Strict-Transport-Security": "max-age=31536000"}
        medir(completos)
        for nome in completos:
            with self.assertRaises(ValueError):
                medir({k: v for k, v in completos.items() if k != nome})

    def test_sonda(self):
        def medir(conteudo):
            def abrir(pedido, timeout):
                self.assertTrue(pedido.get_header("User-agent").startswith("CAMS-Monitor/"))
                self.assertEqual(timeout, 10)
                return Resposta(conteudo)
            monitorar.medir("api", "https://teste.invalid/readyz", abrir)

        ok = json.dumps({"servico": backup.APP, "status": "ok"}).encode()
        medir(ok)
        for resposta in (b"<html>offline</html>", b'{"status":"ok","servico":"outro"}', b"{}"):
            with self.assertRaises(ValueError):
                medir(resposta)
        with patch.object(monitorar.time, "monotonic", side_effect=[0, 6]), self.assertRaises(TimeoutError):
            medir(ok)

    def test_exportacao_d1(self):
        passos = [
            {"success": True, "result": {"status": "active", "at_bookmark": "proximo"}},
            {"success": True, "result": {"status": "complete", "result": {"signed_url": "https://teste.invalid/temporario"}}},
        ]
        respostas = [Resposta(json.dumps(x).encode()) for x in passos] + [Resposta(b"SQL")]
        with patch.dict(os.environ, D1_DATABASE_ID="00000000-0000-0000-0000-000000000000"), \
                patch.object(backup, "requisicao", side_effect=respostas) as pedir, patch.object(backup.time, "sleep"):
            backup.exportar_d1("https://api.cloudflare.com", self.sql)
        self.assertEqual(self.sql.read_bytes(), b"SQL")
        self.assertEqual(pedir.call_args_list[1].kwargs["dados"]["current_bookmark"], "proximo")
        self.assertNotIn("credencial", pedir.call_args_list[2].kwargs)

    def test_recusa_arquivo_invalido(self):
        self.sql.write_text("create table incompleta (id int);", encoding="utf-8")
        with self.assertRaises((sqlite3.Error, ValueError)):
            backup.gerar(self.pasta, "")
        self.assertFalse((self.pasta / "dados.zip").exists())

    def test_cifra_sem_chave_falha(self):
        with patch.dict(os.environ, BACKUP_PUBLIC_KEY=""), self.assertRaises(ValueError):
            backup.cifrar(self.sql, self.pasta / "copia.gpg", self.pasta)
        self.assertFalse((self.pasta / "copia.gpg").exists())

    @patch.dict(os.environ, DO_NAMESPACE_ID="0" * 32)
    def test_recuperar_registros_foto_e_wal(self):
        usuario = "11111111-1111-4111-8111-111111111111"
        nome = usuario + "/" + usuario + ".jpg"
        jpeg = b"\xff\xd8\xff" + b"foto"
        self.sql.write_text((RAIZ / "servidor/migracoes/0001_inicial.sql").read_text(encoding="utf-8") +
                            f"INSERT INTO contas(id,google,email,criado_em,atualizado_em) VALUES('{usuario}','teste','teste@invalid','a','b');",
                            encoding="utf-8")
        passos = subprocess.check_output(["node", "--input-type=module", "-e",
            "import { PASSOS } from './servidor/src/conta.js'; console.log(PASSOS.join('\\n'))"], cwd=RAIZ).decode()
        bruto = io.BytesIO()
        with closing(sqlite3.connect(self.pasta / "main.sqlite")) as db:
            db.execute("create table esquema (versao integer not null) strict")
            db.execute("insert into esquema values (0)")
            db.executescript(passos)
            db.execute("PRAGMA journal_mode=WAL")
            db.execute("insert into perfis(id,nome,criado_em,atualizado_em) values(?, 'Teste','a','b')", (usuario,))
            db.execute("insert into fazendas(id,nome,municipio,uf,area_total_ha,criado_em,atualizado_em) values(?,'F','M','SP',2,'a','b')", (usuario,))
            db.execute("insert into talhoes(id,fazenda_id,nome,area_ha,criado_em,atualizado_em) values(?,?,'T',1,'a','b')", (usuario, usuario))
            db.execute("insert into diario(id,tipo,data,talhao_id,descricao,fotos,criado_em,atualizado_em) values(?,'chuva','2026-01-01',?,'Chuva',?,'a','b')",
                       (usuario, usuario, json.dumps([nome])))
            db.execute("insert into fotos values(?,?)", (nome, jpeg))
            db.execute("insert into sessoes (id,n,usada_em) values('sessao-privada',1,1)")
            db.execute("insert into sessoes_email (id,firebase_refresh) values('sessao-privada','renovacao-privada')")
            db.execute("insert into autenticador values(1,'chave-privada','reserva-privada',1,null,0)")
            db.execute("insert into desafios values('desafio-privado',1,'segunda-renovacao')")
            db.commit()
            with zipfile.ZipFile(bruto, "w") as z:
                for arquivo in ("main.sqlite", "main.sqlite-wal"):
                    z.write(self.pasta / arquivo, arquivo)
        with patch.object(backup, "requisicao", return_value=Resposta(bruto.getvalue())):
            backup.gerar(self.pasta, "https://api.cloudflare.com")
        with zipfile.ZipFile(self.pasta / "dados.zip") as z:
            self.assertEqual(z.read("central.sql"), self.sql.read_bytes())
            produtor = z.read(f"contas/{usuario}.zip")
            self.assertNotIn(b"sessao-privada", produtor)
            self.assertNotIn(b"renovacao-privada", produtor)
        with zipfile.ZipFile(io.BytesIO(produtor)) as z:
            self.assertCountEqual(z.namelist(), ["milhogestor.json", "fotos/" + nome])
            dados = json.loads(z.read("milhogestor.json"))
            self.assertNotIn("sessoes", dados["dados"])
            self.assertNotIn("sessoes_email", dados["dados"])
            for tabela in ("inicio_sessao", "autenticador", "desafios", "tentativas_mfa"):
                self.assertNotIn(tabela, dados["dados"])
            self.assertEqual(dados["usuario"], usuario)
            self.assertEqual(dados["dados"]["diario"][0]["fotos"], [nome])
            self.assertEqual(z.read("fotos/" + nome), jpeg)
        # Usar o leitor do próprio app, que só aceita ZIP sem compressão.
        subprocess.run(["node", "--input-type=module", "-e", """
          import { lerZip } from './src/lib/zip.ts'
          import { readFileSync } from 'node:fs'
          const zip = lerZip(Uint8Array.from(readFileSync(0)).buffer)
          if (zip.size !== 2 || !zip.has('milhogestor.json')) throw Error('Arquivo ilegível')
        """], input=produtor, cwd=RAIZ, check=True)

    def test_conta_antiga_sem_wal_e_foto_pendente(self):
        usuario = "11111111-1111-4111-8111-111111111111"
        nome = usuario + "/" + usuario + ".jpg"
        passos = subprocess.check_output(["node", "--input-type=module", "-e",
            "import { PASSOS } from './servidor/src/conta.js'; console.log(PASSOS[0])"], cwd=RAIZ).decode()
        bruto = io.BytesIO()
        with closing(sqlite3.connect(self.pasta / "main.sqlite")) as db:
            db.executescript(passos)
            db.execute("insert into perfis(id,nome,criado_em,atualizado_em) values(?, 'Teste','a','b')", (usuario,))
            db.execute("insert into fazendas(id,nome,municipio,uf,area_total_ha,criado_em,atualizado_em) values(?,'F','M','SP',2,'a','b')", (usuario,))
            db.execute("insert into talhoes(id,fazenda_id,nome,area_ha,criado_em,atualizado_em) values(?,?,'T',1,'a','b')", (usuario, usuario))
            db.execute("insert into diario(id,tipo,data,talhao_id,descricao,fotos,criado_em,atualizado_em) values(?,'chuva','2026-01-01',?,'Chuva',?,'a','b')",
                       (usuario, usuario, json.dumps([nome])))
            db.commit()
        with zipfile.ZipFile(bruto, "w") as z:
            z.write(self.pasta / "main.sqlite", "main.sqlite")
        destino = self.pasta / "produtor.zip"
        with patch.object(backup, "requisicao", return_value=Resposta(bruto.getvalue())):
            self.assertEqual(backup.exportar_conta("", "", usuario, destino), 1)
        with zipfile.ZipFile(destino) as z:
            dados = json.loads(z.read("milhogestor.json"))["dados"]
            self.assertEqual(dados["vendas"], [])
            self.assertEqual(dados["diario"][0]["fotos"], [nome])
            self.assertEqual(z.namelist(), ["milhogestor.json"])

    @patch.dict(os.environ, DO_NAMESPACE_ID="0" * 32)
    def test_falha_de_uma_conta_fica_explicita_e_preserva_a_outra(self):
        contas = ["11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222"]
        sql = (RAIZ / "servidor/migracoes/0001_inicial.sql").read_text(encoding="utf-8")
        for usuario in contas:
            sql += f"INSERT INTO contas(id,google,email,criado_em,atualizado_em) VALUES('{usuario}','{usuario}','{usuario}@invalid','a','b');\n"
        self.sql.write_text(sql, encoding="utf-8")

        def exportar(base, namespace, usuario, arquivo):
            if usuario == contas[0]:
                raise OSError("conta indisponível")
            with zipfile.ZipFile(arquivo, "x") as z:
                z.writestr("milhogestor.json", "{}")
            return 2

        with patch.object(backup, "exportar_conta", side_effect=exportar):
            self.assertEqual(backup.gerar(self.pasta, ""), 1)
        with zipfile.ZipFile(self.pasta / "dados.zip") as z:
            estado = json.loads(z.read("estado.json"))
            self.assertEqual(estado["contas_ausentes"], [contas[0]])
            self.assertEqual(estado["fotos_pendentes"], {contas[1]: 2})
            self.assertNotIn(f"contas/{contas[0]}.zip", z.namelist())
            self.assertIn(f"contas/{contas[1]}.zip", z.namelist())

    def test_recusa_exportacao_interrompida(self):
        bruto = io.BytesIO()
        with zipfile.ZipFile(bruto, "w") as z:
            z.writestr("INCOMPLETE.txt", "incompleto")
        with patch.object(backup, "requisicao", return_value=Resposta(bruto.getvalue())), self.assertRaises(ValueError):
            backup.exportar_conta("", "", "", self.pasta / "produtor.zip")


if __name__ == "__main__":
    unittest.main()

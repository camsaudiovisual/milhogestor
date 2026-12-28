"""Backup fora da Cloudflare. Só a chave pública de recuperação entra no processo."""
import json
import os
import re
import shutil
import sqlite3
import subprocess
import sys
import time
import zipfile
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

APP = "milhogestor"
UUID = r"[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}"


def exigir(condicao, mensagem):
    if not condicao:
        raise ValueError(mensagem)


def parametro(nome, formato=r"[0-9a-f]{32}"):
    valor = os.environ.get(nome, "")
    exigir(re.fullmatch(formato, valor), f"Confira {nome}")
    return valor


class SemRedirecionamento(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def requisicao(url, *, credencial=None, dados=None, timeout=60):
    destino = urlsplit(url)
    exigir(destino.scheme == "https" and destino.hostname and not destino.username and not destino.password, "Endereço inválido")
    req = Request(url)
    if credencial:
        exigir(destino.netloc == "api.cloudflare.com", "Destino da credencial inválido")
        req.add_header("Authorization", "Bearer " + parametro(credencial, r"\S+"))
    if dados is not None:
        req.add_header("Content-Type", "application/json")
        req.data = json.dumps(dados).encode()
    return build_opener(SemRedirecionamento()).open(req, timeout=timeout)


def baixar(resposta, destino):
    with resposta, destino.open("xb") as arquivo:
        shutil.copyfileobj(resposta, arquivo, 1024 * 1024)
        tamanho = resposta.headers.get("Content-Length")
        exigir(arquivo.tell() and (not tamanho or arquivo.tell() == int(tamanho)), "Download incompleto")


def exportar_d1(base, destino):
    url = base + "/d1/database/" + parametro("D1_DATABASE_ID", UUID) + "/export"
    parametros = {"output_format": "polling"}
    for _ in range(180):
        with requisicao(url, credencial="D1_TOKEN", dados=parametros) as resposta:
            dados = json.load(resposta)
        resultado = dados.get("result") or {}
        exigir(dados.get("success") and resultado.get("success") is not False, "Erro na exportação D1")
        if resultado.get("status") == "complete":
            # A URL temporária nunca recebe o token da Cloudflare.
            baixar(requisicao(resultado["result"]["signed_url"]), destino)
            return
        exigir(resultado.get("status") == "active" and resultado.get("at_bookmark"), "Exportação D1 interrompida")
        parametros["current_bookmark"] = resultado["at_bookmark"]
        time.sleep(2)
    raise TimeoutError("Exportação D1 excedeu o tempo")


def conferir_banco(db):
    exigir(db.execute("PRAGMA integrity_check").fetchone() == ("ok",), "Banco inconsistente")
    exigir(not db.execute("PRAGMA foreign_key_check").fetchone(), "Referência ausente")


def restaurar_sql(arquivo, db):
    # Ensaio local. Não envie SQL a uma base em uso.
    db.setlimit(sqlite3.SQLITE_LIMIT_ATTACHED, 0)
    db.execute("PRAGMA trusted_schema=OFF")
    with arquivo.open(encoding="utf-8") as origem, db:
        bloco = ""
        for linha in origem:
            bloco += linha
            if sqlite3.complete_statement(bloco):
                # execute preserva BEGIN/COMMIT entre linhas. executescript faria commit antes de cada bloco.
                try:
                    db.execute(bloco)
                except sqlite3.ProgrammingError:
                    inicio = 0
                    for fim in re.finditer(";", bloco):
                        trecho = bloco[inicio:fim.end()]
                        if sqlite3.complete_statement(trecho):
                            db.execute(trecho)
                            inicio = fim.end()
                    if bloco[inicio:].strip():
                        db.execute(bloco[inicio:])
                bloco = ""
        if bloco.strip():
            db.execute(bloco)
    conferir_banco(db)


TABELAS = ("perfis", "fazendas", "safras", "insumos", "talhoes", "plantios",
           "diario", "despesas", "acompanhamentos", "colheitas", "vendas")


def criar_zip_produtor(db, usuario, destino):
    from datetime import datetime, timezone

    conferir_banco(db)
    exigir(db.execute("SELECT id FROM perfis").fetchall() == [(usuario,)], "Conta divergente")
    registros, fotos = {}, set()
    tabelas = {r[0] for r in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
    for tabela in TABELAS:
        if tabela == "vendas" and tabela not in tabelas:
            # Antes da terceira migração a conta ainda não tinha vendas.
            if "esquema" in tabelas:
                exigir(db.execute("SELECT versao FROM esquema").fetchone()[0] < 3, "Tabela ausente")
            registros[tabela] = []
            continue
        cursor = db.execute(f"SELECT * FROM {tabela}")
        nomes = [c[0] for c in cursor.description]
        registros[tabela] = []
        for valores in cursor:
            linha = dict(zip(nomes, valores))
            exigir(re.fullmatch(UUID, linha["id"]), "Identificador inválido")
            if tabela != "perfis":
                linha["user_id"] = usuario
            for chave in ("fotos", "outras_ocorrencias"):
                if chave in linha:
                    linha[chave] = json.loads(linha[chave])
                    exigir(isinstance(linha[chave], list), "Lista inválida")
            for chave in ("encerrada", "pago"):
                if chave in linha:
                    linha[chave] = bool(linha[chave])
            fotos.update(linha.get("fotos", []))
            registros[tabela].append(linha)
    conteudo = {"formato": "milhogestor-backup-1", "usuario": usuario,
                "criadoEm": datetime.now(timezone.utc).isoformat(), "dados": registros}
    # O importador do app lê ZIP sem compressão. Não incluir sessões, códigos OAuth ou fotos sem vínculo.
    pendentes = 0
    with zipfile.ZipFile(destino, "x", zipfile.ZIP_STORED, allowZip64=False) as z:
        z.writestr("milhogestor.json", json.dumps(conteudo, ensure_ascii=False, allow_nan=False))
        for nome in sorted(fotos):
            exigir(re.fullmatch(usuario + "/" + UUID + r"\.jpg", nome), "Foto de outra conta")
            foto = db.execute("SELECT dados FROM fotos WHERE nome=?", (nome,)).fetchone()
            if not foto:
                # O produtor sincroniza o registro antes de enviar o JPEG.
                pendentes += 1
                continue
            exigir(foto[0].startswith(b"\xff\xd8\xff"), "Foto inválida")
            z.writestr("fotos/" + nome, foto[0])
    with zipfile.ZipFile(destino) as z:
        exigir(z.testzip() is None and len(z.namelist()) == 1 + len(fotos) - pendentes, "ZIP incompleto")
    return pendentes


def exportar_conta(base, namespace, usuario, destino):
    # Um objeto de cada vez, com o WAL da mesma exportação. Recuse o objeto se estiver incompleto.
    url = (f"{base}/workers/durable_objects/namespaces/{namespace}/export"
           f"?durable_object_name={usuario}&jurisdiction=none")
    with TemporaryDirectory(dir=destino.parent) as temporario:
        pasta = Path(temporario)
        baixar(requisicao(url, credencial="DO_TOKEN", timeout=120), pasta / "objeto.zip")
        with zipfile.ZipFile(pasta / "objeto.zip") as z:
            exigir("INCOMPLETE.txt" not in z.namelist(), "Histórico incompleto")
            for nome in ("main.sqlite", "main.sqlite-wal"):
                if nome == "main.sqlite-wal" and nome not in z.namelist():
                    continue
                with z.open(nome) as origem, (pasta / nome).open("xb") as saida:
                    shutil.copyfileobj(origem, saida)
        with closing(sqlite3.connect(pasta / "main.sqlite")) as db:
            db.execute("PRAGMA trusted_schema=OFF")
            db.execute("PRAGMA journal_mode=DELETE")
            return criar_zip_produtor(db, usuario, destino)


def gerar(pasta, base):
    namespace = parametro("DO_NAMESPACE_ID")
    with closing(sqlite3.connect(pasta / "ensaio.sqlite")) as db:
        restaurar_sql(pasta / "original.sql", db)
        exigir(db.execute("SELECT 1 FROM planos WHERE id='basico'").fetchone(), "Plano básico ausente")
        contas = db.execute("SELECT id FROM contas ORDER BY id").fetchall()
    falhas, pendentes = [], {}
    with zipfile.ZipFile(pasta / "dados.zip", "x", zipfile.ZIP_DEFLATED) as pacote:
        pacote.write(pasta / "original.sql", "central.sql")
        for (usuario,) in contas:
            exigir(re.fullmatch(UUID, usuario), "Conta inválida")
            arquivo = pasta / (usuario + ".zip")
            try:
                faltam = exportar_conta(base, namespace, usuario, arquivo)
            except (OSError, ValueError, KeyError, sqlite3.Error, zipfile.BadZipFile, zipfile.LargeZipFile):
                falhas.append(usuario)
                continue
            if faltam:
                pendentes[usuario] = faltam
            pacote.write(arquivo, "contas/" + arquivo.name, compress_type=zipfile.ZIP_STORED)
            arquivo.unlink()
        pacote.writestr("estado.json", json.dumps({"contas_ausentes": falhas, "fotos_pendentes": pendentes}))
    if pendentes:
        print(f"::warning::Fotos referenciadas ainda ausentes no servidor: {sum(pendentes.values())}")
    return len(falhas)


def cifrar(arquivo, destino, pasta):
    publica = pasta / "publica.asc"
    chave = os.environ.get("BACKUP_PUBLIC_KEY", "").strip()
    exigir(chave.startswith("-----BEGIN PGP PUBLIC KEY BLOCK-----") and "PRIVATE KEY" not in chave, "Confira BACKUP_PUBLIC_KEY")
    publica.write_text(chave + "\n", encoding="ascii")
    home = pasta / "gpg"
    home.mkdir(mode=0o700)
    # O comando usa apenas o destinatário informado, sem chaveiro pessoal nem busca de chaves.
    with destino.open("xb") as saida:
        subprocess.run(["gpg", "--no-options", "--homedir", home.name, "--batch", "--no-tty",
                        "--no-autostart", "--trust-model", "always", "--recipient-file", publica.name,
                        "--compress-algo", "none", "--encrypt", "--output", "-", arquivo.relative_to(pasta).as_posix()],
                       cwd=pasta, stdout=saida, stderr=subprocess.DEVNULL, check=True,
                       env={k: v for k, v in os.environ.items() if k not in {"D1_TOKEN", "DO_TOKEN"}})
        exigir(saida.tell() > 0, "Arquivo cifrado vazio")


def backup():
    base = "https://api.cloudflare.com/client/v4/accounts/" + parametro("CLOUDFLARE_ACCOUNT_ID")
    destino = Path(APP + ".zip.gpg")
    exigir(not destino.exists(), "O destino já existe")
    with TemporaryDirectory(prefix=APP + "-") as tmp:
        pasta = Path(tmp)
        exportar_d1(base, pasta / "original.sql")
        falhas = gerar(pasta, base)
        pacote = pasta / "dados.zip"
        with zipfile.ZipFile(pacote) as z:
            exigir(z.testzip() is None, "Arquivo incompleto")
        cifrar(pacote, pasta / "dados.gpg", pasta)
        with (pasta / "dados.gpg").open("rb") as origem, destino.open("xb") as saida:
            shutil.copyfileobj(origem, saida)
    return falhas


if __name__ == "__main__":
    try:
        falhas = backup()
        if os.getenv("GITHUB_OUTPUT"):
            with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as saida:
                print("cifrado=sim", file=saida)
        if falhas:
            print(f"::error::Backup parcial. Contas não exportadas: {falhas}. Consulte estado.json após decifrar.")
            sys.exit(2)
        print("Backup validado e cifrado.")
    except Exception as erro:
        # Nunca incluir URL assinada, valores de SQL, tokens, e-mails ou identificadores no log.
        detalhe = str(erro) if type(erro) is ValueError and str(erro).startswith("Confira ") else type(erro).__name__
        print(f"Backup interrompido ({detalhe}). O envio foi bloqueado.", file=sys.stderr)
        sys.exit(1)

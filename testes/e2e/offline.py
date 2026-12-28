"""Uso no campo: sem internet, com sinal que cai no meio, em duas abas e em dois aparelhos."""
import os
import re
import struct
import time
import zlib

from base import (aparelho, campo, entrar, enviado, executar, expect, fazenda_pronta, ir, linhas, preencher,
                  salvar, tocar, ver)
from playwright.sync_api import Error

DIARIO = "**/rest/v1/diario*"


def sem_internet(p):
    p.evaluate("navigator.serviceWorker.ready.then(() => 1)")  # o app inteiro já está guardado no aparelho
    p.context.set_offline(True)


def com_internet(p):
    p.context.set_offline(False)


def anotar(p, descricao, talhao, tipo="chuva"):
    """Preenche um registro a partir do diário, para onde a tela volta depois de salvar."""
    ir(p, "/diario")
    ir(p, f"/diario/novo?tipo={tipo}&talhao={talhao}")
    preencher(p, descricao=descricao, **(dict(quantidade=12) if tipo == "chuva" else {}))


def escolher_foto(p, conteudo=None):
    p.locator("input[multiple]").set_input_files(dict(name="lavoura.png", mimeType="image/png", buffer=conteudo or p.screenshot()))
    p.locator('form img[src^="blob:"]').first.wait_for()


def chegaram(p, *descricoes, tabela="diario"):
    """Espera o servidor ter exatamente estes registros, sem faltar nem repetir."""
    limite = time.monotonic() + 8
    while sorted(x["descricao"] for x in linhas(p, tabela)) != sorted(descricoes):
        assert time.monotonic() < limite, (linhas(p, tabela), descricoes)
        p.wait_for_timeout(100)
    return {x["descricao"]: x for x in linhas(p, tabela)}


def TST_E2E_10(p):
    """Sem internet: abre o app, cria, corrige, apaga e põe foto. Com internet: chega tudo, uma vez só."""
    _, t, _ = fazenda_pronta(p)
    sem_internet(p)
    p.reload()
    ver(p, "Sem internet. Tudo fica guardado no aparelho.")
    anotar(p, "Garoa", t)
    salvar(p)
    ver(p, "Ficou guardado no aparelho e vai ser enviado quando a internet voltar.")
    p.get_by_text("Garoa", exact=True).first.click()
    salvar(p, quantidade=23)
    ir(p, "/financeiro")
    ir(p, "/despesas/nova")
    salvar(p, categoria="sementes", descricao="Compra", valor=45)
    anotar(p, "Engano", t)
    salvar(p)
    p.get_by_text("Engano", exact=True).first.click()
    tocar(p, "Apagar registro no diário")
    tocar(p, "Apagar")
    p.wait_for_url("**/diario")
    anotar(p, "Com foto", t, "irrigacao")
    escolher_foto(p)
    salvar(p)
    com_internet(p)
    enviado(p)
    recebidos = chegaram(p, "Garoa", "Com foto")
    assert recebidos["Garoa"]["quantidade"] == 23 and len(recebidos["Com foto"]["fotos"]) == 1
    chegaram(p, "Compra", tabela="despesas")
    outro = aparelho(p)
    entrar(outro, p.email)
    enviado(outro)
    ir(outro, "/diario")
    outro.locator('img[src^="blob:"]').first.evaluate("i => i.decode()")


def TST_E2E_11(p):
    """O sinal cai antes ou logo depois de o servidor receber: nada se perde nem repete."""
    _, t, _ = fazenda_pronta(p)
    for recebeu in (False, True):
        enviados = []

        def cortar(r):
            if r.request.method != "POST":
                return r.continue_()
            if recebeu:
                assert r.fetch().ok
            enviados.append(r.request.post_data_json["id"])
            p.context.set_offline(True)
            r.abort("internetdisconnected")

        p.route(DIARIO, cortar)
        anotar(p, str(recebeu), t)
        salvar(p)
        ver(p, "Sem internet. Tudo fica guardado no aparelho.")
        assert len(linhas(p, "diario")) == (2 if recebeu else 0)
        p.unroute(DIARIO, cortar)
        com_internet(p)
        enviado(p)
        assert enviados[0] in [x["id"] for x in chegaram(p, *["False", "True"][: 2 if recebeu else 1]).values()]


def TST_E2E_12(p):
    """Servidor fora do ar: o app avisa e tenta de novo sozinho em 30 segundos."""
    p.clock.install()
    _, t, _ = fazenda_pronta(p)
    p.route(DIARIO, lambda r: r.fulfill(status=500, json={"message": "indisponível"}) if r.request.method == "POST" else r.continue_())
    anotar(p, "Retomar", t)
    salvar(p)
    ir(p, "/envio")
    ver(p, "Não deu para enviar agora")
    ver(p, "Diário de campo: Retomar")
    assert not linhas(p, "diario")
    p.unroute_all()
    p.clock.fast_forward(31_000)
    chegaram(p, "Retomar")


def TST_E2E_13(p):
    """Acesso vencido, com e sem internet: continua anotando, pede para entrar e aí envia."""
    _, t, _ = fazenda_pronta(p)
    for offline in (True, False):
        if offline:
            sem_internet(p)
        p.evaluate("""() => {
          const chave = Object.keys(localStorage).find((k) => /^sb-.*-auth-token$/.test(k))
          localStorage[chave] = JSON.stringify({ ...JSON.parse(localStorage[chave]), expires_at: 1, refresh_token: 'vencido' })
        }""")
        p.reload()
        anotar(p, str(offline), t)
        salvar(p)
        com_internet(p)
        ver(p, "Entre de novo para enviar seus registros")
        p.get_by_role("link", name="Entrar", exact=True).click()
        entrar(p, p.email, abrir_tela=False)
        enviado(p)
        chegaram(p, *(["True"] if offline else ["True", "False"]))


def TST_E2E_14(p):
    """Duas abas salvando juntas, e o mesmo registro corrigido em dois aparelhos: as mudanças se juntam."""
    _, t, _ = fazenda_pronta(p)
    aba = p.context.new_page()
    aba.goto("/diario")
    ver(aba, "O diário está em branco")
    sem_internet(p)
    anotar(p, "Aba A", t)
    anotar(aba, "Aba B", t)
    juntas = int(time.time() * 1000) + 250
    for q in (p, aba):
        q.evaluate("t => void setTimeout(() => document.querySelector('form').requestSubmit(), t - Date.now())", juntas)
    for q in (p, aba):
        q.wait_for_url("**/diario")
    com_internet(p)
    registro = chegaram(p, "Aba A", "Aba B")["Aba A"]["id"]
    aba.close()

    outro = aparelho(p)
    entrar(outro, p.email)
    enviado(outro)
    for q in (p, outro):
        sem_internet(q)
        ir(q, "/diario/" + registro)
        expect(campo(q, "descricao")).to_have_value("Aba A")
    salvar(p, quantidade=33)
    salvar(outro, descricao="Corrigido")
    for q in (p, outro):
        com_internet(q)
        enviado(q)
    assert chegaram(p, "Corrigido", "Aba B")["Corrigido"]["quantidade"] == 33


def TST_E2E_15(p):
    """Registro recusado: os outros seguem, e a pessoa pode abrir ou descartar o que foi recusado."""
    _, t, _ = fazenda_pronta(p)
    recusa = dict(status=400, json={"message": "limite_do_plano", "code": "P0001"})
    p.route(DIARIO, lambda r: r.fulfill(**recusa) if r.request.method == "POST" and r.request.post_data_json["descricao"] == "Recusado" else r.continue_())
    sem_internet(p)
    for nome in ("Recusado", "Aceito"):
        anotar(p, nome, t)
        salvar(p)
    ir(p, "/envio")
    com_internet(p)
    ver(p, "Passou do limite do seu plano.")
    ver(p, "1 registro recusado")
    chegaram(p, "Aceito")
    p.get_by_role("link", name="Abrir registro").click()
    expect(campo(p, "descricao")).to_have_value("Recusado")
    p.go_back()
    tocar(p, "Descartar mudança")
    enviado(p)
    ir(p, "/diario")
    ver(p, "Aceito")
    expect(p.get_by_text("Recusado", exact=True)).to_have_count(0)
    chegaram(p, "Aceito")


def TST_E2E_16(p):
    """O app é fechado logo depois de tocar em Salvar, sem internet: o registro não se perde."""
    _, t, _ = fazenda_pronta(p)
    sem_internet(p)
    anotar(p, "Fechar", t)
    p.get_by_role("button", name="Salvar", exact=True).tap()
    contexto = p.context
    p.close()
    q = contexto.new_page()
    q.base = p.base
    q.goto("/diario")
    ver(q, "Fechar")
    q.locator('header a[href="/envio"]').tap()
    ver(q, "Esperando envio")
    expect(q.get_by_role("button", name="Aguardando conexão")).to_be_disabled(timeout=1200)
    com_internet(q)
    enviado(q)
    expect(q.get_by_role("button", name="Enviar e atualizar agora")).to_be_enabled()
    chegaram(q, "Fechar")


def TST_E2E_17(p):
    """Primeiro acesso no aparelho: sem internet, ou caindo no meio, nunca parece conta vazia."""
    dono = aparelho(p)
    _, t, _ = fazenda_pronta(dono)
    p.context.set_offline(True)
    try:
        p.goto("/")
        raise AssertionError("abriu sem nunca ter sido baixado")
    except Error as e:
        assert "INTERNET_DISCONNECTED" in str(e)
    com_internet(p)
    p.goto("/")
    p.context.set_offline(True)
    tocar(p, "Continuar com o Google")
    ver(p, "Sem internet. Confira a conexão e tente de novo.")
    com_internet(p)

    def cair(r):
        p.context.set_offline(True)
        r.abort("internetdisconnected")

    p.route("**/rest/v1/talhoes*", cair)
    entrar(p, dono.email)
    p.get_by_text("Não deu para buscar seus dados").wait_for(timeout=20_000)
    expect(p.get_by_role("link", name="Registrar")).to_have_count(0)
    p.unroute_all()
    com_internet(p)
    enviado(p)
    anotar(p, "Recuperado", t)
    salvar(p)
    chegaram(p, "Recuperado")


def foto_pesada(lado=1200):
    """PNG de ruído, que continua com quase 1 MB depois de o app reduzir a foto."""
    def bloco(tipo, dados):
        return struct.pack(">I", len(dados)) + tipo + dados + struct.pack(">I", zlib.crc32(tipo + dados))

    pontos = b"".join(b"\0" + os.urandom(lado * 3) for _ in range(lado))
    return (b"\x89PNG\r\n\x1a\n" + bloco(b"IHDR", struct.pack(">IIBBBBB", lado, lado, 8, 2, 0, 0, 0))
            + bloco(b"IDAT", zlib.compress(pontos, 0)) + bloco(b"IEND", b""))


def TST_E2E_18(p):
    """Aparelho com espaço para uma foto só: avisa sem perder o que foi digitado, e o envio abre espaço."""
    # O navegador guarda por 30 segundos a conta do espaço livre: o limite precisa vir antes de o banco do aparelho abrir.
    p.goto("/")
    p.evaluate("navigator.serviceWorker.ready.then(() => 1)")
    cdp = p.context.new_cdp_session(p)
    uso = cdp.send("Storage.getUsageAndQuota", dict(origin=p.base))["usage"]
    cdp.send("Storage.overrideQuotaForOrigin", dict(origin=p.base, quotaSize=uso + 2_200_000))
    _, t, _ = fazenda_pronta(p)
    sem_internet(p)
    anotar(p, "Primeira", t, "irrigacao")
    escolher_foto(p, foto_pesada())
    salvar(p)
    anotar(p, "Segunda", t, "irrigacao")
    escolher_foto(p, foto_pesada())
    tocar(p, "Salvar")
    ver(p, "Confira o espaço livre do aparelho e tente de novo.")
    expect(campo(p, "descricao")).to_have_value("Segunda")
    com_internet(p)
    chegaram(p, "Primeira")
    enviado(p)
    salvar(p)
    enviado(p)
    recebidos = chegaram(p, "Primeira", "Segunda")
    ir(p, "/diario")
    for r in recebidos.values():
        assert len(r["fotos"]) == 1
    expect(p.locator('main img[src^="blob:"]')).to_have_count(2)


def TST_E2E_19(p):
    """Foto recusada pelo servidor: o registro vai, e a foto continua no aparelho para tentar de novo."""
    _, t, _ = fazenda_pronta(p)
    fotos = "**/storage/v1/object/fotos/**"
    p.route(fotos, lambda r: r.fulfill(status=400, json={"statusCode": "413", "error": "Payload too large", "message": "grande demais"}))
    anotar(p, "Com foto", t, "irrigacao")
    escolher_foto(p)
    salvar(p)
    chegaram(p, "Com foto")
    ir(p, "/envio")
    ver(p, "Não deu para enviar agora")
    ver(p, "1 foto esperando envio")
    p.unroute(fotos)
    tocar(p, "Enviar e atualizar agora")
    enviado(p)
    assert re.search(r"\.jpg$", linhas(p, "diario")[0]["fotos"][0])


if __name__ == "__main__":
    executar(globals())

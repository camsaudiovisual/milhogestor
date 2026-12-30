"""Isolamento entre produtores, limites do plano, backup, exclusão e troca de conta."""
import json
import time
from pathlib import Path

from base import (aparelho, api, cadastrar, campo, entrar, enviado, executar, expect, fazenda_pronta, gravar, ir, linhas,
                  na_entrada, preencher, sair, salvar, sessao, tocar, ver)
from playwright.sync_api import Error


MEUS_REGISTROS = "milhogestor-41493a78-93af-4456-8622-a3bf49d6665f"


def entrou(p, email):
    entrar(p, email)
    p.wait_for_url("**/painel")
    enviado(p)


def guardado(p):
    """O que o navegador ainda tem deste site."""
    return p.evaluate("""async () => ({
      bancos: (await indexedDB.databases()).map((b) => b.name),
      chaves: Object.keys(localStorage),
      cache: (await Promise.all((await caches.keys()).map(async (k) => (await (await caches.open(k)).keys()).map((r) => r.url)))).flat(),
    })""")


def aparelho_limpo(p):
    na_entrada(p)
    resto = guardado(p)
    assert not resto["chaves"], resto["chaves"]
    # O perfil Meus registros não é da conta: fica no aparelho.
    assert not [b for b in resto["bancos"] if b.startswith("milhogestor-") and b != MEUS_REGISTROS], resto["bancos"]
    assert not [u for u in resto["cache"] if "/v1/" in u], resto["cache"]


def TST_E2E_22(p):
    """Cada produtor vê só o que é seu: em outro aparelho, no mesmo aparelho e pelo endereço direto."""
    dela, _, _ = fazenda_pronta(p)
    ir(p, "/safras/nova")
    preencher(p, preco_saca_previsto=77)
    p.wait_for_function("() => JSON.stringify(localStorage).includes('77')")
    outro = aparelho(p)
    cadastrar(outro, nome="Rui Verde")
    ir(outro, "/fazendas/nova")
    salvar(outro, nome="Fazenda do Rui", municipio="Serra", uf="GO", area_total_ha=50)
    enviado(outro)
    dele = linhas(outro, "fazendas")[0]["id"]

    def so_do_rui(q):
        assert [f["id"] for f in linhas(q, "fazendas")] == [dele] and len(linhas(q, "perfis")) == 1 and not linhas(q, "talhoes")
        q.goto("/fazendas")
        ver(q, "Fazenda do Rui")
        assert "Boa Lua" not in q.locator("body").inner_text()
        q.goto("/fazendas/" + dela)
        ver(q, "Registro não encontrado")
        q.goto("/safras/nova")
        assert campo(q, "preco_saca_previsto").input_value() == ""

    so_do_rui(outro)
    p.goto("/fazendas/" + dele)
    ver(p, "Registro não encontrado")
    assert [f["id"] for f in linhas(p, "fazendas")] == [dela]
    sair(p)
    aparelho_limpo(p)
    entrou(p, outro.email)
    so_do_rui(p)


def TST_E2E_23(p):
    """Sair com registro por enviar: avisa quantos se perdem e deixa desistir. Saindo, o aparelho fica limpo."""
    cadastrar(p)
    ir(p, "/fazendas/nova")
    p.evaluate("navigator.serviceWorker.ready.then(() => 1)")
    p.context.set_offline(True)
    salvar(p, nome="Não enviada", municipio="Vale", uf="CE", area_total_ha=10)
    ir(p, "/perfil")
    tocar(p, "Sair da conta")
    ver(p, "1 registro ainda não foi enviado. Se você sair agora, isso se perde.")
    tocar(p, "Continuar no app")
    ir(p, "/fazendas")
    ver(p, "Não enviada")
    ir(p, "/perfil")
    tocar(p, "Sair da conta")
    outra = p.context.new_page()
    outra.goto(p.base + "/fazendas")
    ver(outra, "Não enviada")
    p.bring_to_front()
    tocar(p, "Sair e perder")
    na_entrada(outra)
    aparelho_limpo(p)


def TST_E2E_24(p):
    """Limite do plano: o app mostra o uso e avisa antes de a pessoa preencher. A recusa do servidor está em TST-SRV-04."""
    f, _, _ = fazenda_pronta(p)
    for i in range(4):
        gravar(p, "talhoes", nome=f"Lote {i}", fazenda_id=f, area_ha=0.5)
    p.reload()
    enviado(p)
    ir(p, "/plano")
    ver(p, "1 de 1")
    ver(p, "5 de 5")
    for rota in ("/talhoes/novo", "/fazendas/nova"):
        ir(p, rota)
        ver(p, "Você chegou ao limite do seu plano")
        expect(p.locator("form")).to_have_count(0)


def TST_E2E_25(p):
    """Backup: baixa, restaura o que foi apagado e recusa arquivo estragado, incompleto, repetido ou de outra conta."""
    cadastrar(p)
    ir(p, "/fazendas/nova")
    salvar(p, nome="Boa Lua", municipio="Vale", uf="CE", area_total_ha=10)
    enviado(p)
    f = linhas(p, "fazendas")[0]["id"]
    ir(p, "/perfil")
    with p.expect_download() as baixado:
        tocar(p, "Baixar backup")
    ver(p, "Backup baixado")
    arquivo = baixado.value.path()
    dados = json.loads(arquivo.read_bytes())
    assert dados["dados"]["fazendas"][0]["id"] == f
    ir(p, "/fazendas/" + f)
    tocar(p, "Apagar fazenda")
    tocar(p, "Apagar")
    p.wait_for_url("**/perfil")
    ver(p, "Registro apagado")
    enviado(p)
    assert not linhas(p, "fazendas")
    ir(p, "/perfil")
    entrada = p.get_by_label("Arquivo de backup")
    sem_dados = {k: v for k, v in dados.items() if k != "dados"}
    [fazenda] = dados["dados"]["fazendas"]
    repetido = dict(dados, dados=dict(dados["dados"], fazendas=[fazenda, dict(fazenda, nome="Cópia")]))
    for conteudo, aviso in [(b"{", "não é um backup"), (json.dumps(sem_dados).encode(), "Este arquivo foi alterado."),
                            (json.dumps(repetido).encode(), "Este arquivo foi alterado.")]:
        entrada.set_input_files(dict(name="ruim.json", mimeType="application/json", buffer=conteudo))
        ver(p, aviso)
        p.locator('[aria-label="Fechar aviso"]').first.click()
        expect(p.get_by_text(aviso)).to_have_count(0)
        assert not linhas(p, "fazendas")
    entrada.set_input_files(arquivo)
    ver(p, "Restaurar os registros?")
    tocar(p, "Cancelar")
    assert not linhas(p, "fazendas")
    entrada.set_input_files(arquivo)
    tocar(p, "Restaurar registros")
    ver(p, "Backup restaurado")
    enviado(p)
    assert linhas(p, "fazendas")[0]["id"] == f
    outro = aparelho(p)
    cadastrar(outro, nome="Rui Verde")
    ir(outro, "/perfil")
    outro.get_by_label("Arquivo de backup").set_input_files(arquivo)
    ver(outro, "Este backup é de outra conta.")
    assert not linhas(outro, "fazendas")


def TST_E2E_26(p):
    """Excluir a conta: pede confirmação escrita, falha sem apagar nada, e depois apaga tudo e encerra o acesso."""
    _, t, _ = fazenda_pronta(p)
    antiga = sessao(p)
    ir(p, f"/diario/novo?tipo=irrigacao&talhao={t}")
    p.locator("input[multiple]").set_input_files(dict(name="lavoura.png", mimeType="image/png", buffer=p.screenshot()))
    p.locator('form img[src^="blob:"]').first.wait_for()
    salvar(p)
    enviado(p)
    foto = linhas(p, "diario")[0]["fotos"][0]
    acesso = {"Authorization": "Bearer " + antiga["access_token"]}
    endereco = f"{p.base}/storage/v1/object/fotos/{foto}"
    assert p.request.get(endereco, headers=acesso).ok
    ir(p, "/perfil")
    tocar(p, "Excluir minha conta")
    expect(p.get_by_role("button", name="Excluir conta", exact=True)).to_be_disabled()
    p.fill("#confirmar-exclusao", "EXCLUIR")
    # O servidor falha antes de começar: as fotos continuam lá. Falha só no fim: avisa o que já foi e deixa terminar.
    pedidos = []

    def falhar_no(numero):
        def rota(r):
            pedidos.append(1)
            r.fulfill(status=500, json={"message": "falha"}) if len(pedidos) == numero else r.continue_()
        return rota

    for numero, aviso, sobrou in [(1, "Nada foi apagado.", True), (2, "As fotos foram apagadas, mas a conta ainda não.", False)]:
        pedidos.clear()
        p.route("**/rest/v1/rpc/excluir_minha_conta*", falhar_no(numero))
        tocar(p, "Excluir conta")
        ver(p, aviso)
        p.unroute("**/rest/v1/rpc/excluir_minha_conta*")
        assert p.request.get(endereco, headers=acesso).ok == sobrou and linhas(p, "fazendas")
    tocar(p, "Excluir conta")
    aparelho_limpo(p)
    assert not p.request.get(endereco, headers=acesso).ok
    for tabela in ("perfis", "fazendas", "talhoes", "diario", "assinaturas"):
        r = api(p, tabela, conta=antiga)
        assert r.status in (401, 403) or (r.ok and not r.json()), tabela
    nova = cadastrar(p, p.email)
    assert nova["user"]["id"] != antiga["user"]["id"] and not linhas(p, "fazendas")


def TST_E2E_28(p):
    """Outra pessoa entra em outra aba no meio do envio: nada vai para a conta errada nem se perde."""
    _, t, _ = fazenda_pronta(p)
    outro = aparelho(p)
    cadastrar(outro, nome="Rui Verde")
    presos = []
    p.context.route("**/rest/v1/diario*", lambda r: presos.append(r) if r.request.method == "POST" and not presos else r.continue_())
    ir(p, f"/diario/novo?tipo=chuva&talhao={t}")
    salvar(p, descricao="Da Lia", quantidade=12)
    limite = time.monotonic() + 8
    while not presos:
        assert time.monotonic() < limite, "O navegador não interceptou o envio do diário"
        p.wait_for_timeout(50)
    aba = p.context.new_page()
    aba.base = p.base
    # Com sessão ativa, /entrar volta ao painel. Reproduza a reentrada após expirar a sessão
    # enquanto a primeira aba ainda tem o envio em trânsito.
    p.evaluate("Object.keys(localStorage).filter(k => /^sb-/.test(k)).forEach(k => localStorage.removeItem(k))")
    aba.goto("/painel")
    aba.get_by_role("link", name="Entrar", exact=True).click()
    entrar(aba, outro.email, abrir_tela=False)
    enviado(aba)
    try:
        presos[0].continue_()
    except Error:
        pass  # a primeira aba recarregou ao perceber a troca de conta e cancelou o pedido
    aba.wait_for_timeout(500)
    enviado(aba)
    assert not linhas(aba, "diario") and not linhas(aba, "fazendas")
    ir(aba, "/diario")
    assert "Da Lia" not in aba.locator("body").inner_text()
    sair(aba)
    entrou(aba, p.email)
    assert [x["descricao"] for x in linhas(aba, "diario")] == ["Da Lia"]
    ir(aba, "/diario")
    ver(aba, "Da Lia")


if __name__ == "__main__":
    executar(globals(), script=Path(__file__).with_name("planos.mjs"))

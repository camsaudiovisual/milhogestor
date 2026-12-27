"""Conflitos de gravação entre abas, aparelhos e contas. Tudo roda no banco de teste em memória."""
import time

from base import (aparelho, cadastrar, campo, entrar, enviado, executar, expect, fazenda_pronta,
                  ir, linhas, preencher, salvar, sessao, tocar, ver)
from fotos import FOTOS, no_servidor, recusar, registro_com_foto
from offline import DIARIO, anotar, chegaram, com_internet, escolher_foto, sem_internet


def duas_abas(p):
    _, t, _ = fazenda_pronta(p)
    anotar(p, "Original", t)
    salvar(p)
    enviado(p)
    rota = "/diario/" + linhas(p, "diario")[0]["id"]
    aba = p.context.new_page()
    aba.goto(rota)
    enviado(aba)
    ir(p, rota)
    for q in (p, aba):
        expect(campo(q, "descricao")).to_have_value("Original")
    return aba


def TST_E2E_80(p):
    """Duas abas salvam campos diferentes e uma foto cada antes de receber a mudança da outra."""
    aba = duas_abas(p)
    sem_internet(p)
    preencher(p, quantidade=20)
    preencher(aba, descricao="Corrigida")
    for q in (p, aba):
        escolher_foto(q)
    # A transação de outra aba pode terminar antes de chegar o aviso pelo BroadcastChannel.
    juntas = int(time.time() * 1000) + 300
    for q in (p, aba):
        q.evaluate("t => void setTimeout(() => document.querySelector('form').requestSubmit(), t - Date.now())", juntas)
    for q in (p, aba):
        q.wait_for_url("**/diario")
    aba.close()
    com_internet(p)
    enviado(p)
    [r] = linhas(p, "diario")
    assert (r["quantidade"], r["descricao"], len(r["fotos"])) == (20, "Corrigida", 2), r
    assert all(no_servidor(p, c) for c in r["fotos"])


def TST_E2E_81(p):
    """Uma foto extra em outra aba não gera registro com sete fotos nem perde o texto digitado."""
    aba = duas_abas(p)
    escolher_foto(aba)
    preencher(aba, descricao="Não perder")
    arquivo = dict(name="foto.png", mimeType="image/png", buffer=p.screenshot())
    p.locator("input[multiple]").set_input_files([arquivo] * 6)
    expect(p.locator('form img[src^="blob:"]')).to_have_count(6)
    salvar(p)
    enviado(p)
    tocar(aba, "Salvar")
    ver(aba, "O registro já atingiu o limite de 6 fotos.")
    expect(campo(aba, "descricao")).to_have_value("Não perder")
    tocar(aba, "Remover foto")
    salvar(aba)
    enviado(aba)
    [r] = linhas(p, "diario")
    assert r["descricao"] == "Não perder" and len(r["fotos"]) == 6


def TST_E2E_82(p):
    """Descartar sem sinal não deixa uma nova edição ressuscitar a remoção recusada."""
    editar_apos_descarte(p, corrigir_em_outro=False)


def editar_apos_descarte(p, corrigir_em_outro):
    _, t, _ = fazenda_pronta(p)
    rid, foto = registro_com_foto(p, t)
    aceitar = recusar(p, "PATCH")
    ir(p, "/diario/" + rid)
    tocar(p, "Remover foto")
    salvar(p, descricao="Recusada")
    ir(p, "/envio")
    ver(p, "Passou do limite do seu plano.")
    sem_internet(p)
    tocar(p, "Descartar mudança")
    ver(p, "Vai ser desfeito quando houver internet")
    aceitar()
    ir(p, "/diario/" + rid)
    ver(p, "Aguarde a conexão para editar")
    expect(p.locator("form")).to_have_count(0)
    com_internet(p)
    enviado(p)
    expect(campo(p, "descricao")).to_have_value("Com foto")
    if corrigir_em_outro:
        outro = aparelho(p)
        entrar(outro, p.email)
        enviado(outro)
        ir(outro, "/diario/" + rid)
        salvar(outro, descricao="Correção no campo")
        enviado(outro)
        assert linhas(outro, "diario")[0]["descricao"] == "Correção no campo"
    salvar(p, quantidade=20)
    enviado(p)
    [r] = linhas(p, "diario")
    descricao = "Correção no campo" if corrigir_em_outro else "Com foto"
    assert (r["descricao"], r["quantidade"], r["fotos"]) == (descricao, 20, [foto]), r
    assert no_servidor(p, foto)


def TST_E2E_83(p):
    """Uma falha na subida da foto não deve adiar o próximo registro que já pediu envio."""
    _, t, _ = fazenda_pronta(p)
    presos = []
    p.route(FOTOS, lambda r: presos.append(r) if r.request.method == "POST" and not presos else r.continue_())
    anotar(p, "Primeiro", t)
    escolher_foto(p)
    with p.expect_request(FOTOS):
        salvar(p)
    anotar(p, "Segundo", t)
    salvar(p)
    presos[0].fulfill(status=400, json={"statusCode": "413", "message": "grande demais"})
    recebidos = chegaram(p, "Primeiro", "Segundo")
    enviado(p)
    assert no_servidor(p, recebidos["Primeiro"]["fotos"][0])


def TST_E2E_84(p):
    """O login mudou entre abrir a confirmação e excluir. Nenhuma das duas contas deve sumir."""
    primeira = cadastrar(p)
    outro = aparelho(p)
    segunda = cadastrar(outro)
    ir(p, "/perfil")
    tocar(p, "Excluir minha conta")
    p.fill("#confirmar-exclusao", "EXCLUIR")
    # Reproduz o intervalo entre a troca de sessão no navegador e o aviso para recarregar as outras abas.
    p.evaluate("""s => {
      localStorage[Object.keys(localStorage).find(k => /^sb-.*-auth-token$/.test(k))] = JSON.stringify(s)
    }""", segunda)
    assert sessao(p)["user"]["id"] != primeira["user"]["id"]
    tocar(p, "Excluir conta")
    p.get_by_text("A conta não foi excluída").or_(p.get_by_role("button", name="Continuar com o Google")).first.wait_for()
    for conta in (primeira, segunda):
        assert [r["id"] for r in linhas(p, "perfis", conta)] == [conta["user"]["id"]]


def TST_E2E_85(p):
    """A última correção local anterior ao primeiro envio não se repete após perder a resposta."""
    _, t, _ = fazenda_pronta(p)
    sem_internet(p)
    anotar(p, "Original", t)
    salvar(p)
    p.get_by_text("Original", exact=True).first.click()
    salvar(p, quantidade=20)

    def cortar(r):
        if r.request.method != "POST":
            return r.continue_()
        assert r.fetch().ok
        sem_internet(p)
        r.abort("internetdisconnected")

    p.route(DIARIO, cortar)
    with p.expect_request(lambda r: r.method == "POST" and "/rest/v1/diario" in r.url):
        com_internet(p)
    ver(p, "Sem internet. Tudo fica guardado no aparelho.")
    outro = aparelho(p)
    entrar(outro, p.email)
    enviado(outro)
    [r] = linhas(outro, "diario")
    assert r["quantidade"] == 20
    ir(outro, "/diario/" + r["id"])
    salvar(outro, quantidade=33)
    enviado(outro)
    p.unroute(DIARIO)
    com_internet(p)
    enviado(p)
    assert linhas(p, "diario")[0]["quantidade"] == 33


def TST_E2E_86(p):
    """Trocar de sessão durante a abertura não pode limpar a fila que ainda não foi lida."""
    _, t, _ = fazenda_pronta(p)
    primeira = sessao(p)
    outro = aparelho(p)
    segunda = cadastrar(outro, nome="Outro produtor")
    sem_internet(p)
    anotar(p, "Do primeiro produtor", t)
    salvar(p)
    # A mudança de sessão chega antes da leitura do banco da conta anteriormente aberta.
    trocar = """s => { localStorage[Object.keys(localStorage).find(k => /^sb-.*-auth-token$/.test(k))] = JSON.stringify(s) }"""
    p.evaluate(trocar, segunda)
    p.reload()
    ver(p, "Não deu para buscar seus dados")
    com_internet(p)
    enviado(p)
    ir(p, "/perfil")
    ver(p, outro.email)
    assert not linhas(outro, "diario")
    p.evaluate(trocar, primeira)
    p.reload()
    enviado(p)
    ir(p, "/perfil")
    ver(p, p.email)
    enviado(p)
    assert [r["descricao"] for r in linhas(p, "diario", primeira)] == ["Do primeiro produtor"]
    assert not linhas(outro, "diario")


def TST_E2E_87(p):
    """Uma atualização interrompida deve trazer os dados do outro aparelho junto com o próximo envio."""
    _, t, _ = fazenda_pronta(p)
    outro = aparelho(p)
    entrar(outro, p.email)
    enviado(outro)
    anotar(outro, "No outro aparelho", t)
    salvar(outro)
    enviado(outro)
    presos = []
    p.route(DIARIO, lambda r: presos.append(r) if r.request.method == "GET" and not presos else r.continue_())
    ir(p, "/envio")
    with p.expect_request(lambda r: r.method == "GET" and "/rest/v1/diario" in r.url):
        tocar(p, "Enviar e atualizar agora")
    anotar(p, "Neste aparelho", t)
    salvar(p)
    presos[0].fulfill(status=400, json={"message": "Falha ao buscar o diário"})
    chegaram(p, "No outro aparelho", "Neste aparelho")
    enviado(p)
    ir(p, "/diario")
    ver(p, "Neste aparelho")
    ver(p, "No outro aparelho")


def TST_E2E_88(p):
    """A edição após um descarte compara apenas com os valores exibidos ao liberar o formulário."""
    editar_apos_descarte(p, corrigir_em_outro=True)


if __name__ == "__main__":
    executar(globals())

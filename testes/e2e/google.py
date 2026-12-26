"""Entrada com o Google na versão web, com a tela de teste do servidor local no lugar do Google."""
from base import entrar, enviado, executar, ir, linhas, novo_email, sair, salvar, sessao, tocar, ver


def pelo_google(p, email, acao="Continuar"):
    tocar(p, "Continuar com o Google")
    p.get_by_role("heading", name="Google de teste").wait_for()
    p.get_by_label("E-mail").fill(email)
    tocar(p, acao)


def TST_E2E_29(p):
    """Conta nova pelo Google: usa o nome dele, pede o aceite uma vez, guarda a data e volta aos mesmos registros."""
    email = novo_email()
    p.goto("/cadastro")
    pelo_google(p, email)
    ver(p, "Falta só o seu aceite")
    ver(p, email)
    p.goto("/fazendas")
    tocar(p, "Continuar")
    ver(p, "Para usar a conta, é preciso aceitar.")
    assert not linhas(p, "perfis")[0]["termos_aceitos_em"]
    p.get_by_role("checkbox").click()
    tocar(p, "Continuar")
    ver(p, "Cadastre sua primeira fazenda")
    enviado(p)
    [perfil] = linhas(p, "perfis")
    assert perfil["nome"] == "Maria do Teste" and perfil["termos_versao"] and perfil["termos_aceitos_em"]
    ir(p, "/fazendas/nova")
    salvar(p, nome="Do Google", municipio="Vale", uf="CE", area_total_ha=10)
    sair(p)
    assert not sessao(p)
    pelo_google(p, email)
    enviado(p)
    ir(p, "/fazendas")
    ver(p, "Do Google")
    sair(p)
    entrar(p, email)
    ver(p, "E-mail ou senha incorretos.")


def TST_E2E_38(p):
    """Desistir no Google volta com aviso e sem conta. Recusar o aceite sai da conta."""
    p.goto("/entrar")
    pelo_google(p, novo_email(), "Cancelar")
    ver(p, "A entrada com o Google não foi concluída. Tente de novo.")
    assert not sessao(p) and "error" not in p.url
    pelo_google(p, novo_email())
    ver(p, "Falta só o seu aceite")
    tocar(p, "Sair da conta")
    p.wait_for_selector("#email")
    assert not sessao(p)


def TST_E2E_39(p):
    """O acesso venceu com registro por enviar: entrar de novo pelo Google envia o que ficou no aparelho."""
    email = novo_email()
    p.goto("/entrar")
    pelo_google(p, email)
    p.get_by_role("checkbox").click()
    tocar(p, "Continuar")
    enviado(p)
    p.evaluate("navigator.serviceWorker.ready.then(() => 1)")
    p.evaluate("Object.keys(localStorage).filter(k => /^sb-/.test(k)).forEach(k => localStorage.removeItem(k))")
    ir(p, "/fazendas/nova")
    salvar(p, nome="Guardada", municipio="Vale", uf="CE", area_total_ha=10)
    ver(p, "Entre de novo para enviar seus registros")
    p.get_by_role("link", name="Entrar", exact=True).click()
    p.context.set_offline(True)
    tocar(p, "Continuar com o Google")
    ver(p, "Sem internet. Confira a conexão e tente de novo.")
    p.context.set_offline(False)
    pelo_google(p, email)
    enviado(p)
    assert [f["nome"] for f in linhas(p, "fazendas")] == ["Guardada"]


def TST_E2E_49(p):
    """O acesso venceu antes da primeira busca: o app pede para entrar de novo e não pula o aceite."""
    email = novo_email()
    p.goto("/entrar")
    p.route("**/rest/v1/**", lambda r: r.fulfill(status=500, json={"message": "fora do ar"}))
    pelo_google(p, email)
    ver(p, "Não deu para buscar seus dados")
    p.unroute("**/rest/v1/**")
    p.evaluate("Object.keys(localStorage).filter(k => /^sb-/.test(k)).forEach(k => localStorage.removeItem(k))")
    p.goto("/fazendas/nova")
    ver(p, "Seu acesso venceu antes da primeira busca neste aparelho.")
    tocar(p, "Entrar")
    pelo_google(p, email)
    ver(p, "Falta só o seu aceite")


if __name__ == "__main__":
    executar(globals())

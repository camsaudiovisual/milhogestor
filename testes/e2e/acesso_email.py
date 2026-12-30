"""Cadastro real contra o Firebase Auth Emulator local. Veja docs/acesso-email.md."""
import os
import re
import sys

from android_google import navegador, preparar, preparar_rede, voltar
from base import RAIZ, aceitar, aparelho, enviado, executar, expect, ir, linhas, novo_email, pelo_google, salvar, sessao, tocar, ver

host = os.environ.get("FIREBASE_AUTH_EMULATOR_HOST", "")
if not re.fullmatch(r"127\.0\.0\.1:\d{1,5}", host):
    sys.exit("Inicie o Firebase Auth Emulator local com o projeto demo-milhogestor.")
emulador = "http://" + host
android = os.environ.get("PACOTE_EMAIL") == "android"
inicio = "/" if android else "/milhogestor/"


def abrir(p):
    (preparar if android else preparar_rede)(p)
    p.goto(inicio)
    ver(p, "Continuar com o Google")


def carta(p, email, tipo):
    r = p.request.get(emulador + "/emulator/v1/projects/demo-milhogestor/oobCodes")
    assert r.ok
    mensagens = [m for m in r.json()["oobCodes"] if m["email"] == email and m["requestType"] == tipo]
    assert mensagens, "Nenhum link de " + tipo
    return mensagens[-1]["oobCode"]


def usar_link(p, codigo, nova_senha=None):
    acao = "resetPassword" if nova_senha else "update"
    dados = {"oobCode": codigo}
    if nova_senha:
        dados["newPassword"] = nova_senha
    return p.request.post(emulador + "/identitytoolkit.googleapis.com/v1/accounts:" + acao + "?key=demo-milhogestor", data=dados)


def entrar(p, email, senha):
    p.get_by_role("link", name="Entrar com e-mail").click()
    p.fill("#email", email)
    p.fill("#senha", senha)
    tocar(p, "Entrar")


def TST_E2E_131(p):
    """O link é obrigatório, o reenvio funciona e o perfil confirmado abre no segundo aparelho."""
    abrir(p)
    email, senha = novo_email(), "Minha primeira colheita!"
    tocar(p, "Criar conta")
    p.fill("#email", email.upper())
    p.fill("#senha", "curta")
    tocar(p, "Criar conta")
    ver(p, "Escolha uma senha de 12 a 128")
    tocar(p, "Mostrar senha")
    expect(p.locator("#senha")).to_have_attribute("type", "text")
    tocar(p, "Ocultar senha")
    p.fill("#senha", senha)
    if android:
        for documento in ("Termos de uso", "Política de privacidade"):
            p.get_by_role("link", name=documento).click()
            expect(p.get_by_role("dialog")).to_be_visible()
            tocar(p, "Voltar ao cadastro")
            expect(p.get_by_role("dialog")).not_to_be_visible()
            expect(p.locator("#senha")).to_have_value(senha)
    tocar(p, "Criar conta")
    ver(p, "Para criar a conta, confirme")
    expect(p.get_by_role("checkbox")).not_to_be_checked()
    p.get_by_role("checkbox").click()
    tocar(p, "Criar conta")
    ver(p, "Confira sua caixa")
    expect(p.locator("#senha")).to_have_value("")
    assert sessao(p) is None
    assert senha not in p.url and senha not in p.evaluate("JSON.stringify([localStorage,sessionStorage])")
    primeiro = carta(p, email, "VERIFY_EMAIL")
    p.fill("#senha", senha)
    tocar(p, "Entrar")
    ver(p, "Confirme seu e-mail")
    assert sessao(p) is None
    tocar(p, "Reenviar confirmação")
    p.fill("#senha", senha)
    tocar(p, "Reenviar confirmação")
    ver(p, "Confira sua caixa")
    segundo = carta(p, email, "VERIFY_EMAIL")
    assert segundo != primeiro and usar_link(p, segundo).ok
    assert not usar_link(p, segundo).ok
    p.fill("#senha", senha)
    tocar(p, "Entrar")
    enviado(p)
    assert linhas(p, "perfis")[0]["termos_aceitos_em"]
    um = sessao(p)
    assert um["user"]["app_metadata"]["provider"] == "email"
    assert "firebase" not in str(um).lower()
    ir(p, "/fazendas/nova")
    salvar(p, nome="Fazenda Ipê", municipio="Ipu", uf="CE", area_total_ha=6)
    enviado(p)
    outro = aparelho(p)
    abrir(outro)
    entrar(outro, email, senha)
    enviado(outro)
    anterior = sessao(outro)
    assert anterior["user"]["id"] == um["user"]["id"]
    outro.evaluate("""() => {
      const chave = Object.keys(localStorage).find(k => /^sb-.*-auth-token$/.test(k))
      localStorage[chave] = JSON.stringify({ ...JSON.parse(localStorage[chave]), expires_at: 1, access_token: 'vencido' })
    }""")
    outro.reload()
    ver(outro, "Fazenda Ipê")
    outro.wait_for_function("""anterior => {
      const chave = Object.keys(localStorage).find(k => /^sb-.*-auth-token$/.test(k))
      return chave && JSON.parse(localStorage[chave]).refresh_token !== anterior
    }""", arg=anterior["refresh_token"])
    enviado(outro)
    assert sessao(outro)["user"]["id"] == um["user"]["id"]
    assert [f["nome"] for f in linhas(outro, "fazendas")] == ["Fazenda Ipê"]
    assert not outro.falhas


def TST_E2E_132(p):
    """Recuperar uma senha e excluir a conta exige autenticação, sem deixar a identidade no provedor."""
    abrir(p)
    email, velha, nova = novo_email(), "Colheita de janeiro", "Milho colhido em julho"
    tocar(p, "Criar conta")
    p.fill("#email", email)
    p.fill("#senha", velha)
    p.get_by_role("checkbox").click()
    tocar(p, "Criar conta")
    ver(p, "Confira sua caixa")
    assert usar_link(p, carta(p, email, "VERIFY_EMAIL")).ok
    p.fill("#senha", velha)
    tocar(p, "Entrar")
    enviado(p)
    assert linhas(p, "perfis")[0]["termos_aceitos_em"]
    antes = sessao(p)
    ir(p, "/mais")
    tocar(p, "Sair da conta")
    p.get_by_role("link", name="Entrar com e-mail").click()
    p.fill("#email", email)
    tocar(p, "Esqueci minha senha")
    tocar(p, "Enviar link de recuperação")
    ver(p, "Se houver uma conta")
    assert usar_link(p, carta(p, email, "PASSWORD_RESET"), nova).ok
    p.fill("#senha", velha)
    tocar(p, "Entrar")
    ver(p, "Confira o e-mail e a senha")
    p.fill("#senha", nova)
    tocar(p, "Entrar")
    enviado(p)
    assert sessao(p)["user"]["id"] == antes["user"]["id"]
    ir(p, "/perfil")
    tocar(p, "Excluir minha conta")
    p.fill("#confirmar-exclusao", "EXCLUIR")
    p.fill("#senha-exclusao", velha)
    tocar(p, "Excluir conta")
    ver(p, "Confira a senha da conta")
    assert linhas(p, "perfis")
    p.fill("#senha-exclusao", nova)
    tocar(p, "Excluir conta")
    ver(p, "Continuar com o Google")
    entrar(p, email, nova)
    ver(p, "Confira o e-mail e a senha")
    assert sessao(p) is None


def TST_E2E_133(p):
    """Se o Google ocupar o e-mail durante a confirmação, cada identidade continua separada."""
    abrir(p)
    email, senha = novo_email(), "Sementes de janeiro"
    tocar(p, "Criar conta")
    p.fill("#email", email)
    p.fill("#senha", senha)
    tocar(p, "Criar conta")
    ver(p, "Para criar a conta, confirme")
    expect(p.get_by_role("checkbox")).not_to_be_checked()
    p.get_by_role("checkbox").click()
    tocar(p, "Criar conta")
    ver(p, "Confira sua caixa")
    link = carta(p, email, "VERIFY_EMAIL")
    outro = aparelho(p)
    abrir(outro)
    if android:
        tocar(outro, "Continuar com o Google")
        voltar(outro, navegador(outro, email))
    else:
        pelo_google(outro, email)
    aceitar(outro)
    ir(outro, "/fazendas/nova")
    salvar(outro, nome="Fazenda da conta Google", municipio="Ipu", uf="CE", area_total_ha=6)
    enviado(outro)
    assert usar_link(p, link).ok
    p.fill("#senha", senha)
    tocar(p, "Entrar")
    ver(p, "Este endereço já usa outra forma de entrada.")
    assert sessao(p) is None
    assert [f["nome"] for f in linhas(outro, "fazendas")] == ["Fazenda da conta Google"]
    assert not outro.falhas


if __name__ == "__main__":
    executar(globals(), app=RAIZ / ("node_modules/.apk-google" if android else "node_modules/.site-google"))

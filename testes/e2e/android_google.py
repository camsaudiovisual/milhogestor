"""Conta do Google dentro do APK. Só o Android e o endereço do Supabase são simulados. Antes, gere o pacote com:
VITE_LOGIN_GOOGLE=sim VITE_SUPABASE_URL=https://milho.supabase.co VITE_SUPABASE_PUBLISHABLE_KEY=local
VITE_RESPONSAVEL=Teste VITE_CONTATO_PRIVACIDADE=teste@exemplo.com npm run android:web -- --outDir node_modules/.apk-google"""
from urllib.parse import urlsplit

from android import guardados, inicio, trocar
from base import RAIZ, enviado, executar, expect, ir, linhas, novo_email, salvar, sessao, tocar, ver

SUPABASE = "https://milho.supabase.co"
CORS = {"access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*"}


def preparar(p):
    """Leva o endereço do Supabase ao servidor local e põe no lugar a ponte que o MainActivity.java oferece."""
    def levar(r):
        if r.request.method == "OPTIONS":
            return r.fulfill(status=204, headers=CORS)
        q = r.request
        resposta = p.request.fetch(q.url.replace(SUPABASE, p.base), method=q.method, data=q.post_data_buffer,
                                   headers={k: v for k, v in q.headers.items() if k in ("authorization", "content-type", "prefer")})
        r.fulfill(status=resposta.status, body=resposta.body(), headers=CORS | {"content-type": resposta.headers.get("content-type", "")})
    p.context.route(SUPABASE + "/**", levar)
    p.add_init_script("""window.MilhoGestor = {
      versao: () => '0.1.0', verificar() {}, limparHistorico() {}, salvar() {}, tema() {}, ocupado() {},
      entrar(url) { window.aberto = url },
      retorno() { const v = sessionStorage.volta ?? ''; delete sessionStorage.volta; return v },
    }""")


def navegador(p, email, acao="entrar"):
    """Faz no navegador do celular o que a pessoa faria e devolve o que o Android recebe no endereço de volta."""
    p.wait_for_function("window.aberto")
    url = p.evaluate("() => { const u = window.aberto; delete window.aberto; return u }")
    assert url.startswith(SUPABASE + "/auth/v1/authorize?provider=google&"), url
    tela = p.request.get(url.replace(SUPABASE, p.base)).text()
    campos = dict(x.split('" value="') for x in (parte.split('">')[0] for parte in tela.split('type="hidden" name="')[1:]))
    assert campos["code_challenge"]
    r = p.request.get(p.base + "/auth/v1/google-de-teste", params=dict(campos, email=email, nome="Maria do Teste", acao=acao), max_redirects=0)
    destino = urlsplit(r.headers["location"])
    assert (destino.scheme, destino.netloc) == ("br.com.camsaudiovisual.milhogestor", "entrar")
    return destino.query


def voltar(p, volta):
    p.evaluate("v => { sessionStorage.volta = v; dispatchEvent(new Event('milho-entrar')) }", volta)


def aceitar(p):
    ver(p, "Falta só o seu aceite")
    p.get_by_role("checkbox").click()
    tocar(p, "Continuar")
    enviado(p)


def TST_E2E_93(p):
    """Entrar com o Google sincroniza a conta, e sair dela não toca nos registros locais, que nunca são enviados."""
    preparar(p)
    inicio(p, False)
    ir(p, "/fazendas/nova")
    salvar(p, nome="Só no celular", municipio="Ipu", uf="CE", area_total_ha=50)
    p.reload()
    ver(p, "Só no celular")
    trocar(p)
    email = novo_email()
    tocar(p, "Continuar com o Google")
    voltar(p, navegador(p, email))
    aceitar(p)
    ir(p, "/fazendas/nova")
    salvar(p, nome="Na nuvem", municipio="Vale", uf="CE", area_total_ha=10)
    enviado(p)
    assert [f["nome"] for f in linhas(p, "fazendas")] == ["Na nuvem"]
    ir(p, "/fazendas")
    ver(p, "Na nuvem")
    expect(p.get_by_text("Só no celular")).to_have_count(0)
    p.reload()
    ver(p, "Na nuvem")
    conta = sessao(p)
    ir(p, "/mais")
    ver(p, "Meu plano")
    tocar(p, "Sair da conta")
    ver(p, "Por onde quer começar?")
    assert not sessao(p) and conta["user"]["id"] not in str(p.evaluate("indexedDB.databases()"))
    tocar(p, "Meus registros")
    ir(p, "/fazendas")
    ver(p, "Só no celular")
    assert not guardados(p)["fila"]
    assert [f["nome"] for f in linhas(p, "fazendas", conta)] == ["Na nuvem"]


def TST_E2E_94(p):
    """O Android fechou o app durante o login: ele termina ao abrir. Desistência e código de outro aparelho não entram."""
    preparar(p)
    p.goto("/")
    tocar(p, "Continuar com o Google")
    voltar(p, navegador(p, novo_email(), "cancelar"))
    ver(p, "A entrada com o Google não foi concluída.")
    voltar(p, "code=00000000-0000-4000-8000-000000000000")
    p.wait_for_timeout(500)
    ver(p, "A entrada com o Google não foi concluída.")
    assert not sessao(p)
    tocar(p, "Continuar com o Google")
    volta = navegador(p, novo_email())
    p.evaluate("v => { sessionStorage.volta = v }", volta)
    p.reload()
    aceitar(p)
    # O mesmo endereço aberto de novo não derruba quem já entrou.
    voltar(p, volta)
    p.wait_for_timeout(500)
    assert sessao(p)
    ir(p, "/fazendas")
    ver(p, "Cadastre sua primeira fazenda")


def TST_E2E_95(p):
    """Um código recebido com o perfil local aberto não apaga nem mistura os registros dele."""
    preparar(p)
    inicio(p, False)
    ir(p, "/fazendas/nova")
    salvar(p, nome="Só no celular", municipio="Ipu", uf="CE", area_total_ha=50)
    p.reload()
    ver(p, "Só no celular")
    voltar(p, "code=falso")
    p.wait_for_timeout(500)
    ver(p, "Só no celular")
    trocar(p)
    tocar(p, "Continuar com o Google")
    volta = navegador(p, novo_email())
    tocar(p, "Meus registros")
    ver(p, "Só no celular")
    voltar(p, volta)
    aceitar(p)
    assert not linhas(p, "fazendas")
    ir(p, "/mais")
    tocar(p, "Sair da conta")
    tocar(p, "Meus registros")
    ver(p, "Só no celular")


if __name__ == "__main__":
    executar(globals(), app=RAIZ / "node_modules/.apk-google")

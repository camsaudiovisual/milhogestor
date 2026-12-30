"""Conta do Google dentro do APK. O servidor é o de verdade, da pasta servidor/. São simulados o Android, o Google e o endereço. Antes, gere o pacote com:
VITE_LOGIN_GOOGLE=sim VITE_SUPABASE_URL=https://milho.supabase.co VITE_SUPABASE_PUBLISHABLE_KEY=local
VITE_RESPONSAVEL=Teste VITE_CONTATO_PRIVACIDADE=teste@exemplo.com npm run android:web -- --outDir node_modules/.apk-google"""
from urllib.parse import urlsplit

from android import guardados, inicio, trocar
from base import RAIZ, aceitar, enviado, executar, expect, ir, linhas, novo_email, salvar, sessao, tocar, ver
from fotos import no_servidor
from offline import escolher_foto

SUPABASE = "https://milho.supabase.co"
LEVADOS = ("authorization", "content-type", "prefer", "access-control-request-headers")


def preparar_rede(p):
    """Leva o endereço do servidor ao servidor local, com as respostas dele por inteiro."""
    def levar(r):
        q = r.request
        resposta = p.request.fetch(q.url.replace(SUPABASE, p.base), method=q.method, data=q.post_data_buffer,
                                   headers={k: v for k, v in q.headers.items() if k in LEVADOS} | {"origin": p.base}, max_redirects=0)
        r.fulfill(status=resposta.status, body=resposta.body(), headers=resposta.headers)
    p.context.route(SUPABASE + "/**", levar)


def preparar(p):
    """Põe no lugar a ponte que o MainActivity.java oferece."""
    preparar_rede(p)
    p.add_init_script("""window.MilhoGestor = {
      versao: () => '0.1.0', verificar() { window.verificacaoManual = window.atualizacaoAutenticada },
      sessaoAtualizacao(token, renovacao) { window.atualizacaoAutenticada = !!token; window.renovacao = renovacao },
      limparHistorico() {}, salvar() {}, tema() {}, ocupado() {}, avisos() {},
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
    assert p.evaluate("window.atualizacaoAutenticada") is True
    ir(p, "/envio")
    tocar(p, "Verificar atualização")
    p.wait_for_function("window.verificacaoManual === true && window.renovacao === true")
    ir(p, "/mais")
    ver(p, "Meu plano")
    tocar(p, "Sair da conta")
    ver(p, "Entre na sua conta")
    assert not sessao(p) and conta["user"]["id"] not in str(p.evaluate("indexedDB.databases()"))
    assert p.evaluate("window.atualizacaoAutenticada") is False
    tocar(p, "Meus registros")
    ir(p, "/fazendas")
    ver(p, "Só no celular")
    assert not guardados(p)["fila"]
    # Sair encerra o acesso no servidor. Para conferir o que ficou lá, a pessoa entra de novo.
    trocar(p)
    tocar(p, "Continuar com o Google")
    voltar(p, navegador(p, email))
    enviado(p)
    assert [f["nome"] for f in linhas(p, "fazendas")] == ["Na nuvem"]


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


def TST_E2E_99(p):
    """Os registros feitos sem conta só vão para a conta depois do toque, com as fotos, uma vez, e continuam no aparelho."""
    preparar(p)
    inicio(p, False)
    ir(p, "/fazendas/nova")
    salvar(p, nome="Boa Lua", municipio="Ipu", uf="CE", area_total_ha=50)
    ir(p, "/talhoes/novo")
    salvar(p, nome="Sul", area_ha=8)
    ir(p, "/diario/novo?tipo=chuva")
    escolher_foto(p)
    salvar(p, descricao="Chuva boa", quantidade=37, talhao_id="Sul")
    antes = guardados(p)
    assert [f[0] for f in antes["fotos"]] == ["local"]
    trocar(p)
    tocar(p, "Continuar com o Google")
    voltar(p, navegador(p, novo_email()))
    aceitar(p)
    ver(p, "3 registros estão só neste aparelho")
    assert not linhas(p, "fazendas")
    tocar(p, "Agora não")
    ir(p, "/mais")
    ir(p, "/")
    ver(p, "Comece por aqui")
    expect(p.get_by_text("Levar seus registros para a conta?")).to_have_count(0)
    ir(p, "/perfil")
    # Sem internet, a cópia fica na fila e segue quando o sinal volta.
    p.context.set_offline(True)
    tocar(p, "Levar para a conta")
    ver(p, "Registros copiados para a conta")
    p.context.set_offline(False)
    ir(p, "/")
    ver(p, "Boa Lua")
    enviado(p)
    conta = sessao(p)
    assert [f["nome"] for f in linhas(p, "fazendas")] == ["Boa Lua"]
    [registro] = linhas(p, "diario")
    [foto] = registro["fotos"]
    assert registro["descricao"] == "Chuva boa" and foto.startswith(conta["user"]["id"] + "/") and no_servidor(p, foto)
    p.reload()
    ir(p, "/perfil")
    ver(p, "Baixar backup")
    expect(p.get_by_text("Levar seus registros para a conta?")).to_have_count(0)
    ir(p, "/mais")
    tocar(p, "Sair da conta")
    ver(p, "Entre na sua conta")
    # Outra pessoa que entre neste aparelho não recebe os mesmos registros.
    tocar(p, "Continuar com o Google")
    voltar(p, navegador(p, novo_email()))
    aceitar(p)
    ver(p, "Comece por aqui")
    p.wait_for_timeout(500)
    expect(p.get_by_text("Levar seus registros para a conta?")).to_have_count(0)
    ir(p, "/mais")
    tocar(p, "Sair da conta")
    tocar(p, "Meus registros")
    ver(p, "Boa Lua")
    assert guardados(p) == antes


if __name__ == "__main__":
    executar(globals(), app=RAIZ / "node_modules/.apk-google", script=RAIZ / "scripts/nuvem-local.mjs")

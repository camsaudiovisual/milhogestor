"""Conta do Google no site de demonstração, com o servidor da pasta servidor/ e um Google de mentira. Antes, gere o site com
as mesmas variáveis do android_google.py e: npx vite build --mode demonstracao --outDir node_modules/.site-google/milhogestor"""
from android_google import preparar_rede
from base import RAIZ, aceitar, aparelho, campo, enviado, executar, expect, ir, linhas, novo_email, pelo_google, salvar, sessao, tocar, ver
from offline import escolher_foto


def verificar_entrada(p):
    p.get_by_role("button", name="Continuar com o Google", exact=True).wait_for()
    expect(p.get_by_text("Salve só neste navegador em")).to_have_count(0)
    expect(p.get_by_role("button", name="Meus registros", exact=True)).to_have_count(0)


def TST_E2E_66(p):
    """Sem instalador público, as ações de entrada conservam a sombra e a área de toque nos dois temas, inclusive sem movimento."""
    preparar_rede(p)
    p.emulate_media(reduced_motion="reduce")
    p.goto("/milhogestor/")
    verificar_entrada(p)
    titulo = p.get_by_role("heading", level=1)
    expect(titulo).to_contain_text("saca de milho")
    expect(titulo.get_by_text("saca de milho", exact=True)).to_have_css("text-decoration-line", "none")
    expect(p.locator('a[href*=".apk"], a[href*="/releases"], a[href*="play.google.com"]')).to_have_count(0)
    acoes = [p.get_by_role("button", name="Continuar com o Google"),
             p.get_by_role("button", name="Explorar fazenda de exemplo")]
    for largura in (320, 390, 1366):
        p.set_viewport_size(dict(width=largura, height=850))
        for tema in ("escuro", "claro"):
            tocar(p, "Usar modo " + tema)
            expect(titulo.get_by_text("saca de milho", exact=True)).to_have_css("color", "rgb(255, 201, 40)")
            for acao in acoes:
                expect(acao).to_be_visible()
                expect(acao).not_to_have_css("box-shadow", "none")
                expect(acao).to_have_css("transform", "none")
                assert acao.bounding_box()["height"] >= 44
            assert p.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth")


def TST_E2E_89(p):
    """Entrar pelo site volta para a subpasta dele, com o código limpo do endereço, e os registros aparecem em outro aparelho."""
    preparar_rede(p)
    p.goto("/milhogestor/")
    email = novo_email()
    pelo_google(p, email, "Cancelar")
    ver(p, "A entrada com o Google não foi concluída.")
    pelo_google(p, email)
    aceitar(p)
    assert p.url == p.base + "/milhogestor/painel", p.url
    ir(p, "/fazendas/nova")
    salvar(p, nome="Na nuvem", municipio="Vale", uf="CE", area_total_ha=10)
    enviado(p)
    outro = aparelho(p)
    preparar_rede(outro)
    outro.goto("/milhogestor/")
    pelo_google(outro, email)
    ver(outro, "Na nuvem")
    # O acesso venceu: o app renova sozinho e continua enviando.
    outro.evaluate("""() => {
      const chave = Object.keys(localStorage).find(k => /^sb-.*-auth-token$/.test(k)), s = JSON.parse(localStorage[chave])
      localStorage[chave] = JSON.stringify({ ...s, expires_at: 1, access_token: 'vencido' })
    }""")
    outro.reload()
    ir(outro, "/fazendas/nova")
    salvar(outro, nome="Depois", municipio="Vale", uf="CE", area_total_ha=10)
    enviado(outro)
    assert len(linhas(p, "fazendas")) == 2
    # Endereço de volta aberto de novo, com o código já gasto.
    outro.reload()
    ir(outro, "/mais")
    tocar(outro, "Sair da conta")
    verificar_entrada(outro)
    assert not sessao(outro)
    outro.goto("/milhogestor/?code=00000000-0000-4000-8000-000000000000.x")
    ver(outro, "A entrada com o Google não foi concluída.")


def TST_E2E_79(p):
    """Tudo o que o app registra chega ao servidor. A foto abre em outro aparelho, e excluir a conta apaga tudo."""
    preparar_rede(p)
    p.goto("/milhogestor/")
    email = novo_email()
    pelo_google(p, email)
    aceitar(p)
    for rota, valores in [
        ("/fazendas/nova", dict(nome="Boa Lua", municipio="Vale", uf="CE", area_total_ha=12)),
        ("/talhoes/novo", dict(nome="Norte", area_ha=4.55)),
        ("/safras/nova", dict(epoca="verao", preco_saca_previsto=50)),
        ("/plantios/novo", dict(talhao_id="Norte", area_plantada_ha=2, cultivar="Sol", produtividade_esperada_sc_ha=100)),
        ("/insumos/novo", dict(nome="NPK", categoria="fertilizante", unidade="kg", estoque_inicial=10)),
        ("/despesas/nova", dict(insumo_id="NPK", quantidade=100, descricao="Compra", valor=1000.55)),
        ("/diario/novo?tipo=adubacao", dict(talhao_id="Norte", insumo_id="NPK", quantidade=30, descricao="Adubar")),
        ("/colheitas/nova", dict(talhao_id="Norte", medida="Sacas", quantidade=200, peso_saca_kg=60, preco_saca=60)),
    ]:
        ir(p, rota)
        if rota.startswith("/diario"):
            escolher_foto(p)
        salvar(p, **valores)
        enviado(p)
    for tabela in ("fazendas", "talhoes", "safras", "plantios", "insumos", "despesas", "diario", "colheitas"):
        assert len(linhas(p, tabela)) == 1, tabela
    outro = aparelho(p)
    preparar_rede(outro)
    outro.goto("/milhogestor/")
    pelo_google(outro, email)
    ver(outro, "Boa Lua")
    ir(outro, "/diario/" + linhas(p, "diario")[0]["id"])
    foto = outro.locator('form img[src^="blob:"]').first
    foto.wait_for()
    assert foto.evaluate("i => i.decode().then(() => i.naturalWidth)") > 100
    conta = sessao(outro)
    ir(outro, "/perfil")
    tocar(outro, "Excluir minha conta")
    outro.fill("#confirmar-exclusao", "EXCLUIR")
    tocar(outro, "Excluir conta")
    verificar_entrada(outro)
    r = p.request.get(p.base + "/rest/v1/fazendas", headers={"Authorization": "Bearer " + conta["access_token"]})
    assert r.status == 401, r.status
    # O primeiro aparelho avisa que o acesso caiu, sem perder o que está nele.
    p.reload()
    p.locator('header a[href$="/envio"][aria-label="Entre de novo para enviar"]').wait_for()
    ver(p, "Boa Lua")


def TST_E2E_118(p):
    """Do simulador, a pessoa vai para o cadastro rápido com o preço e os gastos preenchidos, após entrar na conta pelo Google."""
    preparar_rede(p)
    p.goto("/milhogestor/")
    p.get_by_label("Preço da saca (R$)").fill("70")
    p.get_by_label("Gastos (R$)").fill("5.000")
    tocar(p, "Começar com essa safra")
    p.wait_for_url("**/milhogestor/painel")
    ver(p, "Simulação guardada nesta aba")
    pelo_google(p, novo_email())
    aceitar(p)
    p.get_by_role("link", name="Usar simulação").click()
    p.wait_for_url("**/milhogestor/comecar?simulacao=1")
    expect(campo(p, "preco")).to_have_value("70")
    expect(campo(p, "gastos")).to_have_value("5.000")
    salvar(p, nome="Cedro", municipio="Crato", uf="CE", area_0=6)
    p.wait_for_url("**/milhogestor/painel")
    enviado(p)
    ver(p, "R$ 5.000")


def TST_E2E_100(p):
    """Na web, o perfil local antigo não abre o painel nem substitui a conta. A demonstração é isolada."""
    preparar_rede(p)
    p.goto("/milhogestor/")
    verificar_entrada(p)
    p.evaluate("""() => {
      localStorage.setItem("milhogestor-usuario", JSON.stringify({id:"41493a78-93af-4456-8622-a3bf49d6665f",email:"Meus registros"}))
      sessionStorage.setItem("milhogestor-usuario", "sim")
    }""")
    p.goto("/milhogestor/painel")
    ver(p, "Entre para abrir seu painel")
    tocar(p, "Explorar fazenda de exemplo")
    ver(p, "Fazenda Santa Rita")
    p.reload()
    ver(p, "Fazenda Santa Rita")
    assert p.evaluate("JSON.parse(localStorage['milhogestor-usuario']).email") == "Meus registros"
    p.get_by_role("link", name="Voltar à página inicial").click()
    verificar_entrada(p)
    pelo_google(p, novo_email())
    aceitar(p)
    id_conta = sessao(p)["user"]["id"]
    p.goto("/milhogestor/")
    ver(p, "Voltar ao painel")
    expect(p.get_by_role("heading", level=1)).to_contain_text("saca de milho")
    p.locator("nav").get_by_role("link", name="Voltar ao painel").click()
    ver(p, "Comece por aqui")
    enviado(p)
    assert sessao(p)["user"]["id"] == id_conta


if __name__ == "__main__":
    executar(globals(), app=RAIZ / "node_modules/.site-google")

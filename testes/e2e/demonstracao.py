"""Site de demonstração, sem conta, na subpasta do GitHub Pages. Rode npm run demonstracao antes de executar este arquivo."""
from datetime import date, timedelta

from android import guardados, trocar
from base import CEPEA, CONAB, MUNICIPIOS, RAIZ, TEMPO, campo, executar, expect, ir, salvar, tocar, ver


def TST_E2E_96(p):
    """Abre na subpasta, funciona sem internet, guarda os registros no navegador e não chama nenhum servidor de contas."""
    consultadas = []
    p.on("request", lambda r: consultadas.append(r.url))
    p.goto("/milhogestor/")
    p.locator('img[src="/milhogestor/fotos/colheitadeira.webp"]').evaluate("i => i.decode()")
    p.evaluate("navigator.serviceWorker.ready.then(() => 1)")
    tocar(p, "Explorar fazenda de exemplo")
    ver(p, "Fazenda Santa Rita")
    p.locator('a[href="/milhogestor/mais"]').click()
    p.wait_for_url("**/milhogestor/mais")
    tocar(p, "Trocar de perfil")
    tocar(p, "Meus registros")
    p.reload()
    ver(p, "Cadastre a fazenda")
    p.context.set_offline(True)
    ir(p, "/fazendas/nova")
    p.reload()
    salvar(p, nome="Do navegador", municipio="Ipu", uf="CE", area_total_ha=50)
    p.reload()
    ver(p, "Do navegador")
    assert not guardados(p)["fila"]
    ir(p, "/envio")
    ver(p, "Limpar os dados dele apaga tudo.")
    expect(p.get_by_role("button", name="Verificar atualização")).to_have_count(0)
    ir(p, "/perfil")
    with p.expect_download():
        tocar(p, "Baixar backup")
    trocar(p)
    tocar(p, "Explorar fazenda de exemplo")
    ir(p, "/relatorios")
    with p.expect_download() as pdf:
        tocar(p, "Baixar PDF")
    assert pdf.value.path().read_bytes().startswith(b"%PDF")
    p.context.set_offline(False)
    p.goto("/milhogestor/privacidade")
    ver(p, "O GitHub hospeda este site.")
    assert all(url.startswith((p.base + "/milhogestor/", "blob:", CEPEA.rstrip("*"), CONAB, TEMPO.rstrip("*"), MUNICIPIOS.rstrip("*"))) for url in consultadas), consultadas


def TST_E2E_97(p):
    """Apagar o perfil em uma aba fecha o mesmo perfil na outra."""
    p.goto("/milhogestor/")
    tocar(p, "Meus registros")
    ver(p, "Cadastre a fazenda")
    outra = p.context.new_page()
    outra.goto(p.base + "/milhogestor/")
    ver(outra, "Cadastre a fazenda")
    ir(p, "/perfil")
    tocar(p, "Apagar este perfil")
    p.locator("#confirmar-exclusao").fill("EXCLUIR")
    tocar(p, "Apagar perfil")
    ver(p, "Explorar fazenda de exemplo")
    ver(outra, "Explorar fazenda de exemplo")


def TST_E2E_98(p):
    """Com fazendas em mais de um estado, o app oferece os preços recentes e a pessoa escolhe."""
    dia = date.today() - timedelta(days=5)
    semana = dict(de=str(dia - timedelta(days=4)), ate=str(dia))
    precos = dict(CE=dict(semana, kg=1.17), MT=dict(semana, kg=0.72), PA=dict(de="2026-01-05", ate="2026-01-09", kg=2))
    p.context.route(CONAB, lambda r: r.fulfill(json=precos, headers={"access-control-allow-origin": "*"}))
    p.goto("/milhogestor/")
    tocar(p, "Meus registros")
    p.wait_for_function("() => localStorage['milhogestor-conab']")
    for nome, uf in (("Do Ceará", "CE"), ("Do Mato Grosso", "MT"), ("Do Pará", "PA")):
        ir(p, "/fazendas/nova")
        salvar(p, nome=nome, municipio="Centro", uf=uf, area_total_ha=10)
    ir(p, "/safras/nova")
    usar = p.get_by_role("button", name="Usar ")
    expect(campo(p, "preco_saca_previsto")).to_have_value("")
    expect(usar).to_have_text(["Usar R$\xa070,20, Conab em CE", "Usar R$\xa043,20, Conab em MT"])
    usar.last.click()
    expect(campo(p, "preco_saca_previsto")).to_have_value("43,20")


def TST_E2E_58(p):
    """A vitrine anima em tela, conserva o quadro pausado e respeita a escolha da cena e do movimento."""
    vitrine = p.locator("#vitrine")
    figura = vitrine.locator("figure")
    progresso = vitrine.locator('button[aria-pressed="true"] i')

    def cena(nome, imagem):
        expect(vitrine.get_by_role("button", pressed=True)).to_have_accessible_name(nome)
        foto = figura.locator(f'img[src="/milhogestor/fotos/app-{imagem}.webp"]')
        expect(foto).to_be_visible()
        foto.evaluate("i => i.decode()")
        assert p.evaluate("""[localStorage, sessionStorage].every(s => s.getItem('milhogestor-usuario') === null)""")

    def congelada():
        expect(vitrine).to_have_attribute("data-rodando", "false")
        expect(progresso).to_have_css("animation-play-state", "paused")
        # Compare o relógio da barra e os da própria cena depois de o navegador efetivar a pausa.
        antes, depois = vitrine.evaluate("""async e => {
          const animacoes = e.getAnimations({subtree: true})
          await Promise.all(animacoes.map(a => a.ready))
          const ler = () => animacoes.map(a => [a.playState, a.currentTime])
          const inicio = ler()
          await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
          return [inicio, ler()]
        }""")
        assert len(antes) >= 2 and all(estado == "paused" for estado, _ in antes), antes
        assert antes == depois, (antes, depois)
        return progresso.evaluate("e => e.getAnimations()[0].currentTime")

    def rodando(desde):
        expect(figura).to_be_in_viewport(ratio=0.5)
        expect(vitrine).to_have_attribute("data-rodando", "true")
        barra = progresso.evaluate_handle("e => e.getAnimations()[0]")
        try:
            assert barra.evaluate("a => a.currentTime") >= desde
            p.wait_for_function("([a, t]) => a.playState === 'running' && a.currentTime > t",
                                arg=[barra, desde], timeout=1500)
        finally:
            barra.dispose()

    def acelerar():
        # Mude só a velocidade. O motor conclui o CSS e dispara animationend por conta própria.
        vitrine.evaluate("e => e.getAnimations({subtree: true}).forEach(a => a.playbackRate = 16)")

    p.emulate_media(reduced_motion="no-preference")
    p.goto("/milhogestor/")
    expect(figura).not_to_be_in_viewport()
    assert congelada() == 0
    figura.scroll_into_view_if_needed()
    rodando(0)
    cena("Diário", "diario")
    tocar(p, "Pausar demonstração")
    expect(vitrine.get_by_role("button", name="Continuar demonstração")).to_be_visible()
    expect(figura).to_be_in_viewport(ratio=0.5)
    pausa = congelada()
    assert pausa > 0
    tela = figura.locator(".cena")
    pequena = tela.bounding_box()["width"]
    tocar(p, "Ampliar tela")
    expect(figura).to_have_attribute("data-ampliada", "true")
    quadro = figura.bounding_box()
    grande = tela.bounding_box()
    assert grande["width"] > pequena
    assert abs(grande["width"] / grande["height"] - 390 / 760) < 0.001
    assert abs(grande["x"] + grande["width"] / 2 - quadro["x"] - quadro["width"] / 2) < 1
    assert congelada() == pausa
    tocar(p, "Ver foto")
    assert tela.bounding_box()["width"] == pequena
    assert congelada() == pausa
    tocar(p, "Continuar demonstração")
    rodando(pausa)
    p.evaluate("scrollTo({top: 0, behavior: 'instant'})")
    expect(figura).not_to_be_in_viewport()
    fora = congelada()
    assert fora > pausa
    figura.scroll_into_view_if_needed()
    rodando(fora)

    for nome, imagem in [("Gastos", "gastos"), ("Resultado", "resultado")]:
        acelerar()
        cena(nome, imagem)
        rodando(0)
    acelerar()
    rever = vitrine.get_by_role("button", name="Rever demonstração")
    expect(rever).to_be_visible()
    cena("Resultado", "resultado")
    rever.click()
    cena("Diário", "diario")
    rodando(0)
    tocar(p, "Gastos")
    cena("Gastos", "gastos")
    rodando(0)
    acelerar()
    expect(rever).to_be_visible()
    cena("Gastos", "gastos")

    rever.click()
    rodando(0)
    p.emulate_media(reduced_motion="reduce")
    expect(vitrine).to_have_attribute("data-rodando", "false")
    expect(vitrine.locator(".controle-demo button")).to_have_text(["Ver Gastos"])
    expect(progresso).to_have_count(0)
    assert figura.evaluate("e => e.getAnimations({subtree: true}).length") == 0
    tocar(p, "Ver Gastos")
    cena("Gastos", "gastos")
    tocar(p, "Resultado")
    cena("Resultado", "resultado")
    assert figura.evaluate("e => e.getAnimations({subtree: true}).length") == 0


def TST_E2E_59(p):
    """O atalho por teclado abre a cena no celular deitado. A paisagem segue a rolagem nos dois sentidos."""
    p.set_viewport_size(dict(width=844, height=390))
    p.emulate_media(reduced_motion="no-preference")
    p.goto("/milhogestor/")
    trator = p.locator(".paisagem .trator")
    vitrine = p.locator("#vitrine")
    expect(trator).to_be_visible()
    p.evaluate("document.fonts.ready")
    origem = trator.evaluate("e => getComputedStyle(e).translate")
    p.evaluate("scrollTo({top: 170, behavior: 'instant'})")
    expect(trator).not_to_have_css("translate", origem)
    p.evaluate("scrollTo({top: 0, behavior: 'instant'})")
    expect(trator).to_have_css("translate", origem)
    p.get_by_role("link", name="Ver como funciona").press("Enter")
    expect(vitrine).to_have_attribute("data-rodando", "true")
    expect(vitrine.locator(".celular")).to_be_in_viewport(ratio=0.99)
    expect(vitrine.locator(".controle-demo")).to_be_in_viewport(ratio=0.99)
    expect(vitrine.get_by_role("button", name="Ampliar tela")).to_be_in_viewport(ratio=0.99)
    p.emulate_media(reduced_motion="reduce")
    expect(trator).to_have_css("translate", "none")
    expect(vitrine).to_have_attribute("data-rodando", "false")
    assert not p.evaluate("localStorage.getItem('milhogestor-usuario')")


def TST_E2E_118(p):
    """Do simulador, a pessoa vai para o cadastro rápido com o preço e os gastos preenchidos, no perfil local."""
    p.goto("/milhogestor/")
    p.get_by_label("Preço da saca (R$)").fill("70")
    p.get_by_label("Gastos (R$)").fill("5.000")
    tocar(p, "Começar com essa safra")
    p.wait_for_url("**/comecar?**")
    expect(campo(p, "preco")).to_have_value("70")
    expect(campo(p, "gastos")).to_have_value("5.000")
    salvar(p, nome="Cedro", municipio="Crato", uf="CE", area_0=6)
    p.wait_for_url("**/milhogestor/")
    ver(p, "R$ 5.000")


def TST_E2E_78(p):
    """A vitrine não cria perfil. O custo leva ao Financeiro e a busca preserva o tipo do diário."""
    p.goto("/milhogestor/")
    p.get_by_role("link", name="Ver como funciona").click()
    custo_simulado = p.get_by_label("Simulação do custo por saca")
    expect(custo_simulado).to_contain_text("R$ 15,63")
    p.get_by_label("Gastos (R$)").clear()
    expect(custo_simulado).to_contain_text("Informe os gastos")
    p.get_by_label("Gastos (R$)").fill("1.200,30")
    p.get_by_label("Sacas previstas").fill("0")
    expect(custo_simulado).to_contain_text("maior que zero")
    p.get_by_label("Sacas previstas").fill("10")
    expect(custo_simulado).to_contain_text("R$ 120,03")
    # 10 sacas a 150 = 1.500. Menos 1.200,30 = 299,70, ou 20% da venda.
    p.get_by_label("Preço da saca (R$)").fill("150")
    expect(custo_simulado).to_contain_text("Lucro de R$ 299,70, margem de 20%")
    p.get_by_label("Preço da saca (R$)").fill("100")
    expect(custo_simulado).to_contain_text("Prejuízo de R$ 200,30, margem de -20%")
    for nome, imagem in [("Diário", "diario"), ("Gastos", "gastos"), ("Resultado", "resultado")]:
        tocar(p, nome)
        expect(p.get_by_role("button", name=nome, exact=True)).to_have_attribute("aria-pressed", "true")
        p.locator(f'#vitrine img[src="/milhogestor/fotos/app-{imagem}.webp"]').evaluate("i => i.decode()")
    expect(custo_simulado).to_contain_text("R$ 120,03")
    p.locator("summary").first.click()
    expect(p.locator("details[open]")).to_have_count(1)
    assert not p.evaluate("localStorage.getItem('milhogestor-usuario')")
    p.get_by_role("link", name="Voltar ao início").click()
    tocar(p, "Explorar fazenda de exemplo")
    custo = p.get_by_role("link", name="Custo estimado por saca")
    expect(custo).to_contain_text("R$ 15,63")
    custo.click()
    p.wait_for_url("**/milhogestor/financeiro")
    p.locator('a[href="/milhogestor/registrar"]:visible').click()
    busca = p.get_by_role("textbox", name="Buscar atividade")
    busca.fill("inexistente")
    ver(p, "Nenhuma atividade encontrada")
    tocar(p, "Limpar busca")
    expect(busca).to_be_focused()
    busca.fill("ADUBACAO")
    expect(p.locator(".conteudo a")).to_have_count(1)
    p.get_by_role("link", name="Adubação").click()
    expect(campo(p, "tipo")).to_have_value("adubacao")


if __name__ == "__main__":
    executar(globals(), app=RAIZ / "dist-demonstracao")

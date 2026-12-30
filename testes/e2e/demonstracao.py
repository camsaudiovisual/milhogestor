"""Site de demonstração, sem conta, na subpasta do GitHub Pages. Rode npm run demonstracao antes de executar este arquivo."""
from base import CEPEA, CONAB, MUNICIPIOS, RAIZ, TEMPO, executar, expect, tocar, ver


def TST_E2E_96(p):
    """Abre na subpasta, mantém a consulta sem internet, sem criar perfil ou chamar o servidor de contas."""
    consultadas = []
    p.on("request", lambda r: consultadas.append(r.url))
    p.goto("/milhogestor/")
    p.locator('img[src="/milhogestor/fotos/colheitadeira.webp"]').evaluate("i => i.decode()")
    p.evaluate("navigator.serviceWorker.ready.then(() => 1)")
    tocar(p, "Explorar fazenda de exemplo")
    ver(p, "Fazenda Santa Rita")
    p.wait_for_url("**/milhogestor/painel?demo=1")
    p.context.set_offline(True)
    p.reload()
    ver(p, "Fazenda Santa Rita")
    p.get_by_role("link", name="Fazendas", exact=True).click()
    p.wait_for_url("**/milhogestor/fazendas?demo=1")
    ver(p, "Baixada")
    expect(p.get_by_role("link", name="Nova fazenda")).to_have_count(0)
    p.get_by_role("link", name="Mais", exact=True).click()
    p.wait_for_url("**/milhogestor/mais?demo=1")
    expect(p.get_by_role("button", name="Trocar de perfil")).to_have_count(0)
    expect(p.get_by_role("button", name="Verificar atualização")).to_have_count(0)
    p.get_by_role("link", name="Relatórios", exact=True).click()
    p.wait_for_url("**/milhogestor/relatorios?demo=1")
    with p.expect_download() as pdf:
        tocar(p, "Baixar PDF")
    assert pdf.value.path().read_bytes().startswith(b"%PDF")
    p.get_by_role("link", name="Voltar à página inicial").click()
    p.wait_for_url("**/milhogestor/")
    expect(p.get_by_role("button", name="Meus registros")).to_have_count(0)
    assert not p.evaluate("localStorage.getItem('milhogestor-usuario')")
    p.context.set_offline(False)
    p.goto("/milhogestor/privacidade")
    ver(p, "O GitHub hospeda este site.")
    assert all(url.startswith((p.base + "/milhogestor/", "blob:", CEPEA.rstrip("*"), CONAB, TEMPO.rstrip("*"), MUNICIPIOS.rstrip("*"))) for url in consultadas), consultadas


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
    tocar(p, "Reduzir tela")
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


def TST_E2E_78(p):
    """A vitrine não cria perfil. O custo leva ao Financeiro em modo de consulta."""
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
    p.wait_for_url("**/milhogestor/financeiro?demo=1")
    expect(p.get_by_role("link", name="Registrar", exact=True)).to_have_count(0)
    expect(p.get_by_role("link", name="Voltar à página inicial")).to_have_count(1)


def TST_E2E_134(p):
    """A rolagem sincroniza as cinco capturas, os textos e os destaques nos dois sentidos."""
    p.emulate_media(reduced_motion="no-preference")
    p.goto("/milhogestor/")
    vitrine = p.locator("#vitrine")
    vitrine.wait_for()
    p.evaluate("document.fonts.ready")
    palco = vitrine.locator(".demo-pin")
    for largura, altura in [(390, 844), (1280, 800)]:
        p.set_viewport_size(dict(width=largura, height=altura))
        expect(palco).to_have_css("position", "sticky")
        inicio, percurso = vitrine.evaluate("""e => [
          scrollY + e.getBoundingClientRect().top, e.offsetHeight - e.querySelector('.demo-pin').offsetHeight
        ]""")
        assert percurso > altura

        def rolar(fracao):
            p.evaluate("top => scrollTo({top, behavior: 'instant'})", inicio + percurso * fracao)
            p.evaluate("new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(() => ok())))")

        cenas = [(.12, "Diário", "diario", ".toque-demo"), (.25, "Diário", "feita", None),
                 (.42, "Gastos", "despesa", ".toque-demo"), (.58, "Gastos", "gastos", ".foco-diesel"),
                 (.89, "Resultado", "resultado", ".foco-saca")]
        for fracao, nome, captura, detalhe in cenas + cenas[-2::-1]:
            rolar(fracao)
            expect(vitrine).to_have_attribute("data-rodando", "false")
            expect(vitrine.get_by_role("button", pressed=True)).to_have_accessible_name(nome)
            assert abs(palco.bounding_box()["y"]) <= 1
            expect(vitrine.locator(".legenda-cena[aria-hidden=false]")).to_have_css("opacity", "1")
            camada = vitrine.locator(".captura-" + captura)
            camada.evaluate("i => i.decode()")
            expect(camada).to_have_css("opacity", "1")
            assert camada.evaluate("i => [...i.parentElement.querySelectorAll('img')].filter(x => +getComputedStyle(x).opacity > 0).at(-1) === i")
            if detalhe:
                assert vitrine.locator(detalhe).evaluate("e => +getComputedStyle(e).opacity > .8")
        rolar(1.15)
        assert palco.bounding_box()["y"] < -20
        expect(p.locator("#simulador")).to_be_in_viewport()
    assert not p.evaluate("localStorage.getItem('milhogestor-usuario')")


def TST_E2E_135(p):
    """A seleção por teclado mantém o foco. A reprodução cede imediatamente à âncora do simulador."""
    p.emulate_media(reduced_motion="no-preference")
    p.goto("/milhogestor/")
    vitrine = p.locator("#vitrine")
    p.get_by_role("link", name="Ver como funciona").press("Enter")
    expect(vitrine).to_have_attribute("data-rodando", "true")
    expect(vitrine).to_be_focused()
    p.keyboard.press("Tab")
    expect(vitrine.get_by_role("button", name="Diário", exact=True)).to_be_focused()
    p.keyboard.press("ArrowRight")
    gastos = vitrine.get_by_role("button", name="Gastos", exact=True)
    expect(gastos).to_be_focused()
    expect(gastos).to_have_attribute("aria-pressed", "true")
    p.keyboard.press("Space")
    expect(vitrine).to_have_attribute("data-rodando", "true")
    vitrine.get_by_role("link", name="Ir para o simulador").press("Enter")
    expect(p.locator("#simulador")).to_be_focused()
    expect(p.get_by_label("Gastos (R$)")).to_be_in_viewport(ratio=1)
    expect(vitrine).to_have_attribute("data-rodando", "false")


def TST_E2E_136(p):
    """Um link direto resiste à recarga. Voltar pelo menu reproduz a sequência sem saltar uma tela."""
    p.set_viewport_size(dict(width=1280, height=800))
    p.emulate_media(reduced_motion="no-preference")
    p.goto("/milhogestor/#simulador")
    p.reload()
    expect(p.locator("#simulador")).to_be_focused()
    expect(p.get_by_label("Gastos (R$)")).to_be_in_viewport(ratio=1)
    p.get_by_role("link", name="Conheça o app", exact=True).click()
    vitrine = p.locator("#vitrine")
    expect(vitrine).to_have_attribute("data-rodando", "true")
    # Um salto para o fim da próxima cena seguido de um retorno só aparece entre quadros.
    vitrine.evaluate("""e => {
      window.percursoDemo = []
      function medir() {
        const barra = e.querySelector('i[data-rodada]')?.getAnimations()[0]
        if (barra && barra.playbackRate === 1) barra.playbackRate = 6
        window.percursoDemo.push([e.dataset.etapa, scrollY])
        if (e.dataset.rodando === 'true') requestAnimationFrame(medir)
      }
      medir()
    }""")
    expect(vitrine.get_by_role("button", name="Rever demonstração")).to_be_visible()
    amostras = p.evaluate("window.percursoDemo")
    assert set(i for i, _ in amostras) == {"0", "1", "2"}
    assert all(y2 >= y1 - 1 for (_, y1), (_, y2) in zip(amostras, amostras[1:])), amostras
    for etapa in ("0", "1", "2"):
        posicoes = [y for i, y in amostras if i == etapa]
        assert max(posicoes) - min(posicoes) > 300, etapa


if __name__ == "__main__":
    executar(globals(), app=RAIZ / "dist-demonstracao")

"""Celular de verdade: telas estreitas, letra grande, teclado aberto, toque, leitor de tela, cores e instalação."""
import json
import re
import shutil
import tempfile
from pathlib import Path

import amostra
from base import COMPUTADOR, DIST, abrir, aparelho, cadastrar, campo, enviado, executar, expect, gravar, ir, na_entrada, novo_email, pelo_google, sair, salvar, servidor, tocar, ver

PUBLICAS = ["/", "/privacidade", "/termos", "/excluir-conta"]
PRINCIPAIS = "/painel /registrar /diario /financeiro /mais /fazendas /safras /plantios /lavoura /colheitas /insumos /relatorios /alertas /envio /plano".split()

MEDIR = """async (alvo) => {
  // Mede a tela parada: no meio da entrada, a planta que cresce cobre a borda do estágio vizinho.
  for (const a of document.getAnimations()) if (Number.isFinite(a.effect.getComputedTiming().endTime)) a.finish()
  const nome = (e) => (e.getAttribute('aria-label') || e.innerText || e.id || e.tagName).trim().replace(/\\s+/g, ' ').slice(0, 40)
  const visiveis = (s) => [...document.querySelectorAll(s)].filter((e) => e.checkVisibility({ visibilityProperty: true }) && e.offsetWidth > 1)
  const problemas = []
  // No celular, innerWidth cresce junto com o que sobra. clientWidth fica com a largura da tela.
  const { scrollWidth, clientWidth } = document.documentElement
  if (scrollWidth > clientWidth) problemas.push(`sobra ${scrollWidth - clientWidth} px de lado`)
  for (const e of visiveis('body *')) {
    if (![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) || e.closest('svg, option')) continue
    const estilo = getComputedStyle(e)
    if (parseFloat(estilo.fontSize) < 12) problemas.push(`letra de ${estilo.fontSize}: ${nome(e)}`)
    if (estilo.overflowX !== 'visible' && e.scrollWidth > e.clientWidth + 1 && !e.matches('input, textarea, select')) problemas.push(`texto cortado: ${nome(e)}`)
    const textos = [...e.childNodes].filter((n) => n.nodeType === 3)
    const linhas = new Set(textos.flatMap((n) => { const r = document.createRange(); r.selectNodeContents(n); return [...r.getClientRects()].map((c) => Math.round(c.top)) })).size
    if (linhas >= 4 && textos.map((n) => n.textContent.trim()).join('').length / linhas < 5) problemas.push(`texto espremido em ${linhas} linhas: ${nome(e)}`)
  }
  for (const e of visiveis('p, span, label, dt, dd, h1, h2, h3, a, button, input, select, textarea, img')) {
    if (e.closest('svg')) continue
    const { right } = e.getBoundingClientRect()
    let caixa = e.parentElement
    while (caixa && getComputedStyle(caixa).overflowX === 'visible') caixa = caixa.parentElement
    // Caixa que rola de lado mostra o resto; a que só esconde corta.
    if (caixa && caixa !== document.body && !/auto|scroll/.test(getComputedStyle(caixa).overflowX) && right > caixa.getBoundingClientRect().right + 1) problemas.push(`cortado na borda: ${nome(e)}`)
  }
  for (const e of visiveis('input, textarea, select, [role=checkbox]'))
    if (!e.getAttribute('aria-label') && !e.getAttribute('aria-labelledby') && !e.labels?.length) problemas.push(`campo sem nome: ${nome(e)}`)
  if (alvo) {
    const tocaveis = 'a, button, select, textarea, input, [role=checkbox], summary'
    for (const e of visiveis(tocaveis)) {
      e.scrollIntoView({ block: 'center', behavior: 'instant' })
      const r = () => e.getBoundingClientRect()
      const acerta = (dx, dy) => { const { x, y, width, height } = r(); const t = document.elementFromPoint(x + width / 2 + dx, y + height / 2 + dy)?.closest(tocaveis + ', label'); return t === e || t?.contains(e) || t?.control === e }
      // Link no meio de um texto corrido é a exceção da norma: basta caber na linha.
      const folga = getComputedStyle(e).display === 'inline' ? 9 : alvo / 2 - 1
      const falha = () => [[0, 0], [0, -folga], [0, folga], [-folga, 0], [folga, 0]].some(([dx, dy]) => !acerta(dx, dy))
      // Na apresentação, a rolagem move os blocos no quadro seguinte: só vale o que continua ruim com a tela parada.
      if (falha()) { await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))); e.scrollIntoView({ block: 'center', behavior: 'instant' }) }
      if (falha()) problemas.push(`difícil de tocar (${Math.round(r().width)} x ${Math.round(r().height)}): ${nome(e)}`)
    }
  }
  return problemas
}"""

CONTRASTE = """() => {
  const tela = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true })
  const pintar = (cor) => { tela.fillStyle = cor; tela.fillRect(0, 0, 1, 1) }
  const luz = () => [...tela.getImageData(0, 0, 1, 1).data].slice(0, 3)
    .map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0)
  const ruins = []
  for (const e of document.querySelectorAll('body *')) {
    if (!e.checkVisibility({ visibilityProperty: true }) || e.offsetWidth < 2 || e.closest('option, [disabled]')) continue
    if (![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue
    const pais = []
    for (let p = e; p; p = p.parentElement) pais.unshift(getComputedStyle(p))
    // O degradê da barra fica atrás do painel de navegação. Os rótulos usam o fundo do painel.
    if (!e.closest('.barra') && (pais.some((s) => s.backgroundImage !== 'none') || e.closest('header')?.querySelector('img'))) continue // sobre foto: conferido no olho
    pintar('#fff')
    pais.forEach((s) => pintar(s.backgroundColor))
    const fundo = luz()
    const estilo = pais.at(-1)
    pintar(estilo.color)
    const letra = luz()
    const razao = (Math.max(fundo, letra) + 0.05) / (Math.min(fundo, letra) + 0.05)
    const grande = parseFloat(estilo.fontSize) >= (Number(estilo.fontWeight) >= 700 ? 18.66 : 24)
    if (razao < (grande ? 3 : 4.5)) ruins.push(`${razao.toFixed(2)}: ${e.innerText.trim().slice(0, 40)}`)
  }
  return ruins
}"""


def formularios(ids):
    novos = "/perfil /fazendas/nova /talhoes/novo /safras/nova /plantios/novo /diario/novo /lavoura/novo /colheitas/nova /insumos/novo /despesas/nova".split()
    abertos = [f"/{rota}/{ids[tabela]}" for rota, tabela in [
        ("fazendas", "fazendas"), ("safras", "safras"), ("plantios", "plantios"), ("diario", "diario"), ("lavoura", "acompanhamentos"),
        ("colheitas", "colheitas"), ("insumos", "insumos"), ("despesas", "despesas")]]
    return [*novos, *abertos, f"/talhoes/{ids['talhoes']}/editar", f"/talhoes/{ids['talhoes']}"]


def fazenda_de_exemplo(p):
    cadastrar(p)
    return amostra.criar(p)


def percorrer(p, rotas, conferir):
    """Junta os problemas de todas as telas antes de falhar, para ver tudo de uma vez."""
    achados = {}
    for rota in rotas:
        # O WebKit recusa mais de 100 alterações do histórico em 10 segundos na mesma página.
        if p.context.browser.browser_type.name == "webkit":
            p.wait_for_timeout(110)
        ir(p, rota)
        p.locator("h1").first.wait_for()
        if rota == "/relatorios":
            p.get_by_role("button", name="Baixar PDF").wait_for()
        problemas = conferir(rota)
        if problemas:
            achados[rota] = sorted(set(problemas))
    assert not achados, json.dumps(achados, ensure_ascii=False, indent=1)


def percorrer_entrada(p, conferir, preparar="0"):
    """Mede as telas de fora, a do aceite e a de quem precisa entrar de novo."""
    p.goto("/")
    p.evaluate(preparar)
    percorrer(p, PUBLICAS, conferir)
    ir(p, "/")
    pelo_google(p, novo_email())
    ver(p, "Falta só o seu aceite")
    p.evaluate(preparar)
    percorrer(p, ["/painel", "/entrar"], conferir)
    ir(p, "/painel")
    tocar(p, "Sair da conta")
    na_entrada(p)


def TST_E2E_40(p):
    """Toda tela cabe em qualquer largura, com letra legível, campos com nome e botões fáceis de tocar."""
    for largura in (320, 390, 1280):
        p.set_viewport_size(dict(width=largura, height=740))
        percorrer_entrada(p, lambda _: p.evaluate(MEDIR, 44))
    ids = fazenda_de_exemplo(p)
    rotas = PRINCIPAIS + formularios(ids)
    for largura, altura in [(320, 640), (390, 844), (844, 390), (768, 1024), (1024, 768), (1280, 800)]:
        p.set_viewport_size(dict(width=largura, height=altura))
        percorrer(p, rotas, lambda _: p.evaluate(MEDIR, 44 if largura in (320, 390) else 0))


def TST_E2E_41(p):
    """Letra do aparelho no dobro do tamanho: nada sai da tela nem fica cortado."""
    p.set_viewport_size(dict(width=360, height=740))
    dobro = "document.documentElement.style.fontSize = '200%'"
    percorrer_entrada(p, lambda _: p.evaluate(MEDIR, 0), dobro)
    ids = fazenda_de_exemplo(p)
    p.evaluate(dobro)
    percorrer(p, PRINCIPAIS + formularios(ids), lambda _: p.evaluate(MEDIR, 0))
    ir(p, "/diario")
    semana = p.get_by_role("region", name="Semana")
    for largura in (320, 360, 390):
        p.set_viewport_size(dict(width=largura, height=740))
        expect(semana).to_be_in_viewport(ratio=1)
        expect(p.locator('nav a[aria-current="page"]:visible')).to_be_in_viewport(ratio=1)


def TST_E2E_42(p):
    """Nome comprido de fazenda, talhão, cultivar e insumo não estoura as telas."""
    cadastrar(p)
    comprido = "Fazenda Santa Rita do Vale do Rio Verde e das Palmeiras do Cerrado"
    f = gravar(p, "fazendas", nome=comprido, municipio="Vila Bela da Santíssima Trindade", uf="MT", area_total_ha=123456.78)
    t = gravar(p, "talhoes", nome="Talhão do retiro velho perto da represa grande", fazenda_id=f, area_ha=98765.43)
    s = gravar(p, "safras", epoca="verao", ano_agricola="2026/2027", preco_saca_previsto=62.5)
    gravar(p, "plantios", safra_id=s, talhao_id=t, area_plantada_ha=98765.43, data_plantio="2026-10-10", cultivar="AG 8701 PRO4 com tratamento industrial", produtividade_esperada_sc_ha=171.55)
    i = gravar(p, "insumos", nome="Fertilizante formulado 08-28-16 com micronutrientes", categoria="fertilizante", unidade="kg", estoque_inicial=1234567.891)
    gravar(p, "despesas", data="2026-10-01", categoria="terceirizados", descricao="Contratação de colheita com transporte", valor=12345678.9, fazenda_id=f, safra_id=s, insumo_id=None)
    gravar(p, "diario", talhao_id=t, safra_id=s, tipo="adubacao", data="2026-11-01", descricao="Supercalifragilisticexpialidocius" * 2, insumo_id=i, quantidade=1234567.891, unidade="kg")
    p.reload()
    enviado(p)
    p.set_viewport_size(dict(width=320, height=640))
    for letra in ("100%", "200%"):
        p.evaluate("t => { document.documentElement.style.fontSize = t }", letra)
        percorrer(p, [*PRINCIPAIS, "/talhoes/" + t], lambda _: p.evaluate("document.documentElement.scrollWidth > document.documentElement.clientWidth ? ['sobra ' + (document.documentElement.scrollWidth - document.documentElement.clientWidth)] : []"))


def TST_E2E_43(p):
    """Com o teclado aberto, o campo em uso e o botão Salvar continuam à vista."""
    ids = fazenda_de_exemplo(p)
    p.set_viewport_size(dict(width=360, height=400))
    # A última rota é só de consulta.
    percorrer(p, formularios(ids)[:-1], lambda _: p.evaluate("""() => {
      const livre = (e) => { const r = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) }
      const campos = [...document.querySelectorAll('form :is(input:not([type=file]), textarea, select)')].filter((e) => e.offsetWidth > 5)
      const cobertos = campos.filter((e) => { e.focus(); e.scrollIntoView({ block: 'nearest', behavior: 'instant' }); return !livre(e) }).map((e) => 'coberto: ' + e.id)
      return livre(document.querySelector('form button[type=submit]')) ? cobertos : [...cobertos, 'Salvar escondido']
    }"""))


def TST_E2E_44(p):
    """Só com o teclado, no computador: entra, chega ao menu, abre a fazenda, desiste de apagar e volta ao mesmo lugar."""
    fazenda_de_exemplo(p)
    q = aparelho(p, **COMPUTADOR)
    q.goto("/")
    na_entrada(q)

    def ate(seletor):
        for _ in range(60):
            q.keyboard.press("Tab")
            if q.evaluate("s => document.activeElement.matches(s)", seletor):
                return
        raise AssertionError("o Tab não chega em " + seletor)

    ate(".opcoes-entrada button")
    assert q.evaluate("document.activeElement.innerText") == "Continuar com o Google"
    q.keyboard.press("Enter")
    q.get_by_role("heading", name="Google de teste").wait_for()
    ate("[name=email]")
    q.keyboard.press("Control+A")
    q.keyboard.type(p.email)
    q.keyboard.press("Enter")
    enviado(q)
    for altura in (800, 600, 768):
        q.set_viewport_size(dict(width=1280, height=altura))
        expect(q.locator('nav a[href="/envio"]:visible')).to_be_in_viewport(ratio=1)
        expect(q.get_by_role("navigation", name="Menu principal").get_by_role("link", name="Voltar à página inicial")).to_be_in_viewport(ratio=1)
    q.set_viewport_size(COMPUTADOR["viewport"])
    ate('nav a[href="/fazendas"]')
    q.keyboard.press("Enter")
    q.wait_for_url("**/fazendas")
    ate('a[aria-label^="Editar Fazenda"]')
    q.keyboard.press("Enter")
    ate("main button.text-destructive")
    q.keyboard.press("Enter")
    q.get_by_role("alertdialog").wait_for()
    for tecla in ("Tab", "Tab", "Tab", "Shift+Tab"):
        q.keyboard.press(tecla)
        assert q.evaluate("Boolean(document.activeElement.closest('[role=alertdialog]'))"), "o foco saiu da pergunta"
    q.keyboard.press("Escape")
    q.get_by_role("alertdialog").wait_for(state="hidden")
    assert "Apagar fazenda" in q.evaluate("document.activeElement.innerText")


def TST_E2E_45(p):
    """Todo texto passa no contraste mínimo da norma (4,5 ou 3 para letra grande), no celular e no computador, nos dois temas."""
    for escuro in ("false", "true"):
        percorrer_entrada(p, lambda _: p.evaluate(CONTRASTE), f"document.documentElement.classList.toggle('dark', {escuro})")
    ids = fazenda_de_exemplo(p)
    for escuro in (False, True):
        p.evaluate("e => document.documentElement.classList.toggle('dark', e)", escuro)
        for tamanho in (dict(width=390, height=844), COMPUTADOR["viewport"]):
            p.set_viewport_size(tamanho)
            percorrer(p, PRINCIPAIS + formularios(ids), lambda _: p.evaluate(CONTRASTE))
        p.set_viewport_size(dict(width=390, height=844))
        ir(p, "/despesas/nova")
        tocar(p, "Salvar")
        ver(p, "Preencha este campo.")
        assert not p.evaluate(CONTRASTE)


def TST_E2E_54(p):
    """O botão troca entre claro e escuro, e a escolha fica no aparelho, vale nas outras abas e continua depois de sair."""
    escuro = "document.documentElement.classList.contains('dark')"
    fundo = "getComputedStyle(document.body).backgroundColor"
    fazenda_de_exemplo(p)
    ir(p, "/painel")
    claro = p.evaluate(fundo)
    expect(p.locator(".pagina-painel")).to_have_css("background-color", claro)
    assert not p.evaluate(escuro)
    outra = p.context.new_page()
    outra.goto(p.base + "/mais")
    outra.get_by_role("button", name="Escuro", exact=True).wait_for()
    # No celular, a aparência fica em Mais, e o topo sobra para o título.
    assert not p.get_by_role("button", name="Usar modo escuro").is_visible()
    ir(p, "/mais")
    tocar(p, "Escuro")
    for aba in (p, outra):
        expect(aba.get_by_role("button", name="Escuro", exact=True)).to_have_attribute("aria-pressed", "true")
        assert aba.evaluate(escuro)
    p.wait_for_timeout(600)
    assert p.evaluate(fundo) != claro
    p.reload()
    expect(p.get_by_role("button", name="Escuro", exact=True)).to_have_attribute("aria-pressed", "true")
    assert p.evaluate(escuro)
    p.set_viewport_size(COMPUTADOR["viewport"])
    ir(p, "/perfil")
    tocar(p, "Usar modo claro")
    p.get_by_role("button", name="Usar modo escuro").wait_for()
    assert p.evaluate(fundo) == claro and p.evaluate("localStorage.getItem('milhogestor-tema')") == "claro"
    tocar(p, "Usar modo escuro")
    p.get_by_role("button", name="Usar modo claro").wait_for()
    sair(p)
    assert p.evaluate(escuro)
    p.reload()
    na_entrada(p)
    assert p.evaluate(escuro)


def TST_E2E_55(p):
    """No Diário, tocar em um dia da semana mostra só os registros dele, e tocar de novo volta para todos."""
    fazenda_de_exemplo(p)
    ir(p, "/diario")
    semana = p.get_by_role("region", name="Semana")
    registros = p.locator("main li a[href*='/diario/']")
    todos = registros.count()
    hoje = semana.locator("[aria-current=date]")
    expect(hoje).to_have_count(1)
    expect(hoje).to_contain_text("Hoje")
    hoje.click()
    expect(hoje).to_have_attribute("aria-pressed", "true")
    hoje.evaluate("e => Promise.all(e.getAnimations({subtree: true}).map(a => a.finished))")
    assert not p.evaluate(CONTRASTE)
    hoje.click()
    expect(semana.locator("button[aria-pressed]")).to_have_count(7)
    for _ in range(60):
        com_registro = semana.get_by_role("button", name=re.compile(r"\d registros?$"))
        if com_registro.count():
            break
        tocar(p, "Semana anterior")
    dia = com_registro.first
    quantos = int(re.search(r"(\d+) registros?$", dia.get_attribute("aria-label")).group(1))
    expect(dia.locator('[aria-hidden="true"]')).to_have_text(str(quantos))
    dia.click()
    expect(registros).to_have_count(quantos)
    assert quantos < todos
    semana.locator("button[aria-pressed=true]").click()
    expect(registros).to_have_count(todos)
    for _ in range(30):
        tocar(p, "Próxima semana")
    semana.locator("button[aria-pressed]").first.click()
    ver(p, "Nenhum registro em ")
    tocar(p, "Ver todos os dias")
    expect(registros).to_have_count(todos)


def TST_E2E_46(p):
    """Instala no aparelho, abre sem internet e troca de versão sozinho ao abrir ou ao sair, nunca com um formulário aberto."""
    with tempfile.TemporaryDirectory() as pasta:
        copia = Path(pasta) / "app"
        shutil.copytree(DIST, copia)
        with servidor(copia) as endereco:
            q = abrir(p.context.browser, endereco)
            cadastrar(q)
            cdp = q.context.new_cdp_session(q)
            assert not cdp.send("Page.getAppManifest")["errors"]
            assert not [e for e in cdp.send("Page.getInstallabilityErrors")["installabilityErrors"] if e["errorId"] != "in-incognito"]
            for icone in q.evaluate("""async () => Promise.all((await (await fetch('/manifest.webmanifest')).json()).icons.map(async (i) => {
              const imagem = new Image(); imagem.src = i.src; await imagem.decode(); return [i.sizes, `${imagem.naturalWidth}x${imagem.naturalHeight}`] }))"""):
                assert icone[0] == icone[1], icone
            q.wait_for_function("() => Boolean(navigator.serviceWorker.controller)")
            q.context.set_offline(True)
            q.reload()
            ver(q, "Comece por aqui")
            q.context.set_offline(False)

            pagina, trabalhador = copia / "index.html", copia / "sw.js"
            html, sw = pagina.read_text(encoding="utf8"), trabalhador.read_text(encoding="utf8")
            def publicar(versao):
                pagina.write_text(html.replace("<html ", f'<html data-versao="{versao}" '), encoding="utf8")
                trabalhador.write_text(sw.replace("milhogestor-", f"milhogestor-v{versao}-"), encoding="utf8")

            def mostrar(visivel):
                q.evaluate("""v => {
                  Object.defineProperty(document, 'visibilityState', { value: v, configurable: true })
                  document.dispatchEvent(new Event('visibilitychange'))
                }""", "visible" if visivel else "hidden")

            # Quem abre o app recebe a versão nova sem tocar em nada.
            publicar("1")
            q.reload()
            q.locator('html[data-versao="1"]').wait_for()
            ver(q, "Comece por aqui")

            # Com um formulário aberto, nem sair do app troca a versão. Ao fechar o formulário e sair, troca.
            ir(q, "/fazendas/nova")
            campo(q, "nome").fill("Digitando")
            q.evaluate("performance.now = () => 60_000")
            publicar("2")
            q.evaluate("async () => { await (await navigator.serviceWorker.ready).update() }")
            q.wait_for_function("async () => Boolean((await navigator.serviceWorker.ready).waiting)")
            mostrar(False)
            mostrar(True)
            q.wait_for_timeout(500)
            assert q.locator("html").get_attribute("data-versao") == "1"
            expect(campo(q, "nome")).to_have_value("Digitando")
            ir(q, "/painel")
            q.wait_for_timeout(500)
            assert q.locator("html").get_attribute("data-versao") == "1"
            mostrar(False)
            q.locator('html[data-versao="2"]').wait_for()
            ver(q, "Comece por aqui")

            # Outra aba pode receber a atualização. Quem está digitando só recarrega ao sair do formulário.
            ir(q, "/fazendas/nova")
            campo(q, "nome").fill("Digitando na primeira aba")
            publicar("3")
            outra = q.context.new_page()
            outra.on("pageerror", lambda e: q.falhas.append(str(e)))
            outra.goto("/painel")
            outra.locator('html[data-versao="3"]').wait_for()
            ver(outra, "Comece por aqui")
            expect(q.locator("html")).to_have_attribute("data-versao", "2")
            expect(campo(q, "nome")).to_have_value("Digitando na primeira aba")
            q.context.set_offline(True)
            campo(q, "nome").fill("Ainda posso editar")
            expect(campo(q, "nome")).to_have_value("Ainda posso editar")
            ir(q, "/painel")
            q.locator('html[data-versao="3"]').wait_for()
            ver(q, "Comece por aqui")
            ir(q, "/relatorios")
            expect(q.get_by_role("heading", name="Relatórios", exact=True).first).to_be_visible()
            assert not q.falhas, q.falhas


def TST_E2E_47(p):
    """Quem pede menos movimento no aparelho não vê nada deslizar nem crescer."""
    fazenda_de_exemplo(p)
    p.emulate_media(reduced_motion="reduce")
    p.evaluate("""() => {
      window.movimentos = []
      const posicao = (e) => { const s = getComputedStyle(e); return [s.transform, s.translate, s.scale, s.rotate].join() }
      for (const evento of ['animationstart', 'transitionrun'])
        document.addEventListener(evento, (e) => {
          for (const a of e.target.getAnimations()) {
            const { delay, duration } = a.effect.getComputedTiming()
            if (duration <= 1) continue
            const agora = a.currentTime
            const posicoes = [0, 0.5, 0.99].map((parte) => { a.currentTime = delay + duration * parte; return posicao(e.target) })
            a.currentTime = agora
            if (new Set(posicoes).size > 1) movimentos.push(e.target.getAttribute('data-slot') || String(e.target.className) || e.target.tagName)
          }
        }, true)
    }""")
    for rota in PRINCIPAIS:
        ir(p, rota)
        p.wait_for_timeout(120)
    ir(p, "/insumos")
    ir(p, "/insumos/novo")
    salvar(p, nome="Calcário", categoria="outro", unidade="t", estoque_inicial=1)
    p.get_by_text("Calcário", exact=True).first.click()
    p.get_by_role("button", name=re.compile("^Apagar ")).click()
    expect(p.get_by_role("alertdialog")).to_be_visible()
    p.wait_for_timeout(300)
    assert not p.evaluate("[...new Set(movimentos)]"), p.evaluate("[...new Set(movimentos)]")


def TST_E2E_48(p):
    """Aumentar a letra ou girar o tablet redistribui as colunas sem empilhar letras e valores."""
    ids = fazenda_de_exemplo(p)
    for largura, zoom in [(640, 200), (768, 200), (1024, 200), (1280, 150), (1280, 200), (1366, 200), (1280, 100), (320, 100)]:
        p.set_viewport_size(dict(width=largura, height=900))
        p.evaluate("z => document.documentElement.style.fontSize = z + '%'", zoom)
        if zoom > 100:  # em 100%, TST-E2E-40 já mede as mesmas telas nessas larguras
            percorrer(p, PRINCIPAIS + formularios(ids), lambda _: p.evaluate(MEDIR, 0))
        expect(p.locator(".menu-lateral")).to_be_visible(visible=largura >= 1024 * zoom / 100)


if __name__ == "__main__":
    executar(globals())

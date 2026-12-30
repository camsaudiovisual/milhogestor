"""Regressões da auditoria de 29/12. Use o build de teste com VITE_LOGIN_EMAIL=sim.
MG_EVIDENCIAS opcional guarda as telas em uma pasta existente. Somente a nuvem local recebe dados.
"""
from datetime import date, timedelta
import os
from pathlib import Path

from pypdf import PdfReader
from base import (COMPUTADOR, aceitar, cadastrar, campo, enviado, executar, expect,
                  gravar, ir, linhas, novo_email, pelo_google, preencher, salvar,
                  sessao, tocar, ver)


def foto(p, nome):
    pasta = os.environ.get("MG_EVIDENCIAS")
    if pasta:
        p.screenshot(path=Path(pasta) / (nome + ".png"), animations="disabled")


def sem_estouro(p):
    assert p.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth"), (
        p.url, p.evaluate("""[innerWidth,document.documentElement.scrollWidth,[...document.querySelectorAll('body *')]
        .filter(e=>e.getBoundingClientRect().right>innerWidth+1&&e.clientWidth)
        .slice(0,10).map(e=>[e.localName,e.className.toString().slice(0,50),e.getBoundingClientRect().right])]"""))


def lavoura(p):
    cadastrar(p)
    f = gravar(p, "fazendas", nome="Boa Lua", municipio="Vale", uf="CE", area_total_ha=20)
    t = gravar(p, "talhoes", nome="Sul", fazenda_id=f, area_ha=20)
    s = gravar(p, "safras", epoca="verao", ano_agricola="2026/2027", preco_saca_previsto=60)
    gravar(p, "plantios", safra_id=s, talhao_id=t, data_plantio="2026-10-10", cultivar="Amarelo",
           area_plantada_ha=20, produtividade_esperada_sc_ha=100)
    gravar(p, "despesas", fazenda_id=f, safra_id=s, categoria="fretes", descricao="Frete", valor=1000, data="2026-10-11")
    p.reload()
    enviado(p)
    return f, t, s


def TST_E2E_137(p):
    """01 e 06. Foco, reformatação, validação e gravação de uma decisão manual de colheita."""
    p.set_viewport_size(COMPUTADOR["viewport"])
    lavoura(p)
    ir(p, "/colheitas/nova")
    area, final = campo(p, "area_colhida_ha"), p.get_by_role("checkbox", name="Terminei a colheita deste talhão")
    expect(area).to_have_value("20")
    expect(final).to_be_checked()
    final.click()
    area.focus()
    area.blur()
    expect(final).not_to_be_checked()
    area.fill("20,00")
    area.blur()
    expect(area).to_have_value("20")
    expect(final).not_to_be_checked()
    foto(p, "01-colheita")
    preencher(p, area_colhida_ha=25, quantidade=200)
    tocar(p, "Salvar")
    erro = p.locator("#campo-area_colhida_ha-erro")
    expect(erro).to_contain_text("Falta colher 20 ha")
    area.focus()
    area.blur()
    expect(erro).to_be_visible()
    foto(p, "06-area")
    area.fill("19")
    expect(erro).to_have_count(0)
    expect(final).not_to_be_checked()
    area.fill("20")
    expect(final).to_be_checked()
    final.click()
    salvar(p)
    enviado(p)
    assert linhas(p, "colheitas")[0]["encerrada"] is False


def TST_E2E_138(p):
    """02. A entrega não pode contar receita antes de uma confirmação explícita. Contrato permanece livre."""
    f, t, s = lavoura(p)
    ir(p, "/vendas/nova")
    preencher(p, sacas=5000, preco_saca=60)
    tocar(p, "Salvar")
    alerta = p.get_by_role("alertdialog", name="Entrega acima do estoque disponível")
    expect(alerta).to_contain_text("5.000 sc")
    expect(alerta).to_contain_text("0 sc livres")
    assert not linhas(p, "vendas")
    foto(p, "02-entrega")
    alerta.get_by_role("button", name="Cancelar").click()
    expect(alerta).not_to_be_visible()
    expect(campo(p, "sacas")).to_have_value("5.000")
    assert not linhas(p, "vendas")
    salvar(p, situacao="Contrato, entrego depois")
    enviado(p)
    venda, = linhas(p, "vendas")
    assert venda["situacao"] == "contrato"
    rota = "/vendas/" + venda["id"]
    ir(p, rota)
    preencher(p, situacao="Já entreguei")
    tocar(p, "Salvar")
    expect(alerta).to_be_visible()
    assert linhas(p, "vendas")[0]["situacao"] == "contrato"
    tocar(p, "Confirmar entrega")
    p.wait_for_url("**/painel")
    enviado(p)
    assert linhas(p, "vendas")[0]["situacao"] == "entregue"
    ver(p, "passam da produção estimada em 3.000 sc")
    ver(p, "Empata com 0,8 sc/ha")
    if os.environ.get("MG_EVIDENCIAS"):
        aviso = p.get_by_text("Venda salva", exact=True).first
        if aviso.is_visible():
            tocar(p, "Fechar aviso")
            expect(aviso).to_be_hidden()
    foto(p, "02-excedente")
    ir(p, rota)
    salvar(p, comprador="Comprador A")
    enviado(p)
    assert linhas(p, "vendas")[0]["comprador"] == "Comprador A"
    ir(p, rota)
    preencher(p, sacas=5100)
    tocar(p, "Salvar")
    expect(alerta).to_be_visible()
    p.keyboard.press("Escape")
    expect(alerta).not_to_be_visible()
    assert linhas(p, "vendas")[0]["sacas"] == 5000
    gravar(p, "colheitas", talhao_id=t, safra_id=s, quantidade_kg=306000, area_colhida_ha=20,
           data="2026-12-20", peso_saca_kg=60, encerrada=True)
    p.reload()
    enviado(p)
    salvar(p, sacas=5100)
    enviado(p)
    assert linhas(p, "vendas")[0]["sacas"] == 5100


def TST_E2E_139(p):
    """04, 05 e 14. Dependências entre campos e atalhos de gestão no registro."""
    p.set_viewport_size({"width": 360, "height": 740})
    lavoura(p)
    ir(p, "/diario/novo?tipo=tratos")
    preencher(p, data=(date.today()+timedelta(days=7)).isoformat())
    tocar(p, "Salvar")
    erro = p.locator("#campo-data-erro")
    expect(erro).to_contain_text("Ainda vou fazer")
    preencher(p, situacao="Ainda vou fazer")
    expect(erro).to_have_count(0)
    foto(p, "04-diario")
    preencher(p, situacao="Já foi feita")
    expect(erro).to_be_visible()
    preencher(p, situacao="Ainda vou fazer")
    salvar(p)
    enviado(p)
    ir(p, "/despesas/nova")
    tocar(p, "Salvar")
    erro = p.locator("#campo-descricao-erro")
    expect(erro).to_be_visible()
    preencher(p, categoria="combustiveis")
    expect(campo(p, "descricao")).to_have_value("Combustíveis")
    expect(erro).to_have_count(0)
    expect(p.locator("#campo-valor-erro")).to_be_visible()
    foto(p, "05-despesa")
    for termo, nome, rota in [("vendas", "Nova venda", "/vendas/nova"), ("insumo", "Novo insumo", "/insumos/novo")]:
        ir(p, "/registrar")
        p.get_by_label("Buscar atividade").fill(termo)
        link = p.get_by_role("link", name=nome, exact=True)
        expect(link).to_be_visible()
        sem_estouro(p)
        foto(p, "14-" + termo)
        link.click()
        p.wait_for_url("**" + rota)
        expect(p.get_by_role("heading", name=nome)).to_be_visible()


    ir(p, "/registrar")
    busca = p.get_by_role("textbox", name="Buscar atividade")
    busca.fill("inexistente")
    ver(p, "Nenhuma atividade encontrada")
    tocar(p, "Limpar busca")
    expect(busca).to_be_focused()
    busca.fill("ADUBACAO")
    expect(p.locator(".conteudo a")).to_have_count(1)
    p.get_by_role("link", name="Adubação").click()
    expect(campo(p, "tipo")).to_have_value("adubacao")


def TST_E2E_140(p):
    """03 e 19. Painel protegido, sessão ativa e demonstração em documento independente."""
    for rota in ("/vendas", "/fazendas", "/painel"):
        p.goto(rota)
        ver(p, "Entre para abrir seu painel")
        expect(p.locator("#titulo-site")).to_have_count(0)
    foto(p, "19-painel")
    expect(p.get_by_role("button", name="Continuar com o Google")).to_be_visible()
    p.get_by_role("link", name="Entrar com e-mail").click()
    expect(p.locator("#email")).to_be_visible()
    tocar(p, "Voltar ao início")
    p.set_viewport_size(COMPUTADOR["viewport"])
    pelo_google(p, novo_email())
    aceitar(p)
    p.wait_for_url("**/painel")
    id_conta = sessao(p)["user"]["id"]
    p.get_by_role("link", name="Voltar à página inicial").first.click()
    p.wait_for_url(p.base + "/")
    expect(p.locator("#titulo-site")).to_be_visible()
    expect(p.get_by_role("button", name="Criar conta")).to_have_count(0)
    p.evaluate("() => Promise.all([...document.images].filter(i => i.loading !== 'lazy').map(i => i.decode()))")
    foto(p, "03-sessao")
    for largura in (320, 390, 1280):
        p.set_viewport_size({"width": largura, "height": 800})
        foto(p, f"03-retorno-{largura}")
        sem_estouro(p)
    tocar(p, "Explorar fazenda de exemplo")
    ver(p, "Fazenda Santa Rita")
    assert sessao(p)["user"]["id"] == id_conta
    p.get_by_role("link", name="Voltar à página inicial").click()
    p.locator("nav").get_by_role("link", name="Voltar ao painel").click()
    p.wait_for_url("**/painel")
    ver(p, "Cadastre a fazenda")
    assert "Santa Rita" not in p.locator("body").inner_text()
    assert sessao(p)["user"]["id"] == id_conta


def TST_E2E_141(p):
    """07, 08 e 17. O rascunho é explícito, limitado nesta aba e usado só no primeiro cadastro."""
    p.goto("/#simulador")
    gastos = p.get_by_label("Gastos (R$)")
    sacas = p.get_by_label("Sacas previstas")
    preco = p.get_by_label("Preço da saca (R$)")
    saida = p.get_by_label("Simulação do custo por saca")
    botao = p.get_by_role("button", name="Começar com essa safra")
    gastos.fill("-5")
    expect(botao).to_be_disabled()
    expect(gastos).to_have_attribute("aria-invalid", "true")
    foto(p, "08-negativo")
    gastos.fill("1000")
    sacas.fill("9" * 24)
    expect(botao).to_be_disabled()
    expect(saida).to_contain_text("99.999.999")
    sem_estouro(p)
    sacas.fill("1000000")
    expect(saida).to_contain_text("Menos de R$ 0,01")
    foto(p, "17-centavo")
    sacas.fill("100")
    for valor in ("0", "-50", "100001", "20,123", "R$"):
        preco.fill(valor)
        expect(botao).to_be_disabled()
    preco.fill("20")
    expect(saida).to_contain_text("Lucro de R$ 1.000,00")
    botao.click()
    p.wait_for_url("**/criar-conta")
    ver(p, "Simulação guardada")
    assert "1000" not in p.url
    tocar(p, "Voltar ao início")
    expect(gastos).to_have_value("1000")
    expect(sacas).to_have_value("100")
    expect(preco).to_have_value("20")
    p.locator("#simulador").scroll_into_view_if_needed()
    foto(p, "07-simulacao")
    pelo_google(p, novo_email())
    aceitar(p)
    # Em uma conta nova, os botões de ação não devem herdar a cor dos links de texto.
    for tema in ("claro", "escuro", "sol"):
        p.evaluate("""tema => {
          document.documentElement.classList.toggle('dark', tema === 'escuro')
          document.documentElement.classList.toggle('sol', tema === 'sol')
        }""", tema)
        for nome in ("Usar simulação", "Cadastre a fazenda"):
            botao_acao = p.get_by_role("link", name=nome, exact=True)
            expect(botao_acao).to_be_visible()
            cor = "rgb(7, 37, 15)" if tema == "escuro" else "rgb(255, 255, 255)"
            expect(botao_acao).to_have_css("color", cor)
            expect(botao_acao).not_to_have_css("background-color", cor)
    p.evaluate("document.documentElement.classList.remove('sol')")
    p.get_by_role("link", name="Usar simulação").click()
    expect(campo(p, "gastos")).to_have_value("1000")
    expect(campo(p, "preco")).to_have_value("20")
    ver(p, "100 sacas")
    assert not linhas(p, "despesas")
    salvar(p, nome="Fazenda teste", municipio="Caucaia", uf="CE", area_0=20)
    enviado(p)
    assert linhas(p, "despesas")[0]["valor"] == 1000
    assert linhas(p, "safras")[0]["preco_saca_previsto"] == 20
    assert not p.evaluate("sessionStorage.getItem('milhogestor-simulacao')")


def TST_E2E_142(p):
    """11 a 13, 15, 16 e 20. Instruções, acesso ao Android, alertas, novidades e saída da demonstração."""
    p.goto("/privacidade")
    ver(p, "No site, a fazenda de exemplo usa dados fictícios e permite apenas consulta.")
    ver(p, "poderá usar a simulação nesta aba por até 30 minutos")
    expect(p.get_by_text("o perfil Meus registros")).to_have_count(0)
    p.goto("/#acesso")
    botao = p.get_by_role("button", name="Android em testes")
    expect(botao).to_be_visible()
    foto(p, "16-android")
    avisos = []
    p.once("dialog", lambda d: (avisos.append(d.message), d.accept()))
    botao.click()
    assert len(avisos) == 1 and "confirmação da compra" in avisos[0]
    expect(p.locator('a[href*=".apk"],a[href*="/releases"],a[href*="/android/download"]')).to_have_count(0)
    for titulo, trecho in [("Posso testar", "Voltar à página inicial"), ("Onde ficam", "No app Android")]:
        bloco = p.locator("details").filter(has_text=titulo)
        bloco.locator("summary").click()
        expect(bloco.locator("p")).to_contain_text(trecho)
    p.locator("#duvidas details").first.evaluate("e => scrollBy({top: e.getBoundingClientRect().top - 88, behavior: 'instant'})")
    foto(p, "11-12-duvidas")
    tocar(p, "Explorar fazenda de exemplo")
    p.wait_for_url("**/painel?demo=1")
    p.reload()
    ver(p, "Fazenda Santa Rita")
    voltar = p.get_by_role("link", name="Voltar à página inicial")
    for largura in (320, 390, 1280):
        p.set_viewport_size({"width": largura, "height": 800})
        expect(voltar).to_have_count(1)
        sem_estouro(p)
    foto(p, "20-voltar")
    alertas = p.locator(".avisos-painel")
    expect(alertas.locator("a")).not_to_have_count(0)
    assert alertas.locator("li").count() == alertas.locator("a").count()
    foto(p, "13-alertas")
    alertas.locator("a").first.click()
    p.wait_for_url("**/diario?demo=1")
    expect(p.get_by_role("link", name="Nova atividade")).to_have_count(0)
    p.set_viewport_size({"width": 390, "height": 844})
    p.get_by_role("link", name="Mais", exact=True).click()
    expect(voltar).to_have_count(1)
    p.get_by_role("link", name="ver novidades").click()
    ver(p, "Novidades")
    assert p.url.endswith("/novidades?demo=1")
    foto(p, "15-novidades")
    voltar.click()
    p.wait_for_url(p.base + "/")
    expect(p.locator("#titulo-site")).to_be_visible()


def TST_E2E_143(p):
    """09, 10 e 18. Escopo visível antes do CSV, datas em português e aviso impresso no PDF inteiro."""
    p.set_viewport_size({"width": 320, "height": 640})
    p.goto("/financeiro?demo=1")
    baixar = p.get_by_role("button", name="Baixar planilha de despesas de todas as safras")
    expect(baixar).to_contain_text("todas as safras")
    baixar.scroll_into_view_if_needed()
    sem_estouro(p)
    foto(p, "09-planilha")
    with p.expect_download() as d:
        baixar.click()
    assert "exemplo" in d.value.suggested_filename
    csv = Path(d.value.path()).read_text(encoding="utf-8-sig")
    assert "Safrinha" in csv and "Verão" in csv
    p.goto("/relatorios?demo=1")
    ini, fim = p.get_by_label("Data inicial"), p.get_by_label("Data final")
    ini.fill("2026-12-10")
    fim.fill("2026-12-02")
    pdf = p.get_by_role("button", name="Baixar PDF")
    expect(pdf).to_be_disabled()
    ini.fill("2026-12-01")
    ver(p, "De 1 de dezembro de 2026 até 2 de dezembro de 2026")
    pdf.scroll_into_view_if_needed()
    sem_estouro(p)
    foto(p, "18-datas")
    fim.fill("")
    ver(p, "A partir de 1 de dezembro de 2026")
    ini.fill("")
    ver(p, "Todo o período")
    with p.expect_download() as d:
        pdf.click()
    assert "Exemplo - Dados fictícios" in d.value.suggested_filename
    arquivo = Path(d.value.path())
    paginas = PdfReader(arquivo).pages
    assert paginas and all("Exemplo • Dados fictícios" in pagina.extract_text() for pagina in paginas)
    if os.environ.get("MG_EVIDENCIAS"):
        Path(os.environ["MG_EVIDENCIAS"], "10-relatorio.pdf").write_bytes(arquivo.read_bytes())


if __name__ == "__main__":
    executar(globals())

"""Os dez cadastros: campos obrigatórios, números brasileiros, regras entre campos, textos difíceis, rascunho e volume."""
import http.client
import json
import re
import time
from datetime import date, timedelta
from urllib.parse import urlparse

from base import (CEPEA, CONAB, cadastrar, campo, enviado, executar, expect, fazenda_pronta, gravar, ir, linhas, preencher, recusado, salvar,
                  sessao, tocar, ver)

# tabela, endereço, primeiro campo com erro se tudo for apagado, valores, campo corrigido depois, valor novo
CADASTROS = [
    ("fazendas", "/fazendas/nova", "nome", dict(nome="Sol", municipio="Lua", uf="CE", area_total_ha="10"), "nome", "Luar"),
    ("talhoes", "/talhoes/novo", "nome", dict(nome="Sul", area_ha="8", tipo_solo="argiloso", historico="Soja"), "nome", "Norte"),
    ("safras", "/safras/nova", None, dict(epoca="verao", ano_agricola="2025/2026", preco_saca_previsto="50"), "preco_saca_previsto", "70"),
    ("plantios", "/plantios/novo", "area_plantada_ha",
     dict(area_plantada_ha="6", data_plantio="2025-10-10", cultivar="P3707", sementes_por_ha="65.000", espacamento_cm="50", populacao_ha="60.000",
          adubacao="NPK 08-28-16", fertilizante_kg_ha="350", previsao_colheita="2026-02-20"), "cultivar", "AG 8701"),
    ("diario", "/diario/novo", "tipo", dict(tipo="tratos", data="2025-11-01", descricao="Trato", quantidade="2,5", unidade="horas"), "descricao", "Capina"),
    ("insumos", "/insumos/novo", "nome", dict(nome="Ureia", categoria="fertilizante", unidade="kg", estoque_inicial="5", preco_compra="2,90", fornecedor="Agro"), "nome", "Ureia B"),
    ("despesas", "/despesas/nova", "categoria", dict(categoria="fretes", data="2025-12-01", descricao="Frete", valor="1.250,50"), "descricao", "Frete B"),
    ("acompanhamentos", "/lavoura/novo", "data", dict(data="2025-10-20", ocorrencia="praga", observacoes="Lagarta"), "observacoes", "Lagarta controlada"),
    ("colheitas", "/colheitas/nova", "data", dict(data="2026-02-21", area_colhida_ha="4", quantidade="500", peso_saca_kg="60", preco_saca="62"), "quantidade", "480"),
    ("perfis", "/perfil", "nome", dict(nome="Ana", telefone="64 99999-0000", peso_saca_kg="55"), "nome", "Bia"),
]


def endereco(tabela, linha):
    if tabela == "perfis":
        return "/perfil"
    return {"acompanhamentos": "/lavoura"}.get(tabela, "/" + tabela) + f"/{linha['id']}" + ("/editar" if tabela == "talhoes" else "")


def TST_E2E_30(p):
    """Cada cadastro exige o obrigatório, abre de novo igual ao que foi digitado, corrige e apaga."""
    cadastrar(p)
    apagar = []
    for tabela, rota, primeiro, valores, corrigido, novo in CADASTROS:
        ir(p, "/painel")
        ir(p, rota)
        if primeiro:
            for obrigatorio in p.locator("form input[aria-required=true]").all():
                obrigatorio.fill("")
            assert re.match("Preencha este campo|Escolha uma opção", recusado(p, primeiro)), tabela
        salvar(p, **valores)
        enviado(p)
        assert not p.falhas, (tabela, p.falhas)
        linha = linhas(p, tabela)[0]
        aberto = endereco(tabela, linha)
        ir(p, "/painel")
        ir(p, aberto)
        for nome, valor in valores.items():
            assert campo(p, nome).input_value() == valor, (tabela, nome, campo(p, nome).input_value())
        salvar(p, **{corrigido: novo})
        enviado(p)
        depois = linhas(p, tabela)[0]
        esperado = {"quantidade": ("quantidade_kg", 480 * 60)}.get(corrigido, (corrigido, novo))
        assert str(depois[esperado[0]]) == str(esperado[1]), (tabela, depois)
        assert {k: v for k, v in depois.items() if k not in (esperado[0], "atualizado_em")} == {k: v for k, v in linha.items() if k not in (esperado[0], "atualizado_em")}
        if tabela != "perfis":
            apagar.append((tabela, aberto))
    ir(p, "/safras/nova")
    assert "já está cadastrada" in recusado(p, "epoca", epoca="verao", ano_agricola="2025/2026")
    for tabela, aberto in reversed(apagar):
        ir(p, "/painel")
        ir(p, aberto)
        p.get_by_role("button", name=re.compile("^Apagar ")).click()
        tocar(p, "Apagar")
        # Uma confirmação da exclusão anterior pode ainda estar na tela.
        # Este registro só terminou de ser apagado quando o próprio formulário fechou.
        p.wait_for_url("**/fazendas" if tabela == "talhoes" else p.base + "/painel")
        expect(p.get_by_role("alertdialog")).to_have_count(0)
        ver(p, "Registro apagado")
        enviado(p)
        assert not linhas(p, tabela), tabela


def TST_E2E_31(p):
    """Números como o produtor escreve: 1.500 é mil e quinhentos, 1,5 é um e meio. O que não dá para entender é recusado."""
    cadastrar(p)
    ir(p, "/insumos")
    aceitos = [("1.500", 1500, "1.500"), ("1500", 1500, "1.500"), ("1,5", 1.5, "1,5"), ("1.5", 1.5, "1,5"), ("1.234,56", 1234.56, "1.234,56"), ("0,001", 0.001, "0,001"), ("0", 0, "0")]
    for escrito, valor, mostrado in aceitos:
        ir(p, "/insumos/novo")
        salvar(p, nome="Item " + escrito, categoria="outro", unidade="kg", estoque_inicial=escrito)
        enviado(p)
        item = next(i for i in linhas(p, "insumos") if i["nome"] == "Item " + escrito)
        assert item["estoque_inicial"] == valor, (escrito, item)
        ver(p, mostrado + " kg")
        ir(p, "/insumos/" + item["id"])
        assert campo(p, "estoque_inicial").input_value() == mostrado
        p.go_back()
    ir(p, "/insumos/novo")
    preencher(p, nome="Ruim", categoria="outro", unidade="kg")
    for escrito, erro in [("-5", "negativo"), ("1,2,3", "Digite só o número"), ("abc", "Digite só o número"), ("999999999999", "O máximo é"), ("0,0001", "3 casas")]:
        assert erro in recusado(p, "estoque_inicial", estoque_inicial=escrito), escrito
    ir(p, "/fazendas/nova")
    assert "2 casas" in recusado(p, "area_total_ha", nome="Grão", municipio="Sol", uf="CE", area_total_ha="0,001")
    assert len(linhas(p, "insumos")) == len(aceitos) and not linhas(p, "fazendas")


def TST_E2E_32(p):
    """Regras entre campos: áreas que não cabem e datas fora de ordem são explicadas no campo certo."""
    f, t, s = fazenda_pronta(p)
    ir(p, "/fazendas/" + f)
    assert "já somam 8 ha" in recusado(p, "area_total_ha", area_total_ha="7")
    ir(p, "/talhoes/novo")
    assert "Restam 2 ha" in recusado(p, "area_ha", nome="Norte", area_ha="3")
    ir(p, "/plantios")
    ir(p, "/plantios/novo")
    assert "Restam 8 ha" in recusado(p, "area_plantada_ha", cultivar="Sol", area_plantada_ha="9", data_plantio="2024-02-29")
    preencher(p, area_plantada_ha="6")
    assert "mais plantas do que sementes" in recusado(p, "populacao_ha", sementes_por_ha="60000", populacao_ha="65000")
    preencher(p, populacao_ha="55000")
    assert "depois do plantio" in recusado(p, "previsao_colheita", previsao_colheita="2024-02-29")
    salvar(p, previsao_colheita="2024-07-10")
    enviado(p)
    plantio = linhas(p, "plantios")[0]
    assert plantio["data_plantio"] == "2024-02-29"

    ir(p, "/colheitas")
    ir(p, "/colheitas/nova")
    assert "Falta colher 6 ha" in recusado(p, "area_colhida_ha", area_colhida_ha="7", quantidade="10", data="2024-07-10")
    preencher(p, area_colhida_ha="2")
    assert "depois do plantio, feito em 29/02/2024" in recusado(p, "data", data="2024-02-28")
    assert "ainda não chegou" in recusado(p, "data", data="2090-01-01")
    salvar(p, data="2024-07-10")
    ir(p, "/plantios/" + plantio["id"])
    assert "Já foram colhidos 2 ha" in recusado(p, "area_plantada_ha", area_plantada_ha="1")
    preencher(p, area_plantada_ha="6")
    assert "Já existe colheita em 10/07/2024" in recusado(p, "data_plantio", data_plantio="2024-07-11", previsao_colheita="2024-12-01")

    ir(p, "/lavoura/novo?plantio=" + plantio["id"])
    assert "depois do plantio" in recusado(p, "data", data="2024-02-01")
    ir(p, "/diario/novo?tipo=tratos&talhao=" + t)
    assert "Ainda vou fazer" in recusado(p, "data", data="2090-01-01")
    salvar(p, situacao="Ainda vou fazer")
    enviado(p)
    assert len(linhas(p, "colheitas")) == 1 and linhas(p, "diario")[0]["situacao"] == "planejada"


def TST_E2E_33(p):
    """Texto no limite do tamanho, com emoji, aspas e código: nada quebra a tela nem é executado."""
    fazenda_pronta(p)
    inicio = """🌽 Áçúcar ' " <img src=x onerror="window.executou=1">"""
    comprido = lambda n: inicio + "A" * (n - len(inicio.encode("utf-16-le")) // 2)
    for tabela, lista, rota, nome, extra in [
        ("diario", "/diario", "/diario/novo", "descricao", dict(tipo="tratos")),
        ("despesas", "/financeiro", "/despesas/nova", "descricao", dict(categoria="fretes", valor="10")),
        ("talhoes", "/fazendas", "/talhoes/novo", "nome", dict(area_ha="1")),
    ]:
        ir(p, lista)
        ir(p, rota)
        salvar(p, **extra, **{nome: comprido(200)}, observacoes=comprido(4000))
        enviado(p)
        linha = next(x for x in linhas(p, tabela) if x[nome] == comprido(200))
        assert linha["observacoes"] == comprido(4000)
        p.get_by_text(inicio[:9]).first.wait_for()
        assert p.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth && !window.executou"), tabela
        ir(p, endereco(tabela, linha))
        assert campo(p, nome).input_value() == comprido(200) and campo(p, "observacoes").input_value() == comprido(4000)


def TST_E2E_34(p):
    """Sair no meio guarda o rascunho; tocar duas vezes em Salvar grava uma vez; aviso de outra tela não cobre o botão."""
    _, t, _ = fazenda_pronta(p)
    ir(p, "/diario")
    ir(p, "/diario/novo")
    valores = dict(tipo="tratos", descricao="Capina manual", observacoes="Amanhã")
    preencher(p, **valores)
    p.reload()
    ver(p, "Recuperamos o que você tinha começado")
    for nome, valor in valores.items():
        assert campo(p, nome).input_value() == valor
    botao = p.get_by_role("button", name="Salvar", exact=True)
    botao.scroll_into_view_if_needed()
    onde = botao.bounding_box()
    for _ in range(2):
        p.touchscreen.tap(onde["x"] + onde["width"] / 2, onde["y"] + onde["height"] / 2)
    ver(p, "Registro no diário salvo")
    enviado(p)
    assert len(linhas(p, "diario")) == 1
    ir(p, f"/diario/novo?tipo=chuva&talhao={t}")
    preencher(p, quantidade=8)
    botao.click(timeout=1500)
    p.wait_for_function("() => !location.pathname.endsWith('/novo')")
    ir(p, "/diario/novo")
    assert not campo(p, "descricao").input_value() and not p.get_by_text("Recuperamos").count()


def TST_E2E_35(p):
    """Apagar o que outros registros usam: o app diz o que depende e não apaga. O registro solto apaga."""
    f, t, s = fazenda_pronta(p, plantio=True)
    i = gravar(p, "insumos", nome="Ureia", categoria="fertilizante", unidade="kg", estoque_inicial=10)
    d = gravar(p, "diario", talhao_id=t, safra_id=s, tipo="adubacao", data="2025-11-02", descricao="Cobertura", insumo_id=i, quantidade=1, unidade="kg")
    p.reload()
    enviado(p)
    for rota, nome in [(f"/fazendas/{f}", "fazenda"), (f"/talhoes/{t}/editar", "talhão"), (f"/safras/{s}", "safra"), (f"/insumos/{i}", "insumo")]:
        ir(p, rota)
        tocar(p, "Apagar " + nome)
        aviso = p.get_by_role("alertdialog")
        expect(aviso).to_contain_text("Ainda não dá para apagar")
        expect(aviso.get_by_role("button", name="Apagar", exact=True)).to_have_count(0)
        tocar(p, "Entendi")
        aviso.wait_for(state="hidden")
    ir(p, "/diario")
    ir(p, "/diario/" + d)
    tocar(p, "Apagar registro no diário")
    tocar(p, "Apagar")
    p.wait_for_url("**/diario")
    enviado(p)
    assert not linhas(p, "diario") and all(linhas(p, x) for x in ("fazendas", "talhoes", "safras", "insumos"))


def TST_E2E_36(p):
    """Conta de anos de uso: 3.000 registros e 1.500 despesas continuam rápidos de abrir, filtrar e salvar."""
    f, t, s = fazenda_pronta(p)
    acesso = {"Authorization": "Bearer " + sessao(p)["access_token"], "Content-Type": "application/json"}
    conexao = http.client.HTTPConnection(urlparse(p.base).netloc, timeout=10)
    for tabela, total in [("diario", 3000), ("despesas", 1500)]:
        for i in range(total):
            linha = dict(safra_id=s, data="2025-10-10", descricao=f"Linha {i}")
            linha |= dict(talhao_id=t, tipo="tratos" if i else "irrigacao") if tabela == "diario" else dict(fazenda_id=f, categoria="outras" if i else "fretes", valor=10)
            conexao.request("POST", "/rest/v1/" + tabela, json.dumps(linha), acesso)
            resposta = conexao.getresponse()
            assert resposta.status in (200, 201, 204), resposta.read()
            resposta.read()
    p.reload()
    enviado(p)

    def rapido(o_que, acao, limite=1.5):
        inicio = time.monotonic()
        acao()
        gasto = time.monotonic() - inicio
        print(f"   {o_que}: {gasto:.2f} s", flush=True)
        assert gasto < limite, (o_que, gasto)

    def filtrar(rotulo, filtro):
        # No celular, o diário filtra por botões lado a lado.
        if rotulo == "Tipo de registro":
            return p.get_by_role("group", name=rotulo).get_by_role("button", name=filtro).click()
        p.get_by_label(rotulo, exact=True).select_option(filtro)

    for lista, rotulo, filtro, novo, valores in [
        ("/diario", "Tipo de registro", "Irrigação", "/diario/novo", dict(tipo="irrigacao")),
        ("/financeiro", "Categoria", "fretes", "/despesas/nova", dict(categoria="fretes", valor="21")),
    ]:
        rapido("abrir " + lista, lambda: (ir(p, lista), ver(p, re.compile("^Linha "))))
        rapido("filtrar", lambda: (filtrar(rotulo, filtro), p.get_by_text("Linha 0", exact=True).first.wait_for()))
        ir(p, novo)
        preencher(p, **valores, descricao="Registro extra")
        rapido("salvar", lambda: (tocar(p, "Salvar"), p.get_by_text("Registro extra", exact=True).first.wait_for()))
    enviado(p)
    assert [len(linhas(p, f"{tabela}?offset={n}")) for tabela, n in [("diario", 3000), ("despesas", 1500)]] == [1, 1]


def TST_E2E_56(p):
    """O preço do CEPEA entra sozinho na safra nova, atualiza a antiga com um toque e continua valendo sem internet."""
    dia = date.today()
    quadro = f"""<td>{dia:%d/%m/%Y}</td> <td><span class="maior">Milho</span><br /> <span class="unidade">sc de 60kg</span></td> <td>R$ <span class="maior">65,92</span>"""
    p.context.route(CEPEA, lambda r: r.fulfill(body=quadro, content_type="application/javascript", headers={"access-control-allow-origin": "*"}))
    fazenda_pronta(p)
    p.wait_for_function("() => localStorage['milhogestor-cotacao']")
    p.context.set_offline(True)
    preco = campo(p, "preco_saca_previsto")
    usar = p.get_by_role("button", name="CEPEA")
    ir(p, "/safras/nova")
    expect(preco).to_have_value("65,92")
    expect(usar).to_have_count(0)
    ver(p, f"Em Campinas (SP), o CEPEA registrou R$\xa065,92 em {dia:%d/%m/%Y}. Na sua região o preço pode ser outro.")
    salvar(p, epoca="safrinha", ano_agricola="2025/2026", preco_saca_previsto=60)
    p.context.set_offline(False)
    enviado(p)
    [s] = [x for x in linhas(p, "safras") if x["epoca"] == "safrinha"]
    # O valor digitado só muda se a pessoa pedir.
    ir(p, "/safras/" + s["id"])
    expect(preco).to_have_value("60")
    usar.click()
    expect(preco).to_have_value("65,92")
    expect(usar).to_have_count(0)
    salvar(p)
    enviado(p)
    assert [x["preco_saca_previsto"] for x in linhas(p, "safras") if x["id"] == s["id"]] == [65.92]
    # Saca de 50 kg no perfil: o preço acompanha o peso.
    ir(p, "/perfil")
    salvar(p, peso_saca_kg=50)
    ir(p, "/safras/nova")
    expect(preco).to_have_value("54,93")
    # Um preço velho não entra.
    p.evaluate("localStorage['milhogestor-cotacao'] = JSON.stringify({ data: '2026-01-05', valor: 65.92 })")
    p.context.unroute(CEPEA)
    p.context.route(CEPEA, lambda r: r.abort())
    p.goto("/safras/nova")
    expect(preco).to_have_value("")
    expect(usar).to_have_count(0)


def TST_E2E_57(p):
    """O preço do estado da fazenda entra sozinho na safra nova, com o do CEPEA a um toque."""
    dia = date.today() - timedelta(days=5)
    semana = dict(de=str(dia - timedelta(days=4)), ate=str(dia))
    precos = dict(CE=dict(semana, kg=1.17), MT=dict(semana, kg=0.72))
    livre = {"access-control-allow-origin": "*"}
    quadro = f"""<td>{dia:%d/%m/%Y}</td> <td><span class="maior">Milho</span><br /> <span class="unidade">sc de 60kg</span></td> <td>R$ <span class="maior">65,92</span>"""
    p.context.route(CONAB, lambda r: r.fulfill(json=precos, headers=livre))
    p.context.route(CEPEA, lambda r: r.fulfill(body=quadro, headers=livre))
    fazenda_pronta(p)
    p.wait_for_function("() => localStorage['milhogestor-cotacao'] && localStorage['milhogestor-conab']")
    preco = campo(p, "preco_saca_previsto")
    usar = p.get_by_role("button", name="Usar ")
    ir(p, "/safras/nova")
    expect(preco).to_have_value("70,20")
    ver(p, f"Em CE, o produtor recebeu cerca de R$\xa070,20 por saca de 60 kg de {dia - timedelta(days=4):%d/%m/%Y} a {dia:%d/%m/%Y}, segundo a Conab.")
    expect(usar).to_have_text(["Usar R$\xa065,92, CEPEA em Campinas"])
    usar.click()
    expect(preco).to_have_value("65,92")
    expect(usar).to_have_text(["Usar R$\xa070,20, Conab em CE"])


def TST_E2E_128(p):
    """Busca como o produtor escreve, cancela a correção e volta ao mesmo dia do diário."""
    fazenda_pronta(p)
    ir(p, "/registrar")
    busca = p.get_by_role("textbox", name="Buscar atividade")
    for termo, nome in [("gastos", "Despesa"), ("adubacoes", "Adubação"), ("CHUVAS", "Chuva")]:
        busca.fill(termo)
        expect(p.get_by_role("link", name=nome, exact=True)).to_be_visible(timeout=1500)
    p.get_by_role("link", name="Chuva", exact=True).tap()
    salvar(p, descricao="Pancada", quantidade="12,5")
    enviado(p)
    ir(p, "/diario")
    hoje = p.locator('[aria-current="date"]')
    hoje.tap()
    registro = p.get_by_role("link", name="Pancada")
    registro.tap()
    campo(p, "quantidade").fill("55")
    tocar(p, "Cancelar edição")
    expect(hoje).to_have_attribute("aria-pressed", "true")
    registro.tap()
    expect(campo(p, "quantidade")).to_have_value("12,5")
    campo(p, "quantidade").fill("13")
    p.reload()
    ver(p, "Recuperamos o que você tinha começado")
    p.set_viewport_size(dict(width=320, height=568))
    p.evaluate("document.documentElement.style.fontSize='200%'")
    descartar = p.get_by_role("button", name="Descartar rascunho")
    expect(p.get_by_role("button", name="Salvar", exact=True)).to_be_in_viewport(ratio=1, timeout=1200)
    assert descartar.evaluate("b => b.scrollHeight <= b.clientHeight + 1")
    descartar.tap()
    expect(campo(p, "quantidade")).to_have_value("12,5")
    tocar(p, "Apagar registro no diário")
    janela = p.get_by_role("alertdialog")
    expect(janela).to_be_visible()
    assert janela.evaluate("j => !j.scrollTop && j.scrollWidth <= j.clientWidth")
    p.keyboard.press("Escape")
    expect(janela).to_have_count(0)


if __name__ == "__main__":
    executar(globals())

"""Uma safra inteira pela tela, com as contas conferidas à parte a cada passo. Os casos continuam um do outro."""
import re

from base import aparelho, cadastrar, campo, entrar, enviado, executar, salvar, texto, tocar

# Verão: Norte planta 2 ha com meta de 100 sc/ha, Sul planta 3 ha com meta de 120. Saca prevista a R$ 50.
# Safrinha: Sul planta 4 ha e colhe 320 sacas vendidas a R$ 80.


def reais(n):
    return "R$ " + f"{n:,.2f}".translate(str.maketrans(".,", ",."))


def tela(p, rota):
    p.goto(rota)
    p.locator("main h1").wait_for()
    return texto(p)


def talhao(p, nome):
    p.goto("/fazendas")
    p.locator('a[href^="/talhoes/"]').filter(has_text=nome).first.click()
    p.get_by_role("heading", name="Histórico de uso").or_(p.get_by_text("Histórico de uso", exact=True)).first.wait_for()
    return texto(p)


def novo(p, rota, **valores):
    p.goto(rota)
    salvar(p, **valores)


def conferir(obtido, *trechos):
    for t in trechos:
        assert t in obtido, f"esperava {t!r}, obtive {obtido!r}"


def numeros(p, gastos=0, norte=0, segunda=False, duas=False):
    """Refaz as contas da safra sem usar o código do app e procura cada resultado nas telas."""
    area = 4 if segunda else 5
    sacas = 320 if segunda else norte + 6000 // 50 if norte else 2 * 100 + 3 * 120
    vendas = 320 * 80 if segunda else norte * 60 + 120 * 70 if norte else 0
    lucro = (vendas or sacas * 50) - gastos
    media = sacas // area

    inicio = tela(p, "/painel")
    conferir(inicio, f"{reais(lucro)} de lucro", f"{area} de 12 ha plantados · 2 talhões", f"Gastos acumulados {reais(gastos)}",
             f"Produção estimada {sacas} sacas Produtividade {'colhida' if vendas else 'esperada'} {media} sc/ha")
    if vendas:
        conferir(inicio, f"Gastos {reais(gastos)} Vendas {reais(vendas)}")

    financeiro = tela(p, "/financeiro")
    saldo = ("-" if vendas < gastos else "") + reais(abs(vendas - gastos))
    conferir(financeiro, f"Vendas da colheita {reais(vendas)} Custo total {reais(gastos)} Saldo até agora {saldo} Lucro estimado {reais(lucro)}",
             f"Custo por hectare {reais(gastos / area)} Custo por saca{'' if vendas else ' (estimado)'} {reais(gastos / sacas)}")
    direto = 600 if gastos and not segunda else 0
    comum = (gastos - direto) / area
    if not segunda:
        conferir(financeiro, f"Norte {reais(2 * comum + direto)} {reais(comum + direto / 2)} por hectare")
    conferir(financeiro, f"Sul {reais((4 if segunda else 3) * comum)} {reais(comum)} por hectare")

    colheitas = tela(p, "/colheitas")
    if segunda:
        conferir(colheitas, "4 ha 320 sc 80 sc/ha", "Produtividade por talhão Sul 80 sc/ha")
        assert "Norte" not in colheitas and "Trator" not in financeiro
    elif norte:
        conferir(colheitas, f"2 ha {norte} sc {norte // 2} sc/ha", "3 ha 120 sc 40 sc/ha",
                 f"Produtividade por talhão Norte {norte // 2} sc/ha Sul 40 sc/ha Média da safra: {media} sc/ha")
    else:
        conferir(colheitas, "Nenhuma colheita nesta safra")
    if duas:
        for epoca, valor in [("Verão", 72), ("Safrinha", 80)]:
            assert re.search(rf"{epoca} [0-9/]+ {valor} sc/ha", colheitas.split("Produtividade por safra")[-1]), colheitas

    n, s = talhao(p, "Norte"), talhao(p, "Sul")
    conferir(n, "Área 4 ha", "Sol 2 ha, plantado")
    conferir(s, "Área 6 ha", "Sol 3 ha, plantado")
    if norte or duas:
        conferir(n, f"Colheu {(norte or 240) // 2} sc/ha")
        conferir(s, "Colheu 40 sc/ha")
    if duas:
        conferir(s, "Sol 4 ha, plantado", "Colheu 80 sc/ha")
    conferir(tela(p, "/insumos"), "NPK Fertilizantes 80 kg" if gastos else "Nenhum insumo cadastrado")


def fluxo(p):
    # Cadastro da fazenda, dos talhões, da safra e dos plantios
    cadastrar(p)
    p.get_by_label("Cadastre a fazenda").click()
    salvar(p, nome="Boa Lua", municipio="Vale", uf="CE", area_total_ha=12)
    novo(p, "/talhoes/novo", nome="Norte", area_ha=4)
    novo(p, "/talhoes/novo", nome="Sul", area_ha=6)
    novo(p, "/safras/nova", epoca="verao", preco_saca_previsto=50)
    for nome, area, meta in [("Norte", 2, 100), ("Sul", 3, 120)]:
        novo(p, "/plantios/novo", talhao_id=nome, area_plantada_ha=area, cultivar="Sol", produtividade_esperada_sc_ha=meta)
    numeros(p)
    yield "TST-E2E-01"

    # Estoque, despesas e diário. Atividade planejada não mexe no estoque.
    novo(p, "/insumos/novo", nome="NPK", categoria="fertilizante", unidade="kg", estoque_inicial=10)
    novo(p, "/despesas/nova", insumo_id="NPK", quantidade=100, descricao="Compra", valor=1000)
    conferir(tela(p, "/insumos"), "NPK Fertilizantes 110 kg")
    novo(p, "/despesas/nova", categoria="outras", descricao="Frete", valor=500)
    novo(p, "/despesas/nova", categoria="outras", descricao="Trator", valor=600, talhao_id="Norte")
    for situacao, estoque in [("Ainda vou fazer", 110), ("Já foi feita", 80)]:
        novo(p, "/diario/novo?tipo=adubacao", situacao=situacao, talhao_id="Norte", insumo_id="NPK", quantidade=30, descricao="Adubar")
        conferir(tela(p, "/insumos"), f"NPK Fertilizantes {estoque} kg")
    numeros(p, 2100)
    yield "TST-E2E-02"

    # Colheita em sacas e em toneladas, com peso de saca diferente. Depois corrige uma e apaga uma despesa.
    p.goto("/colheitas/nova")
    assert campo(p, "peso_saca_kg").input_value() == "60"
    salvar(p, talhao_id="Norte", medida="Sacas", quantidade=200, peso_saca_kg=60, preco_saca=60)
    novo(p, "/colheitas/nova", medida="Toneladas", quantidade=6, peso_saca_kg=50, preco_saca=70)
    numeros(p, 2100, 200)
    p.goto("/colheitas")
    p.locator('a[href^="/colheitas/"]').filter(has_text="Norte").first.click()
    assert campo(p, "quantidade").input_value() == "200"
    salvar(p, quantidade=240)
    numeros(p, 2100, 240)
    p.goto("/financeiro")
    p.get_by_text("Frete", exact=True).first.click()
    tocar(p, "Apagar despesa")
    tocar(p, "Apagar")
    p.wait_for_url("**/financeiro")
    numeros(p, 1600, 240)
    yield "TST-E2E-03"

    # Segunda safra: uma não pode se misturar com a outra.
    novo(p, "/safras/nova", epoca="safrinha", preco_saca_previsto=80)
    novo(p, "/plantios/novo", talhao_id="Sul", area_plantada_ha=4, cultivar="Sol", produtividade_esperada_sc_ha=90)
    novo(p, "/despesas/nova", categoria="outras", descricao="Diesel", valor=800)
    novo(p, "/perfil", peso_saca_kg=55)
    p.goto("/colheitas/nova")
    assert campo(p, "peso_saca_kg").input_value() == "55"
    salvar(p, medida="Sacas", quantidade=320, preco_saca=80)
    numeros(p, 800, segunda=True, duas=True)
    for epoca, segunda in [("Verão", False), ("Safrinha", True)]:
        p.goto("/painel")
        safras = p.get_by_label("Safra", exact=True)
        safras.select_option(label=safras.locator("option").filter(has_text=epoca).inner_text())
        numeros(p, 800 if segunda else 1600, 0 if segunda else 240, segunda, True)
    yield "TST-E2E-04"

    # Outro aparelho recebe os mesmos números.
    enviado(p)
    q = aparelho(p)
    entrar(q, p.email)
    q.wait_for_url("**/painel")
    enviado(q)
    q.evaluate("r => localStorage.setItem('milhogestor-recorte', r)", p.evaluate("localStorage['milhogestor-recorte']"))
    numeros(q, 800, segunda=True, duas=True)
    yield "TST-E2E-05"


def TST_E2E_01(p):
    """01 cadastros, 02 estoque e custos, 03 colheita e lucro, 04 duas safras, 05 outro aparelho."""
    for nome in fluxo(p):
        print(nome, "ok", flush=True)


if __name__ == "__main__":
    executar(globals())

"""Vendas em lotes, contas a pagar, romaneio, lançamento em vários talhões e lembretes do ciclo."""
from datetime import date, timedelta

from base import campo, enviado, executar, expect, fazenda_pronta, gravar, ir, linhas, preencher, recusado, salvar, texto, tocar, ver
from fluxo import conferir
from offline import escolher_foto

HOJE = date.today()


def dia(n):
    return (HOJE + timedelta(days=n)).isoformat()


def cartao(p, titulo):
    return p.locator('[data-slot="card"]').filter(has=p.locator('[data-slot="card-title"]', has_text=titulo))


def TST_E2E_104(p):
    """Vende em lotes: o estoque desconta, o preço médio pesa as sacas e a simulação usa só o que sobrou."""
    f, t, s = fazenda_pronta(p, plantio=True)
    gravar(p, "colheitas", safra_id=s, talhao_id=t, data="2026-03-01", area_colhida_ha=6, quantidade_kg=30000, peso_saca_kg=60, encerrada=True)
    gravar(p, "despesas", fazenda_id=f, safra_id=s, categoria="fretes", descricao="Frete", valor=10000, data="2026-03-02")
    p.reload()
    enviado(p)
    ir(p, "/vendas/nova")
    ver(p, "Colhido e sem vender: 500 sacas.")
    salvar(p, sacas="200", preco_saca="60", comprador="Cerealista")
    ir(p, "/vendas/nova")
    preencher(p, situacao="Contrato, entrego depois", sacas="350", preco_saca="66")
    ver(p, "Passa do saldo livre em")
    salvar(p, sacas="100")
    enviado(p)
    ir(p, "/vendas")
    ver(p, "Cerealista")
    conferir(texto(p), "Colhido 500 sc", "Vendido em lotes 300 sc", "Em contrato, para entregar 100 sc", "Sem vender 200 sc", "Sua média R$ 62,00")
    p.locator("#campo-preco-simulado").fill("70")
    conferir(texto(p), "200 sc a vender R$ 14.000,00", "Lucro com o que foi gasto até hoje R$ 22.600,00")
    ir(p, "/financeiro")
    conferir(texto(p), "R$ 18.600,00")
    assert sorted(v["situacao"] for v in linhas(p, "vendas")) == ["contrato", "entregue"]
    categoria = p.get_by_role("combobox", name="Categoria")
    categoria.select_option("fretes")
    p.get_by_role("link", name="Frete", exact=True).tap()
    tocar(p, "Voltar")
    expect(categoria).to_have_value("fretes")
    ir(p, "/colheitas")
    assert "sem preço de venda" not in texto(p)
    p.get_by_role("link", name="Ver vendas por lote da safra").tap()
    ver(p, "Cerealista")


def TST_E2E_105(p):
    """Conta a pagar guarda vencimento e sacas, aparece nos alertas, é paga em um toque e o toque pode ser desfeito."""
    fazenda_pronta(p)
    ir(p, "/despesas/nova")
    expect(campo(p, "vencimento")).to_have_count(0)
    preencher(p, categoria="adubacao", descricao="Adubo na troca", valor="6.000")
    p.get_by_role("checkbox", name="Já está paga").click()
    escolher_foto(p)
    salvar(p, vencimento=dia(3), sacas="100")
    enviado(p)
    conta = linhas(p, "despesas")[0]
    assert (conta["pago"], conta["vencimento"], conta["sacas"], len(conta["fotos"])) == (False, dia(3), 100, 1), conta
    ir(p, "/alertas")
    ver(p, "Adubo na troca")
    ir(p, "/financeiro")
    conferir(texto(p), "Ainda a pagar R$ 6.000,00", "Vence em 3 dias", "100 sacas")
    tocar(p, "Marcar paga: Adubo na troca")
    expect(p.get_by_text("Contas a pagar")).to_have_count(0)
    tocar(p, "Desfazer")
    ver(p, "Contas a pagar")
    enviado(p)
    assert linhas(p, "despesas")[0]["pago"] is False
    ir(p, f"/despesas/{conta['id']}")
    expect(campo(p, "vencimento")).to_have_value(dia(3))
    salvar(p, descricao="Adubo trocado")
    enviado(p)
    depois = linhas(p, "despesas")[0]
    assert (depois["descricao"], depois["vencimento"], depois["sacas"], depois["fotos"]) == ("Adubo trocado", dia(3), 100, conta["fotos"])


def TST_E2E_106(p):
    """O romaneio desconta impureza, umidade e ardidos, preenche o peso líquido e não manda coluna estranha ao servidor."""
    fazenda_pronta(p, plantio=True)
    ir(p, "/colheitas/nova")
    p.get_by_role("checkbox", name="Calcular o desconto do romaneio").click()
    assert "Preencha" in recusado(p, "rom_bruto", data="2026-03-01", quantidade="10")
    preencher(p, rom_bruto="30.000", rom_umidade="18", rom_impureza="2", rom_ardidos="8")
    seco = 30000 * (1 - 1 / 99) * (1 - 4 / 86)
    liquido = round(seco * 0.98, 2)
    ver(p, "Desconto de umidade")
    salvar(p)
    enviado(p)
    assert abs(linhas(p, "colheitas")[0]["quantidade_kg"] - liquido) <= 0.01, linhas(p, "colheitas")


def TST_E2E_107(p):
    """Um lançamento vira um registro por talhão: por hectare multiplica, no total divide, a chuva se repete e a foto não é dividida."""
    f, t, s = fazenda_pronta(p)
    outro = gravar(p, "talhoes", nome="Norte", fazenda_id=f, area_ha=2)
    p.reload()
    enviado(p)

    def lancar(tipo, **valores):
        ir(p, "/painel")
        ir(p, f"/diario/novo?tipo={tipo}&talhao={t}")
        campo(p, "outros").get_by_text("Norte").click()
        preencher(p, **valores)

    def quantidades(tipo):
        return {x["talhao_id"]: x["quantidade"] for x in linhas(p, "diario") if x["tipo"] == tipo}

    lancar("adubacao", unidade="kg", por="Por hectare", quantidade="150")
    conferir(texto(p), "Sul, 8 ha 1.200 kg", "Norte, 2 ha 300 kg")
    escolher_foto(p)
    salvar(p)
    lancar("tratos", unidade="kg", quantidade="100")
    salvar(p)
    lancar("chuva", quantidade="25")
    salvar(p)
    enviado(p)
    assert quantidades("adubacao") == {t: 1200, outro: 300}
    assert quantidades("tratos") == {t: 80, outro: 20}
    assert quantidades("chuva") == {t: 25, outro: 25}
    fotos = [x["fotos"] for x in linhas(p, "diario") if x["tipo"] == "adubacao"]
    assert len(fotos) == 2 and all(len(x) == 1 for x in fotos) and fotos[0] != fotos[1], fotos
    ir(p, "/chuva")
    conferir(texto(p), "25 mm", "Última chuva hoje")


def TST_E2E_108(p):
    """O plantio cria só os lembretes marcados e futuros, e a vistoria guarda mais de uma ocorrência."""
    _, t, s = fazenda_pronta(p)
    ir(p, "/plantios/novo")
    preencher(p, talhao_id=t, area_plantada_ha="5", cultivar="Sol", data_plantio=dia(-20))
    calendario = campo(p, "calendario")
    expect(calendario.get_by_role("checkbox")).to_have_count(3)
    calendario.get_by_text("Adubação de cobertura").click()
    salvar(p)
    enviado(p)
    [lembrete] = linhas(p, "diario")
    assert (lembrete["situacao"], lembrete["data"], lembrete["tipo"], lembrete["talhao_id"]) == ("planejada", dia(2), "adubacao", t), lembrete
    ir(p, "/lavoura/novo")
    preencher(p, ocorrencia="praga")
    campo(p, "outras_ocorrencias").get_by_text("Granizo").click()
    salvar(p, observacoes="Lagarta")
    enviado(p)
    [vistoria] = linhas(p, "acompanhamentos")
    assert vistoria["outras_ocorrencias"] == ["granizo"], vistoria
    ir(p, f"/lavoura/{vistoria['id']}")
    salvar(p, observacoes="Lagarta controlada")
    enviado(p)
    [depois] = linhas(p, "acompanhamentos")
    assert (depois["observacoes"], depois["outras_ocorrencias"]) == ("Lagarta controlada", ["granizo"]), depois


def TST_E2E_109(p):
    """Marcar feita pode ser desfeito e volta à data planejada. A semana marca o atraso, volta para hoje e troca com o dedo."""
    _, t, s = fazenda_pronta(p)
    gravar(p, "diario", talhao_id=t, safra_id=s, tipo="tratos", situacao="planejada", data=dia(-8), descricao="Capinar")
    p.reload()
    enviado(p)
    ir(p, "/diario")
    tocar(p, "Marcar feita: Capinar")
    tocar(p, "Desfazer")
    p.get_by_role("button", name="Marcar feita: Capinar").wait_for()
    enviado(p)
    [x] = linhas(p, "diario")
    assert (x["situacao"], x["data"]) == ("planejada", dia(-8)), x
    semana = p.get_by_role("region", name="Semana")
    semana.locator("[aria-current=date]").tap()
    ver(p, "Nenhum registro em")
    arrastar = """(e, dx) => {
      const toque = x => new Touch({identifier: 1, target: e, clientX: x, clientY: 50})
      e.dispatchEvent(new TouchEvent('touchstart', {bubbles: true, touches: [toque(200)], changedTouches: [toque(200)]}))
      e.dispatchEvent(new TouchEvent('touchend', {bubbles: true, touches: [], changedTouches: [toque(200 + dx)]}))
    }"""
    for _ in range(2):
        if semana.get_by_role("button", name="com atraso").count():
            break
        semana.evaluate(arrastar, 100)
    expect(p.get_by_role("link", name="Capinar")).to_be_visible(timeout=1500)
    semana.get_by_role("button", name="com atraso, 1 registro").tap()
    expect(semana.locator("[aria-pressed=true]")).to_have_count(1)
    tocar(p, "Voltar para a semana de hoje")
    semana.locator("[aria-current=date]").tap()
    tocar(p, "Semana anterior")
    expect(p.get_by_role("link", name="Capinar")).to_be_visible(timeout=1500)
    expect(semana.locator("[aria-pressed=true]")).to_have_count(0)
    tocar(p, "Voltar para a semana de hoje")
    expect(semana.locator("[aria-current=date]")).to_have_count(1)
    expect(p.get_by_role("button", name="Voltar para a semana de hoje")).to_have_count(0)


if __name__ == "__main__":
    executar(globals())

"""Caminhos do produtor, do primeiro cadastro à colheita e aos relatórios por fazenda."""
from pathlib import Path

from base import (aceitar, aparelho, cadastrar, campo, entrar, enviado, executar, expect, fazenda_pronta,
                  gravar, ir, linhas, novo_email, pelo_google, preencher, salvar, texto, tocar, ver)
from fluxo import conferir, tela
from offline import escolher_foto
from relatorios import baixar, escolher, junto


def foto(p, nome):
    imagem = p.locator(f'img[src="/fotos/{nome}.webp"]')
    expect(imagem).to_be_visible()
    imagem.evaluate("i => i.decode()")


def TST_E2E_70(p):
    """Abertura, marca, fotos e os quatro passos levam um produtor novo até o painel com dados."""
    p.goto("/")
    expect(p).to_have_title("MilhoGestor - Caderno de campo para milho")
    ver(p, "Planeje • Controle • Produza Mais.")
    foto(p, "colheitadeira")
    manifesto = p.request.get("/manifest.webmanifest").json()
    assert manifesto["name"] == "MilhoGestor - Gestão Inteligente da Sua Safra"
    assert manifesto["short_name"] == "MilhoGestor" and manifesto["theme_color"] == "#075b25"
    cores = p.evaluate("""() => {
      const c = document.createElement('canvas').getContext('2d')
      return ['verde-escuro','folha','milho','card','background'].map(nome => {
        c.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--' + nome).trim()
        return c.fillStyle
      })
    }""")
    assert cores == ["#075b25", "#159447", "#ffc928", "#ffffff", "#f3f5f3"], cores
    p.set_viewport_size(dict(width=375, height=812))
    pelo_google(p, novo_email())
    expect(p).to_have_title("Falta só o seu aceite - MilhoGestor")
    ver(p, "Planeje • Controle • Produza Mais.")
    foto(p, "fazenda")
    expect(p.get_by_role("button", name="Continuar", exact=True)).to_be_in_viewport(ratio=1)
    aceitar(p)
    foto(p, "plantio")
    for i, (passo, dados) in enumerate([
        ("Cadastre a fazenda", dict(nome="Cedro", municipio="Crato", uf="CE", area_total_ha=18)),
        ("Divida em talhões", dict(nome="Alto", area_ha=6)),
        ("Crie a safra", dict(epoca="verao", preco_saca_previsto=60)),
        ("Lance o primeiro plantio", dict(talhao_id="Alto", cultivar="Sol", area_plantada_ha=4, produtividade_esperada_sc_ha=80)),
    ]):
        ver(p, f"{i} de 4 concluídos")
        p.locator('li[aria-current="step"]').get_by_role("link", name=passo).tap()
        salvar(p, **dados)
        p.wait_for_url("**/painel")
        enviado(p)
    p.reload()
    enviado(p)
    assert "Comece por aqui" not in texto(p)
    conferir(texto(p), "4 de 18 ha plantados · 1 talhão", "Produção estimada 320 sacas", "R$ 19.200,00 de lucro")
    foto(p, "plantio")


def TST_E2E_71(p):
    """O plano Produtor permite duas fazendas. Cada filtro muda o painel, os talhões e o PDF."""
    cadastrar(p, "duas@exemplo.com")
    safra = gravar(p, "safras", epoca="verao", ano_agricola="2025/2026")
    for fazenda, lote, area, custo in [("Serra", "Alto", 10, 450), ("Lagoa", "Baixo", 30, 800)]:
        f = gravar(p, "fazendas", nome=fazenda, municipio="Crato", uf="CE", area_total_ha=area)
        t = gravar(p, "talhoes", nome=lote, area_ha=area, fazenda_id=f)
        gravar(p, "plantios", talhao_id=t, safra_id=safra, area_plantada_ha=area / 2, data_plantio="2025-10-01", cultivar="Sol")
        gravar(p, "despesas", fazenda_id=f, safra_id=safra, talhao_id=t, categoria="fretes", valor=custo,
               descricao=f"Frete {lote}", data="2025-10-06")
    p.reload()
    enviado(p)
    for fazenda, area, custo in [("Todas as fazendas", 40, "1.250"), ("Lagoa", 30, "800"), ("Serra", 10, "450")]:
        escolher(p, "Fazenda", fazenda)
        conferir(texto(p), f"{area // 2} de {area} ha plantados", f"Gastos acumulados R$ {custo},00")
    ir(p, "/relatorios")
    escolher(p, "Relatório", "despesas")
    for fazenda, lote, outro in [("Serra", "Alto", "Baixo"), ("Lagoa", "Baixo", "Alto")]:
        if fazenda == "Lagoa":
            escolher(p, "Fazenda", fazenda)
        assert p.get_by_label("Fazenda", exact=True).locator("option:checked").inner_text() == fazenda
        talhoes = p.get_by_label("Talhão", exact=True)
        expect(talhoes).to_have_value("")
        assert talhoes.locator("option").all_inner_texts() == ["Todos os talhões", lote]
        escolher(p, "Talhão", lote)
        ver(p, f"Frete {lote}")
        _, pdf, _ = baixar(p)
        for conteudo in (junto(texto(p)), pdf):
            assert junto(f"Frete {lote}") in conteudo and junto(f"Frete {outro}") not in conteudo


def TST_E2E_129(p):
    """Talhões e rascunhos respeitam a fazenda selecionada, até quando ainda não há talhão."""
    cadastrar(p, "rascunhos@exemplo.com")
    gravar(p, "safras", epoca="verao", ano_agricola="2025/2026")
    serra = gravar(p, "fazendas", nome="Serra", municipio="Crato", uf="CE", area_total_ha=8)
    lagoa = gravar(p, "fazendas", nome="Lagoa", municipio="Crato", uf="CE", area_total_ha=3)
    alto = gravar(p, "talhoes", nome="Alto", area_ha=6, fazenda_id=serra)
    p.reload()
    enviado(p)
    escolher(p, "Fazenda", "Serra")
    ir(p, "/diario/novo?tipo=chuva")
    preencher(p, descricao="Chuva na Serra", quantidade="14")
    ir(p, "/diario")
    escolher(p, "Fazenda", "Lagoa")
    ir(p, "/registrar")
    p.get_by_role("link", name="Cadastrar talhão").tap(timeout=1800)
    expect(campo(p, "fazenda_id")).to_have_value(lagoa)
    salvar(p, nome="Baixo", area_ha=2)
    enviado(p)
    ir(p, "/diario/novo?tipo=chuva")
    expect(campo(p, "descricao")).to_have_value("Chuva")
    expect(campo(p, "quantidade")).to_be_empty()
    assert campo(p, "talhao_id").locator("option").all_inner_texts() == ["Baixo"]
    expect(campo(p, "talhao_id")).to_have_accessible_description("Fazenda Lagoa")
    expect(campo(p, "quantidade")).to_have_accessible_description("mm")
    expect(p.get_by_role("checkbox", name="Alto")).to_have_count(0)
    salvar(p, quantidade="7")
    enviado(p)
    [chuva] = linhas(p, "diario")
    assert chuva["talhao_id"] != alto and chuva["quantidade"] == 7
    ir(p, f"/plantios/novo?talhao={alto}")
    expect(campo(p, "talhao_id")).to_have_value(alto)
    ir(p, "/diario")
    escolher(p, "Fazenda", "Serra")
    ir(p, "/diario/novo?tipo=chuva")
    expect(campo(p, "descricao")).to_have_value("Chuva na Serra")
    expect(campo(p, "quantidade")).to_have_value("14")
    gravar(p, "safras", epoca="safrinha", ano_agricola="2025/2026")
    p.reload()
    enviado(p)
    ir(p, "/diario")
    escolher(p, "Safra", "Safrinha 2025/2026")
    ir(p, "/diario/novo?tipo=chuva")
    expect(campo(p, "quantidade")).to_be_empty()
    expect(campo(p, "descricao")).to_have_value("Chuva")
    ir(p, "/diario")
    escolher(p, "Fazenda", "Todas as fazendas")
    ir(p, "/diario/novo?tipo=chuva")
    assert {"Alto", "Baixo"} <= set(campo(p, "talhao_id").locator("option").all_inner_texts())


def TST_E2E_72(p):
    """Uma tarefa atrasada aparece no sino e no painel. Concluir dá baixa no estoque uma só vez."""
    _, t, s = fazenda_pronta(p, plantio=True)
    insumo = gravar(p, "insumos", nome="Ureia", categoria="fertilizante", unidade="kg", estoque_inicial=100, estoque_minimo=20)
    tarefa = gravar(p, "diario", talhao_id=t, safra_id=s, tipo="adubacao", situacao="planejada",
                    data="2025-11-01", descricao="Adubar o milho", insumo_id=insumo, quantidade=90, unidade="kg")
    p.reload()
    enviado(p)
    ver(p, "Próximas atividades")
    sino = p.locator('header a[href="/alertas"]')
    expect(sino).to_have_accessible_name("2 alertas")
    sino.tap()
    p.get_by_text("Atividade atrasada: Adubar o milho").tap()
    p.wait_for_url("**/diario/" + tarefa)
    p.go_back()
    p.go_back()
    tocar(p, "Marcar feita: Adubar o milho")
    ver(p, "Atividade feita")
    enviado(p)
    assert linhas(p, "diario")[0]["situacao"] == "feita"
    expect(p.get_by_role("button", name="Marcar feita: Adubar o milho")).to_have_count(0)
    sino.tap()
    ver(p, "Estoque baixo: Ureia")
    conferir(texto(p), "Restam 10 kg.")
    assert "Adubar o milho" not in texto(p)


def TST_E2E_73(p):
    """Os dez atalhos abrem a atividade certa e gravam quantidade e observações no talhão."""
    _, t, s = fazenda_pronta(p)
    tipos = ["preparo_solo", "plantio", "adubacao", "defensivo", "pragas_doencas",
             "irrigacao", "chuva", "tratos", "mao_de_obra", "maquinas"]
    ir(p, "/registrar")
    for i, tipo in enumerate(tipos, 1):
        link = p.locator(f'main a[href="/diario/novo?tipo={tipo}"]')
        nome = link.inner_text()
        link.tap()
        expect(campo(p, "tipo")).to_have_value(tipo)
        expect(campo(p, "descricao")).to_have_value(nome)
        if tipo == "irrigacao":
            expect(campo(p, "quantidade")).to_have_accessible_name("Água aplicada em mm (opcional)")
        if tipo != "chuva":
            preencher(p, unidade="horas")
        if tipo == "irrigacao":
            expect(campo(p, "quantidade")).to_have_accessible_name("Tempo de irrigação em horas (opcional)")
        salvar(p, quantidade=i, observacoes=f"Visita {i}")
        p.wait_for_url("**/registrar")
    enviado(p)
    registros = linhas(p, "diario")
    assert len(registros) == 10
    for r in registros:
        i = tipos.index(r["tipo"]) + 1
        assert (r["talhao_id"], r["safra_id"], r["quantidade"], r["observacoes"]) == (t, s, i, f"Visita {i}")
        assert r["unidade"] == ("mm" if r["tipo"] == "chuva" else "horas")
    assert {r["tipo"] for r in registros} == set(tipos)


def TST_E2E_74(p):
    """Cada estágio aceita foto e ocorrência. Outro aparelho vê as fotos e o estágio atual no painel."""
    fazenda_pronta(p, plantio=True)
    ir(p, "/lavoura")
    estagios = ["Emergência", "Desenvolvimento vegetativo", "Florescimento", "Formação de espigas",
                "Enchimento de grãos", "Maturação", "Colheita"]
    siglas = ["VE", "V1 a V18", "VT e R1", "R1 e R2", "R3 a R5", "R6", "Depois do R6"]
    for i, nome in enumerate(estagios):
        p.get_by_role("link", name="Registrar estágio").tap()
        expect(campo(p, "estagio").locator('[aria-pressed="true"]')).to_have_text(f"{nome} {siglas[i]}")
        escolher_foto(p)
        salvar(p, data=f"2025-10-{11+i:02}", ocorrencia="outra", observacoes=f"Vistoria {i+1}")
        p.get_by_role("link", name=nome, exact=True).wait_for()
    enviado(p)
    etapas = linhas(p, "acompanhamentos")
    assert len(etapas) == len(estagios)
    assert len({e["fotos"][0] for e in etapas}) == len(estagios)
    assert all(e["ocorrencia"] == "outra" and len(e["fotos"]) == 1 for e in etapas)
    outro = aparelho(p)
    entrar(outro, p.email)
    enviado(outro)
    conferir(texto(outro), "Sul Colheita")
    ir(outro, "/lavoura")
    fotos = outro.locator('main img[src^="blob:"]')
    expect(fotos).to_have_count(7)
    fotos.evaluate_all("itens => Promise.all(itens.map(i => i.decode()))")
    for i in range(1, 8):
        ver(outro, f"Vistoria {i}")


def TST_E2E_75(p):
    """Diferencia falta de previsão e perda total, e recalcula o resultado após corrigir os quilos."""
    f, _, s = fazenda_pronta(p, plantio=True)
    gravar(p, "despesas", fazenda_id=f, safra_id=s, categoria="fretes", valor=600, descricao="Frete", data="2025-10-03")
    p.reload()
    enviado(p)
    conferir(texto(p), "Produção estimada Sem estimativa")
    conferir(tela(p, "/financeiro"), "Custo por saca Sem estimativa")
    p.goto("/colheitas/nova")
    salvar(p, medida="Quilos", quantidade=0)
    enviado(p)
    conferir(tela(p, "/painel"), "Produção estimada 0 sacas", "Produtividade colhida 0 sc/ha", "R$ 600,00 de prejuízo")
    conferir(tela(p, "/financeiro"), "Prejuízo estimado R$ 600,00", "Custo por saca Sem produção")
    p.set_viewport_size(dict(width=1280, height=800))
    conferir(tela(p, "/safras"), "0 sc")
    [colheita] = linhas(p, "colheitas")
    p.goto("/colheitas/" + colheita["id"])
    preencher(p, medida="Quilos", quantidade=18000, peso_saca_kg=50, preco_saca=70)
    ver(p, "360 sc")
    conferir(texto(p), "Produtividade 60 sc/ha", "Receita R$ 25.200,00")
    salvar(p)
    enviado(p)
    assert linhas(p, "colheitas")[0]["quantidade_kg"] == 18000
    conferir(tela(p, "/painel"), "Produção estimada 360 sacas", "R$ 24.600,00 de lucro")


def TST_E2E_76(p):
    """O vencimento troca os limites, mantém os registros e mostra o histórico de pagamentos."""
    # O servidor ainda não registra pagamentos. A tela já sabe mostrá-los.
    p.route("**/rest/v1/pagamentos*", lambda r: r.fulfill(json=[
        dict(id=f"00000000-0000-4000-8000-00000000000{i}", plano_id="profissional", valor=45.9, vencimento=dia, situacao=situacao)
        for i, (dia, situacao) in enumerate([("2024-10-05", "pago"), ("2024-11-05", "pendente")])]))
    cadastrar(p, "vencido@exemplo.com")
    ver(p, "Seu plano venceu")
    p.get_by_text("Seu plano venceu").tap()
    ver(p, "Meu plano")
    conferir(texto(p), "Plano Profissional", "Agora valem os limites do plano Básico",
             "Situação Vencido", "Vencimento 05/11/2024", "Fazendas 0 de 1", "Talhões 0 de 5",
             "05/10/2024, pago R$ 45,90", "05/11/2024, em aberto R$ 45,90", "Nada é cobrado.")
    ir(p, "/fazendas/nova")
    salvar(p, nome="Cedro", municipio="Crato", uf="CE", area_total_ha=18)
    enviado(p)
    ir(p, "/fazendas/nova")
    ver(p, "Você chegou ao limite do seu plano")
    assert [f["nome"] for f in linhas(p, "fazendas")] == ["Cedro"]


def TST_E2E_77(p):
    """O convite do navegador habilita o botão uma vez, tanto em Mais como no perfil."""
    cadastrar(p)
    botao = p.get_by_role("button", name="Instalar no aparelho")
    for rota in ("/mais", "/perfil"):
        ir(p, rota)
        # O contexto privado não oferece instalação. Exercita o contrato do evento sem instalar nada no PC.
        assert p.evaluate("""() => {
          const evento = new Event("beforeinstallprompt", {cancelable: true})
          window.chamadas = 0
          evento.prompt = async () => { window.chamadas++ }
          window.dispatchEvent(evento)
          return evento.defaultPrevented
        }""")
        botao.tap()
        expect(botao).to_have_count(0)
        assert p.evaluate("window.chamadas") == 1
        p.evaluate("window.dispatchEvent(new Event('beforeinstallprompt'))")
        expect(botao).to_be_visible()
        p.evaluate("window.dispatchEvent(new Event('appinstalled'))")
        expect(botao).to_have_count(0)


if __name__ == "__main__":
    executar(globals(), script=Path(__file__).with_name("planos.mjs"))

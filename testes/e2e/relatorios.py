"""Relatórios em PDF: baixar os sete, conferir com a tela e com contas feitas à parte, filtrar e compartilhar."""
import re
from pathlib import Path

from playwright.sync_api import TimeoutError as Demorou
from pypdf import PdfReader

import amostra
from base import COMPUTADOR, abrir, cadastrar, enviado, executar, expect, gravar, ir, texto, tocar, ver

NOMES = {
    "resumo": "Resumo da safra", "despesas": "Despesas e receitas", "insumos": "Consumo de insumos", "operacoes": "Operações realizadas",
    "produtividade": "Produtividade por talhão", "custos": "Custo por hectare", "resultado": "Resultado financeiro",
}


def junto(t):
    """Sem espaços, porque o PDF quebra linhas em outros pontos."""
    return re.sub(r"\s", "", t)


def escolher(p, rotulo, opcao):
    p.get_by_label(rotulo, exact=True).select_option(opcao)


def baixar(p):
    with p.expect_download() as d:
        tocar(p, "Baixar PDF")
    caminho = Path(d.value.path())
    assert caminho.read_bytes().startswith(b"%PDF")
    pdf = PdfReader(caminho)
    return d.value.suggested_filename, junto(" ".join(pagina.extract_text() for pagina in pdf.pages)), pdf


def na_tela(p):
    """Cada rótulo, valor e célula do relatório aberto."""
    return p.evaluate("""() => [...document.querySelectorAll('main section :is(h2, dt, dd, th, td, li > div > span, [data-slot=card-title]), main section p')]
      .filter((e) => e.checkVisibility() && !e.closest('[aria-hidden=true]')).map((e) => e.innerText.trim()).filter(Boolean)""")


def abrir_relatorios(p):
    cadastrar(p)
    ids = amostra.criar(p)
    ir(p, "/relatorios")
    p.get_by_role("button", name="Baixar PDF").wait_for()
    return ids


def TST_E2E_50(p):
    """Os sete relatórios baixam um PDF de verdade, com tudo o que a tela mostra. Os totais batem com a conta feita à parte."""
    abrir_relatorios(p)
    # Safrinha: 4.600 sacas a R$ 57 e 3.060 a R$ 58, em 70 ha. Gastos: 42.000 + 68.000 + 24.500 + 35.000 + 18.300.
    vendas, gastos = 4600 * 57 + 3060 * 58, 187800
    assert (vendas, vendas - gastos) == (439680, 251880)
    contas = {
        "resumo": ["R$ 439.680,00", "R$ 187.800,00", "R$ 251.880,00", "70 ha"],
        "despesas": ["R$ 439.680,00", "R$ 187.800,00", "Colheita contratada"],
        "produtividade": ["7.660", "109,4", "115", "102"],
        "custos": ["R$ 2.682,86"],
        "resultado": ["R$ 251.880,00"],
    }
    # A largura muda a tela, não o PDF: baixa uma vez e compara com o que o celular e o computador mostram.
    baixados = {}
    for tela in (p.viewport_size, COMPUTADOR["viewport"]):
        p.set_viewport_size(tela)
        for tipo, nome in NOMES.items():
            escolher(p, "Relatório", tipo)
            for safra in ("Safrinha 2025/2026", "Verão 2026/2027", "Todas as safras"):
                escolher(p, "Safra", safra)
                if (tipo, safra) not in baixados:
                    arquivo, conteudo, pdf = baixar(p)
                    assert arquivo == f"{nome} - {safra}.pdf".replace("/", "-"), arquivo
                    assert pdf.metadata.title == f"{nome} - MilhoGestor"
                    baixados[tipo, safra] = conteudo
                conteudo = baixados[tipo, safra]
                for parte in [nome, safra, "Lia do Vale", *na_tela(p)]:
                    assert junto(parte) in conteudo, (tipo, safra, parte, conteudo[:1500])
                if safra.startswith("Safrinha"):
                    for valor in contas.get(tipo, []):
                        assert junto(valor) in conteudo, (tipo, valor, conteudo[:1500])


def TST_E2E_51(p):
    """Período, talhão e safra mudam o relatório. Datas trocadas bloqueiam o PDF, e relatório vazio diz que está vazio."""
    abrir_relatorios(p)
    escolher(p, "Relatório", "despesas")
    escolher(p, "Safra", "Verão 2026/2027")
    p.get_by_label("Data inicial").fill("2026-11-01")
    p.get_by_label("Data final").fill("2026-11-30")
    ver(p, "Ureia para cobertura")
    assert "Conserto do pulverizador" not in texto(p) and "R$ 41.200,00" in texto(p)
    _, conteudo, _ = baixar(p)
    assert junto("01/11/2026") in conteudo and junto("30/11/2026") in conteudo and junto("R$ 41.200,00") in conteudo

    # Um talhão recebe a parte dele nos gastos da fazenda: Cerrado tem 30 dos 90 ha.
    p.get_by_label("Data inicial").fill("")
    p.get_by_label("Data final").fill("")
    escolher(p, "Talhão", "Cerrado")
    total = (76440 + 94500 + 7320 + 34800 + 6400 + 5600) / 3 + 3850
    ver(p, f"R$ {total:,.2f}".translate(str.maketrans(",.", ".,")))

    p.get_by_label("Data inicial").fill("2026-12-10")
    p.get_by_label("Data final").fill("2026-12-01")
    ver(p, "A data final vem antes da inicial.")
    expect(p.get_by_role("button", name="Baixar PDF")).to_be_disabled()
    p.get_by_label("Data final").fill("2026-12-10")
    expect(p.get_by_role("button", name="Baixar PDF")).to_be_enabled()

    p.get_by_label("Data inicial").fill("2020-01-01")
    p.get_by_label("Data final").fill("2020-01-31")
    for tipo in NOMES:
        escolher(p, "Relatório", tipo)
        _, conteudo, _ = baixar(p)
        for estranho in ("NaN", "undefined", "Infinity", "null"):
            assert estranho not in texto(p) and estranho not in conteudo, (tipo, estranho)


def TST_E2E_52(p):
    """Compartilha o PDF pelo celular. Desistir não mostra erro, e falha de verdade mostra."""
    q = p.context.new_page()
    q.base, q.falhas = p.base, []
    q.add_init_script("""
      navigator.canShare = (dados) => dados.files?.[0]?.type === 'application/pdf'
      navigator.share = async (dados) => {
        window.compartilhado = { nome: dados.files[0].name, inicio: await dados.files[0].slice(0, 5).text(), titulo: dados.title }
        if (window.falhar) throw new DOMException('teste', window.falhar)
      }""")
    abrir_relatorios(q)
    tocar(q, "Compartilhar PDF")
    q.wait_for_function("() => window.compartilhado")
    assert q.evaluate("compartilhado") == dict(nome="Resumo da safra - Verão 2026-2027.pdf", inicio="%PDF-", titulo="Resumo da safra")
    aviso = q.get_by_text("Não deu para compartilhar o PDF")
    q.evaluate("() => { compartilhado = null; falhar = 'AbortError' }")
    tocar(q, "Compartilhar PDF")
    q.wait_for_function("() => window.compartilhado")
    try:
        aviso.wait_for(timeout=700)
    except Demorou:
        pass
    else:
        raise AssertionError("desistir de compartilhar não é erro")
    q.evaluate("() => { falhar = 'NotAllowedError' }")
    tocar(q, "Compartilhar PDF")
    aviso.wait_for()


def TST_E2E_53(p):
    """Um ano cheio: 400 lançamentos em dois nomes de fazenda. A tela mostra aos poucos, e o PDF traz tudo em várias páginas."""
    cadastrar(p)
    f = gravar(p, "fazendas", nome="Fazenda São José", municipio="Sorriso", uf="MT", area_total_ha=500)
    s = gravar(p, "safras", epoca="verao", ano_agricola="2026/2027")
    for i in range(400):
        gravar(p, "despesas", data=f"2026-{9 + i % 4:02}-{1 + i % 28:02}", categoria="combustiveis", descricao=f"Diesel “nº {i:03}” – trator 🚜", valor=100 + i / 100, fazenda_id=f, safra_id=s)
    p.reload()
    enviado(p)
    ir(p, "/relatorios")
    escolher(p, "Relatório", "despesas")
    ver(p, "Mostrar as 400 linhas")
    _, conteudo, pdf = baixar(p)
    assert len(pdf.pages) > 5
    for i in range(400):
        assert f'Diesel"nº{i:03}"-trator' in conteudo, i
    assert junto("R$ 40.798,00") in conteudo and f"Página{len(pdf.pages)}de{len(pdf.pages)}" in conteudo
    tocar(p, "Mostrar as 400 linhas")
    ver(p, "Diesel “nº 399” – trator 🚜")


if __name__ == "__main__":
    executar(globals())

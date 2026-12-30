"""Aparência Sol forte, foto em tela cheia, trilha que se toca, prontuário do talhão e textos para o WhatsApp."""
import re
from urllib.parse import parse_qs, urlparse

from base import enviado, executar, expect, fazenda_pronta, gravar, ir, linhas, salvar, texto, tocar, ver
from fluxo import conferir
from offline import anotar, escolher_foto
from telas import CONTRASTE, PRINCIPAIS, fazenda_de_exemplo, formularios, percorrer

# Guarda o endereço que o app abriria, sem sair da tela.
ABERTOS = "() => { window.abertos = []; window.open = (u) => (window.abertos.push(u), null) }"


def aberto(p):
    [endereco] = p.evaluate("window.abertos")
    assert endereco.startswith("https://wa.me/?text=")
    return parse_qs(urlparse(endereco).query)["text"][0]


def TST_E2E_110(p):
    """Sol forte fica guardado, usa fundo branco e todo texto passa no contraste mínimo."""
    ids = fazenda_de_exemplo(p)
    ir(p, "/mais")
    tocar(p, "Sol forte")
    expect(p.get_by_role("button", name="Sol forte", exact=True)).to_have_attribute("aria-pressed", "true")
    p.reload()
    expect(p.get_by_role("button", name="Sol forte", exact=True)).to_have_attribute("aria-pressed", "true")
    assert p.evaluate("getComputedStyle(document.body).backgroundColor") == "rgb(255, 255, 255)"
    percorrer(p, PRINCIPAIS + formularios(ids), lambda _: p.evaluate(CONTRASTE))
    p.set_viewport_size(dict(width=1280, height=800))
    ir(p, "/painel")
    expect(p.locator(".pagina-painel")).to_have_css("background-color", "rgb(255, 255, 255)")
    expect(p.locator(".pagina-painel .cabecalho h1")).to_have_css("color", "rgb(0, 0, 0)")
    assert not p.evaluate(CONTRASTE)


def TST_E2E_111(p):
    """A foto abre em tela cheia, amplia, troca, compartilha com o texto e fecha com o voltar do aparelho."""
    _, t, _ = fazenda_pronta(p)
    anotar(p, "Lagarta na borda", t, "irrigacao")
    escolher_foto(p)
    escolher_foto(p)
    expect(p.locator('form img[src^="blob:"]')).to_have_count(2)
    salvar(p)
    enviado(p)
    ir(p, "/diario")
    p.evaluate("""() => {
      window.enviados = []
      navigator.canShare = () => true
      navigator.share = (d) => (window.enviados.push([d.text, d.files.length, d.files[0].type]), Promise.resolve())
    }""")
    tela = p.url
    tocar(p, "Ampliar foto 1 de 2")
    visor = p.get_by_role("dialog", name="Foto 1 de 2")
    quadro = visor.locator('[style*="scale"]')
    expect(quadro).to_have_attribute("style", "transform: translate(0px, 0px) scale(1);")
    tocar(p, "Aumentar")
    expect(quadro).to_have_attribute("style", "transform: translate(0px, 0px) scale(1.6);")
    tocar(p, "Diminuir")
    # Dois dedos se afastando.
    visor.locator(".touch-none").evaluate("""e => {
      e.setPointerCapture = () => {}
      const d = (tipo, id, x) => e.dispatchEvent(new PointerEvent(tipo, { bubbles: true, pointerId: id, clientX: x, clientY: 400 }))
      d('pointerdown', 1, 170); d('pointerdown', 2, 220)
      d('pointermove', 1, 145); d('pointermove', 2, 245)
      d('pointerup', 1, 145); d('pointerup', 2, 245)
    }""")
    expect(quadro).to_have_attribute("style", re.compile(r"scale\((2|1\.99|2\.00)"))
    tocar(p, "Próxima foto")
    p.get_by_role("dialog", name="Foto 2 de 2").wait_for()
    tocar(p, "Compartilhar")
    expect(p.get_by_role("button", name="Compartilhar", exact=True)).to_be_enabled()
    [[legenda, quantas, formato]] = p.evaluate("window.enviados")
    assert legenda.startswith("Lagarta na borda, Sul, ") and (quantas, formato) == (1, "image/jpeg"), legenda
    p.go_back()
    p.get_by_role("dialog", name="Foto").wait_for(state="hidden")
    assert p.url == tela
    tocar(p, "Ampliar foto 1 de 2")
    tocar(p, "Fechar foto")
    p.get_by_role("dialog", name="Foto").wait_for(state="hidden")
    ver(p, "Lagarta na borda")


def TST_E2E_112(p):
    """Tocar em um estágio da trilha começa o registro dele no plantio certo; se já existe, abre o que foi lançado."""
    fazenda_pronta(p, plantio=True)
    ir(p, "/lavoura")
    p.get_by_role("link", name="Desenvolvimento vegetativo, ainda não chegou. Registrar").click()
    expect(p.locator('#campo-estagio [aria-pressed="true"]')).to_contain_text("Desenvolvimento vegetativo")
    salvar(p)
    enviado(p)
    [a] = linhas(p, "acompanhamentos")
    assert a["estagio"] == "vegetativo"
    p.get_by_role("link", name="Desenvolvimento vegetativo, estágio atual. Ver registro").click()
    p.wait_for_url("**/lavoura/" + a["id"])


def TST_E2E_113(p):
    """O talhão mostra estágio, chuva, custo comparado com a fazenda e tudo o que aconteceu, do mais novo ao mais antigo."""
    f, t, s = fazenda_pronta(p, plantio=True)
    outro = gravar(p, "talhoes", nome="Norte", fazenda_id=f, area_ha=2)
    gravar(p, "plantios", safra_id=s, talhao_id=outro, area_plantada_ha=2, data_plantio="2025-10-11", cultivar="Sol")
    gravar(p, "despesas", fazenda_id=f, talhao_id=t, safra_id=s, categoria="fretes", descricao="Frete do adubo", valor=800, data="2025-10-20")
    gravar(p, "diario", talhao_id=t, safra_id=s, tipo="chuva", situacao="feita", data="2025-11-02", descricao="Chuva", quantidade=35, unidade="mm")
    gravar(p, "diario", talhao_id=outro, safra_id=s, tipo="tratos", situacao="feita", data="2025-11-03", descricao="De outro talhão")
    p.reload()
    enviado(p)
    ir(p, "/talhoes/" + t)
    # 800 em 6 ha = 133,33. A fazenda gastou 800 em 8 ha = 100.
    conferir(texto(p), "Chuva acumulada 35 mm", "Custo por hectare R$ 133,33 33% acima da média da fazenda",
             "Linha do tempo Chuva 02/11/2025, 35 mm Frete do adubo 20/10/2025, R$ 800,00 Plantio de Amarelo 10/10/2025, 6 ha")
    assert "De outro talhão" not in texto(p)


def TST_E2E_114(p):
    """O resumo da safra e a ocorrência saem prontos para o WhatsApp."""
    f, t, s = fazenda_pronta(p, plantio=True)
    gravar(p, "despesas", fazenda_id=f, safra_id=s, categoria="fretes", descricao="Frete", valor=600, data="2025-10-20")
    plantio = linhas(p, "plantios")[0]["id"]
    gravar(p, "acompanhamentos", plantio_id=plantio, estagio="vegetativo", data="2025-11-01", ocorrencia="praga", observacoes="Perto da mata")
    p.goto("/painel")
    enviado(p)
    p.evaluate(ABERTOS)
    tocar(p, "Enviar resumo da safra")
    p.wait_for_timeout(300)
    conferir(aberto(p), "*Boa Lua, ", "Área plantada: 6 ha", "Gastos: R$ 600,00 (R$ 100,00/ha)")
    ir(p, "/lavoura")
    p.evaluate(ABERTOS)
    tocar(p, "Enviar ao agrônomo")
    p.wait_for_timeout(300)
    conferir(aberto(p), "*Praga*", "Sul, Boa Lua, Vale/CE", "Cultivar Amarelo, plantada em 10/10/2025", "Perto da mata")


if __name__ == "__main__":
    executar(globals())

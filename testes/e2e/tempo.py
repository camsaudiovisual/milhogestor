"""Previsão do tempo da fazenda, com e sem internet, localização opcional, semáforo da pulverização e registro por voz."""
from datetime import date, timedelta

from base import CELULAR, MUNICIPIOS, TEMPO, abrir, campo, entrar, enviado, executar, expect, fazenda_pronta, ir, preencher, salvar, sair, texto, tocar, ver
from fluxo import conferir


def responder(p, vento=6, municipio="Vale"):
    """Responde no lugar do Open-Meteo e devolve os endereços pedidos."""
    pedidos = []
    dias = [(date.today() + timedelta(days=n)).isoformat() for n in range(10)]
    previsao = dict(
        current=dict(temperature_2m=28.4, relative_humidity_2m=66, apparent_temperature=33.1, precipitation=0, weather_code=1, wind_speed_10m=vento, is_day=1),
        hourly=dict(precipitation_probability=[5, 10, 10, 10]),
        daily=dict(time=dias, weather_code=[1, 2, 3, 61, 80, 95, 51, 45, 0, 1], temperature_2m_max=[32, 33, 31, 27, 26, 28, 29, 30, 34, 35],
                   temperature_2m_min=[21, 22, 21, 20, 19, 20, 20, 21, 22, 23], apparent_temperature_max=[36] * 10, precipitation_probability_max=[10, 20, 30, 80, 90, 70, 50, 20, 5, 0]))

    def atender(r, corpo):
        pedidos.append(r.request.url)
        r.fulfill(json=corpo, headers={"access-control-allow-origin": "*"})
    # Só o ponto usado como localização do aparelho tem vento fraco quando a fazenda tem vento forte.
    longe = dict(previsao, current=dict(previsao["current"], wind_speed_10m=6))
    p.context.route(TEMPO, lambda r: atender(r, longe if "latitude=-11.99" in r.request.url else previsao))
    p.context.route(MUNICIPIOS, lambda r: atender(r, dict(results=[
        dict(name=municipio, admin1="Bahia", country_code="BR", feature_code="PPL", latitude=-12.0, longitude=-41.0),
        dict(name=municipio, admin1="Ceará", country_code="BR", feature_code="PPL", latitude=-5.12345, longitude=-39.98765)])))
    return pedidos


def TST_E2E_119(p):
    """O painel mostra o tempo do município, a tela traz dez dias e, sem internet, vale a última previsão."""
    pedidos = responder(p)
    fazenda_pronta(p)
    cartao = p.get_by_role("link", name="Previsão do tempo: agora 28°, Sol entre nuvens")
    conferir(" ".join(cartao.inner_text().split()), "Vale, CE", "28°", "Sensação térmica: 33°", "Chance de chuva hoje: 10%")
    assert any("latitude=-5.12&longitude=-39.99" in u for u in pedidos), pedidos
    assert p.email not in " ".join(pedidos)
    cartao.click()
    ver(p, "Boa hora para pulverizar")
    conferir(texto(p), "Máxima de 32° e mínima de 21°", "Chuva provável em 3 dias, com 80% de chance.", "Open-Meteo")
    assert p.locator("main li").count() == 10
    quantos = len(pedidos)
    ir(p, "/painel")
    ir(p, "/tempo")
    ver(p, "Próximos dias")
    assert len(pedidos) == quantos, "não busca de novo em menos de meia hora"
    p.context.set_offline(True)
    p.evaluate("""() => {
      const k = Object.keys(localStorage).find(k => k.startsWith('milhogestor-tempo-')), g = JSON.parse(localStorage[k])
      for (const v of Object.values(g.previsoes)) v.buscadaEm = new Date(Date.now() - 5 * 3600e3).toISOString()
      localStorage[k] = JSON.stringify(g)
    }""")
    p.context.set_offline(False)
    p.context.unroute(TEMPO)
    p.context.route(TEMPO, lambda r: r.abort())
    p.reload()
    ver(p, "Esta é a última previsão guardada")
    expect(p.get_by_text("Boa hora para pulverizar")).to_have_count(0)
    ir(p, "/painel")
    ver(p, "Última previsão, buscada")
    email = p.email
    sair(p)
    assert not p.evaluate("Object.keys(localStorage).filter(k => k.startsWith('milhogestor-tempo-')).length")
    entrar(p, email)
    enviado(p)


def TST_E2E_120(p):
    """Sem previsão guardada, o painel não quebra. Município que não existe no estado manda corrigir."""
    fazenda_pronta(p)
    ver(p, "A previsão do tempo aparece quando houver internet")
    ir(p, "/tempo")
    ver(p, "A previsão não respondeu")
    p.context.set_offline(True)
    tocar(p, "Atualizar")
    ver(p, "Conecte uma vez para guardar a previsão neste aparelho.")
    p.context.set_offline(False)
    responder(p, municipio="Outro")
    tocar(p, "Atualizar")
    ver(p, "Não achamos Vale, CE")
    p.get_by_role("link", name="Corrigir o município").click()
    expect(campo(p, "municipio")).to_have_value("Vale")


def TST_E2E_121(p):
    """A localização só é pedida no toque. Negada, continua o município. Aceita, vai arredondada e pode ser apagada."""
    pedidos = responder(p)
    fazenda_pronta(p)
    ir(p, "/tempo")
    tocar(p, "Usar minha localização")
    ver(p, "A localização não foi liberada.")
    ver(p, "Vale, CE")
    p.context.grant_permissions(["geolocation"], origin=p.base)
    p.context.set_geolocation(dict(latitude=-11.98765, longitude=-55.54321))
    assert not any("-11.9" in u for u in pedidos)
    tocar(p, "Usar minha localização")
    ver(p, "Sua localização")
    ver(p, "Próximos dias")
    assert "latitude=-11.99&longitude=-55.54&" in pedidos[-1], pedidos[-1]
    tocar(p, "Usar o município da fazenda")
    ver(p, "Vale, CE")
    assert "-11.99" not in p.evaluate("JSON.stringify(localStorage)")


def TST_E2E_122(p):
    """Ao lançar defensivo para hoje, o app avisa que o vento está forte. Em outro dia ou atividade, não diz nada."""
    responder(p, vento=22)
    fazenda_pronta(p)
    ir(p, "/diario/novo?tipo=defensivo")
    preencher(p, talhao_id="Sul")
    ver(p, "Evite pulverizar agora")
    campo(p, "data").fill((date.today() + timedelta(days=2)).isoformat())
    expect(p.get_by_text("Evite pulverizar agora")).to_have_count(0)
    ir(p, "/diario/novo?tipo=tratos")
    expect(p.get_by_text("Evite pulverizar agora")).to_have_count(0)
    # A localização do celular, onde o vento está fraco, não serve para o talhão.
    p.context.grant_permissions(["geolocation"], origin=p.base)
    p.context.set_geolocation(dict(latitude=-11.98765, longitude=-55.54321))
    ir(p, "/tempo")
    tocar(p, "Usar minha localização")
    ver(p, "Boa hora para pulverizar")
    ver(p, "Sua localização: vento de 6 km/h")
    ir(p, "/diario/novo?tipo=defensivo")
    # O formulário recupera o rascunho, que ficou com a data de depois de amanhã.
    preencher(p, talhao_id="Sul", data=date.today().isoformat())
    ver(p, "Evite pulverizar agora")
    ver(p, "Vale, CE: vento de 22 km/h")
    p.context.set_geolocation(dict(latitude=-10.5, longitude=-50.5))
    ir(p, "/tempo")
    tocar(p, "Atualizar")
    ver(p, "Evite pulverizar agora")


def TST_E2E_125(p):
    """O painel pergunta uma vez se pode usar a localização. A permissão só é pedida no toque, e negar mantém o município."""
    p.remove_locator_handler(p.pergunta)
    pedidos = responder(p)
    p.add_init_script("""(() => {
      const pedir = navigator.geolocation.getCurrentPosition.bind(navigator.geolocation)
      window.vezes = 0
      navigator.geolocation.getCurrentPosition = (...a) => { window.vezes++; pedir(...a) }
    })()""")
    fazenda_pronta(p)
    p.set_viewport_size(dict(width=320, height=568))
    p.reload()
    expect(p.pergunta).to_contain_text("Vale, CE")
    assert p.evaluate("document.documentElement.scrollWidth") <= 320
    assert p.evaluate("window.vezes") == 0
    p.pergunta.get_by_role("button", name="Usar minha localização").click()
    ver(p, "A localização não foi liberada.")
    expect(p.pergunta).to_have_count(0)
    ver(p, "Vale, CE")
    p.reload()
    ver(p, "Vale, CE")
    expect(p.pergunta).to_have_count(0)

    esquecer = """() => {
      const k = Object.keys(localStorage).find(k => k.startsWith('milhogestor-tempo-')), g = JSON.parse(localStorage[k])
      delete g.perguntou
      localStorage[k] = JSON.stringify(g)
    }"""
    p.evaluate(esquecer)
    p.context.grant_permissions(["geolocation"], origin=p.base)
    p.context.set_geolocation(dict(latitude=-11.98765, longitude=-55.54321))
    p.reload()
    p.pergunta.get_by_role("button", name="Usar minha localização").click()
    ver(p, "Sua localização")
    expect(p.pergunta).to_have_count(0)
    assert "latitude=-11.99&longitude=-55.54&" in pedidos[-1], pedidos[-1]
    ir(p, "/tempo")
    tocar(p, "Usar o município da fazenda")
    ir(p, "/painel")
    ver(p, "Vale, CE")
    expect(p.pergunta).to_have_count(0)

    p.evaluate(esquecer)
    p.reload()
    p.pergunta.get_by_role("button", name="Agora não").click()
    p.reload()
    ver(p, "Vale, CE")
    expect(p.pergunta).to_have_count(0)


def TST_E2E_126(p):
    """Com o painel aberto, a previsão tenta de novo depois de uma falha e se atualiza sozinha após meia hora."""
    p.clock.install()
    fazenda_pronta(p)
    ver(p, "A previsão do tempo aparece quando houver internet")
    pedidos = responder(p)
    p.clock.run_for(5 * 60_000)
    ver(p, "Sensação térmica: 33°")
    quantos = len(pedidos)
    p.clock.run_for(20 * 60_000)
    assert len(pedidos) == quantos, "não busca de novo em menos de meia hora"
    with p.expect_request(TEMPO):
        p.clock.run_for(15 * 60_000)


VOZ = """window.SpeechRecognition = class {
  start() { const f = window.fala; setTimeout(() => { f.erro ? this.onerror({ error: f.erro }) : this.onresult({ results: [[{ transcript: f }]] }); this.onend() }, 50) }
  abort() {}
}"""


def TST_E2E_123(p):
    """A fala preenche o formulário e só salva depois do toque. Frase sem sentido e microfone negado avisam."""
    p.add_init_script(VOZ)
    fazenda_pronta(p)
    ir(p, "/registrar")
    p.evaluate("window.fala = 'choveu 25 milímetros no talhão Sul ontem'")
    tocar(p, "Registrar por voz")
    expect(campo(p, "quantidade")).to_have_value("25")
    expect(campo(p, "data")).to_have_value((date.today() - timedelta(days=1)).isoformat())
    salvar(p)
    enviado(p)
    ir(p, "/registrar")
    p.evaluate("window.fala = 'bom dia'")
    tocar(p, "Registrar por voz")
    ver(p, 'Não entendi "bom dia"')
    p.evaluate("window.fala = { erro: 'not-allowed' }")
    tocar(p, "Registrar por voz")
    ver(p, "O microfone não foi liberado.")


if __name__ == "__main__":
    executar(globals())

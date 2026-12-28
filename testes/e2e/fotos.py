"""Fotos e registros que não podem sumir: resposta perdida, duas abas, recusa, descarte e backup restaurado."""
import json

from base import aparelho, campo, entrar, enviado, executar, expect, fazenda_pronta, ir, linhas, salvar, sessao, tocar, ver
from offline import DIARIO, anotar, com_internet, escolher_foto, sem_internet

FOTOS = "**/storage/v1/object/fotos/**"


def no_servidor(p, caminho):
    return p.request.get(f"{p.base}/storage/v1/object/fotos/{caminho}", headers={"Authorization": "Bearer " + sessao(p)["access_token"]}).ok


def registro_com_foto(p, talhao):
    anotar(p, "Com foto", talhao, "irrigacao")
    escolher_foto(p)
    salvar(p)
    enviado(p)
    r = linhas(p, "diario")[0]
    assert len(r["fotos"]) == 1 and no_servidor(p, r["fotos"][0])
    return r["id"], r["fotos"][0]


def recusar(p, metodo):
    """O servidor passa a recusar este tipo de envio no diário. Devolve como desligar."""
    def rota(r):
        r.fulfill(status=400, json={"message": "limite_do_plano"}) if r.request.method == metodo else r.fallback()
    p.route(DIARIO, rota)
    return lambda: p.unroute(DIARIO, rota)


def fotos_do_registro(p):
    return linhas(p, "diario")[0]["fotos"]


def TST_E2E_60(p):
    """A resposta do primeiro envio se perde: o reenvio não desfaz o que outro aparelho corrigiu no meio."""
    _, t, _ = fazenda_pronta(p)

    def cortar(r):
        if r.request.method != "POST":
            return r.continue_()
        assert r.fetch().ok
        p.context.set_offline(True)
        r.abort("internetdisconnected")

    p.route(DIARIO, cortar)
    anotar(p, "Original", t)
    salvar(p)
    ver(p, "Sem internet. Tudo fica guardado no aparelho.")
    outro = aparelho(p)
    entrar(outro, p.email)
    enviado(outro)
    ir(outro, "/diario/" + linhas(outro, "diario")[0]["id"])
    salvar(outro, quantidade=33)
    enviado(outro)
    p.get_by_text("Original", exact=True).first.click()
    salvar(p, descricao="Corrigido")
    p.unroute(DIARIO)
    com_internet(p)
    enviado(p)
    [r] = linhas(p, "diario")
    assert (r["descricao"], r["quantidade"]) == ("Corrigido", 33), r


def TST_E2E_61(p):
    """Duas abas no mesmo registro: a que abriu antes não apaga a foto que a outra colocou."""
    _, t, _ = fazenda_pronta(p)
    anotar(p, "Texto", t, "irrigacao")
    salvar(p)
    enviado(p)
    rota = "/diario/" + linhas(p, "diario")[0]["id"]
    aba = p.context.new_page()
    aba.goto(rota)
    expect(campo(aba, "descricao")).to_have_value("Texto")
    escolher_foto(aba)
    ir(p, rota)
    escolher_foto(p)
    salvar(p)
    enviado(p)
    [primeira] = fotos_do_registro(p)
    salvar(aba, descricao="Outro texto")
    enviado(aba)
    fotos = fotos_do_registro(p)
    assert len(fotos) == 2 and fotos[0] == primeira and all(no_servidor(p, f) for f in fotos), fotos


def TST_E2E_62(p):
    """Tirar uma foto só apaga o arquivo depois de aceito: recusado e descartado, ela volta. Aceito, ela sai."""
    _, t, _ = fazenda_pronta(p)
    rid, primeira = registro_com_foto(p, t)
    presos = []

    def segurar(r):
        presos.append(r) if r.request.method == "POST" else r.continue_()

    p.route(FOTOS, segurar)
    ir(p, "/diario/" + rid)
    escolher_foto(p)
    with p.expect_request(FOTOS):
        salvar(p)
    # Com a segunda foto ainda subindo, a pessoa tira a primeira, e o servidor recusa.
    aceitar = recusar(p, "PATCH")
    ir(p, "/diario/" + rid)
    p.get_by_role("button", name="Remover foto").first.click()
    salvar(p, descricao="Recusada")
    presos[0].continue_()
    ir(p, "/envio")
    ver(p, "Passou do limite do seu plano.")
    assert primeira in fotos_do_registro(p) and no_servidor(p, primeira)
    p.unroute(FOTOS, segurar)
    tocar(p, "Descartar mudança")
    enviado(p)
    assert len(fotos_do_registro(p)) == 2 and all(no_servidor(p, f) for f in fotos_do_registro(p))
    aceitar()
    ir(p, "/diario/" + rid)
    expect(p.locator('form img[src^="blob:"]')).to_have_count(2)
    p.get_by_role("button", name="Remover foto").first.click()
    salvar(p)
    enviado(p)
    assert primeira not in fotos_do_registro(p) and not no_servidor(p, primeira)
    assert [no_servidor(p, f) for f in fotos_do_registro(p)] == [True]


def TST_E2E_63(p):
    """Foto que ainda não subiu: descartar uma mudança posterior, até a que tirava a foto, não apaga a única cópia."""
    _, t, _ = fazenda_pronta(p)
    p.route(FOTOS, lambda r: r.fulfill(status=400, json={"statusCode": "413", "message": "grande demais"}))
    anotar(p, "Sem sinal bom", t, "irrigacao")
    escolher_foto(p)
    salvar(p)
    ir(p, "/envio")
    ver(p, "1 foto esperando envio")
    r = linhas(p, "diario")[0]
    aceitar = recusar(p, "PATCH")
    ir(p, "/diario/" + r["id"])
    tocar(p, "Remover foto")
    salvar(p, descricao="Alterada")
    ir(p, "/envio")
    ver(p, "Passou do limite do seu plano.")
    p.unroute(FOTOS)
    tocar(p, "Descartar mudança")
    enviado(p)
    assert fotos_do_registro(p) == r["fotos"] and no_servidor(p, r["fotos"][0])
    # Sem internet, a foto colocada e tirada antes de subir não deixa nada para trás.
    aceitar()
    sem_internet(p)
    ir(p, "/diario/" + r["id"])
    escolher_foto(p)
    salvar(p)
    ir(p, "/diario/" + r["id"])
    p.get_by_role("button", name="Remover foto").last.click()
    salvar(p)
    com_internet(p)
    enviado(p)
    assert fotos_do_registro(p) == r["fotos"] and no_servidor(p, r["fotos"][0])


def TST_E2E_64(p):
    """Foto tirada sem internet e depois recuperada por um backup: o arquivo continua no servidor."""
    _, t, _ = fazenda_pronta(p)
    rid, foto = registro_com_foto(p, t)
    ir(p, "/perfil")
    with p.expect_download() as baixado:
        tocar(p, "Baixar backup")
    copia = json.loads(baixado.value.path().read_bytes())
    sem_internet(p)
    ir(p, "/diario/" + rid)
    tocar(p, "Remover foto")
    salvar(p, descricao="Editada")
    ir(p, "/perfil")
    p.get_by_label("Arquivo de backup").set_input_files(dict(name="copia.json", mimeType="application/json", buffer=json.dumps(copia).encode()))
    tocar(p, "Restaurar registros")
    ver(p, "Backup restaurado")
    com_internet(p)
    enviado(p)
    [r] = linhas(p, "diario")
    assert (r["descricao"], r["fotos"]) == ("Com foto", [foto]) and no_servidor(p, foto)
    ir(p, "/diario/" + rid)
    p.locator('form img[src^="blob:"]').first.evaluate("i => i.decode()")


def TST_E2E_65(p):
    """Salvar durante a leitura de uma foto não deixa passar um registro sem o anexo."""
    _, t, _ = fazenda_pronta(p)
    anotar(p, "Foto da irrigação", t, "irrigacao")
    # Segura apenas o início da decodificação. O navegador lê, reduz e grava o arquivo de verdade.
    p.evaluate("""() => {
      const abrir = window.createImageBitmap
      window.createImageBitmap = (...args) => new Promise(resolve => {
        window.lerImagem = () => resolve(abrir(...args))
      })
    }""")
    p.locator("input[multiple]").set_input_files(dict(name="folha.png", mimeType="image/png", buffer=p.screenshot()))
    p.wait_for_function("() => Boolean(window.lerImagem)")
    botao = p.locator('button[type="submit"]')
    assert botao.is_disabled(), "Salvar disponível antes de a foto ficar pronta"
    p.locator("form").evaluate("form => form.requestSubmit()")
    p.evaluate("lerImagem()")
    p.locator('form img[src^="blob:"]').wait_for()
    salvar(p)
    enviado(p)
    [registro] = linhas(p, "diario")
    [foto] = registro["fotos"]
    assert no_servidor(p, foto)


def TST_E2E_127(p):
    """Quando as fotos passam atrás de Salvar, o toque salva todas, inclusive na edição."""
    p.set_viewport_size(dict(width=375, height=700))
    _, t, _ = fazenda_pronta(p)
    anotar(p, "Chuva com seis fotos", t)
    imagem = p.screenshot()
    p.locator("input[multiple]").set_input_files([
        dict(name=f"chuva-{i}.png", mimeType="image/png", buffer=imagem) for i in range(6)
    ])
    remover = p.get_by_role("button", name="Remover foto")
    for edicao in (False, True):
        expect(remover).to_have_count(6)
        expect(p.locator('button[type="submit"]')).to_be_enabled()
        if edicao:
            tocar(p, "Ampliar foto 3 de 6")
            tocar(p, "Próxima foto")
            expect(p.get_by_role("dialog")).to_have_accessible_name("Foto 4 de 6")
            p.set_viewport_size(dict(width=320, height=568))
            p.evaluate("document.documentElement.style.fontSize = '200%'")
            assert p.get_by_role("dialog").evaluate("""d => [...d.querySelectorAll('button')].every(b => {
                const r = b.getBoundingClientRect()
                return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight
            })""")
            p.evaluate("document.documentElement.style.fontSize = ''")
            p.set_viewport_size(dict(width=375, height=700))
            tocar(p, "Fechar foto")
            expect(p.get_by_role("dialog")).to_have_count(0)
        # Reproduz o ponto onde o X da quinta miniatura coincide com a barra fixa.
        x, y = remover.nth(4).evaluate("""botao => {
            const salvar = document.querySelector('button[type=submit]')
            const centro = el => el.getBoundingClientRect().top + el.offsetHeight / 2
            scrollTo({top: 0, behavior: 'instant'})
            scrollBy({top: centro(botao) - centro(salvar), behavior: 'instant'})
            const x = botao.getBoundingClientRect().left + botao.offsetWidth / 2
            const y = centro(botao)
            const r = salvar.getBoundingClientRect()
            if (x < r.left || x > r.right || y < r.top || y > r.bottom) throw Error("Sem interseção")
            return [x, y]
        }""")
        p.touchscreen.tap(x, y)
        expect(p.get_by_role("link", name="Chuva com seis fotos")).to_be_visible(timeout=2500)
        enviado(p)
        assert len(fotos_do_registro(p)) == 6
        if not edicao:
            p.get_by_role("link", name="Chuva com seis fotos").click()


if __name__ == "__main__":
    executar(globals())

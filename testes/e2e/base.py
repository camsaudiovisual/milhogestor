"""Base dos testes de ponta a ponta: sobe o app com um banco vazio e abre um celular simulado.

Antes de rodar, gere o app: npx vite build --mode teste --outDir dist-local (ou outra pasta, em DIST)
Um arquivo:   python -X utf8 testes/e2e/offline.py [10 16 ...]
Todos juntos: python -X utf8 testes/e2e/rodar.py
"""
import os
import socket
import subprocess
import sys
import time
import traceback
from contextlib import contextmanager
from pathlib import Path
from queue import Queue
from threading import Thread
from uuid import uuid4

from playwright.sync_api import expect, sync_playwright

RAIZ = Path(__file__).resolve().parents[2]
DIST = Path(os.environ.get("DIST", RAIZ / "dist-local"))
CELULAR = dict(viewport=dict(width=390, height=844), is_mobile=True, has_touch=True)
CEPEA = "https://www.cepea.org.br/**"
CONAB = "https://raw.githubusercontent.com/camsaudiovisual/milhogestor/precos/milho-por-estado.json"
# Previsão do tempo e busca do município.
TEMPO = "https://api.open-meteo.com/**"
MUNICIPIOS = "https://geocoding-api.open-meteo.com/**"
COMPUTADOR = dict(viewport=dict(width=1280, height=800))
expect.set_options(timeout=6000)


# Servidor e aparelhos ---------------------------------------------------------------

@contextmanager
def servidor(app=DIST, script=RAIZ / "scripts/nuvem-local.mjs"):
    """Sobe o servidor da Cloudflare neste computador e entrega o endereço."""
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        porta = s.getsockname()[1]
    proc = subprocess.Popen(["node", script], stdout=subprocess.PIPE, encoding="utf8",
                            env=dict(os.environ, PORTA=str(porta), DIST=str(app)))
    impressas = Queue()
    Thread(target=lambda: [impressas.put(linha.strip()) for linha in proc.stdout], daemon=True).start()
    try:
        assert "MilhoGestor local" in impressas.get(timeout=60)
        yield f"http://localhost:{porta}"
    finally:
        proc.terminate()
        proc.wait()


def aparelho(p, **opcoes):
    """Outro aparelho, sem nada guardado, no mesmo servidor."""
    return abrir(p.context.browser, p.base, **opcoes)


def abrir(navegador, base, **opcoes):
    c = navegador.new_context(base_url=base, locale="pt-BR", timezone_id="America/Sao_Paulo", **(opcoes or CELULAR))
    c.set_default_timeout(6000)
    # Os testes não consultam os preços nem a previsão de verdade. Quem precisa deles responde no lugar.
    for preco in (CEPEA, CONAB, TEMPO, MUNICIPIOS):
        c.route(preco, lambda r: r.abort())
    p = c.new_page()
    # A pergunta da localização aparece no painel de toda conta nova. Quem testa a pergunta tira este atalho.
    p.pergunta = p.get_by_role("alertdialog", name="Usar sua localização na previsão do tempo?")
    p.add_locator_handler(p.pergunta, lambda d: d.get_by_role("button", name="Agora não").click())
    p.base = base
    p.falhas = []
    p.on("pageerror", lambda e: p.falhas.append(str(e)))
    return p


def executar(casos, **opcoes_servidor):
    """Roda os casos TST_E2E_NN do arquivo, cada um com um navegador limpo, ou só os números pedidos."""
    pedidos = sys.argv[1:]
    nomes = [n for n in casos if n.startswith("TST_E2E_") and (not pedidos or n.removeprefix("TST_E2E_") in pedidos)]
    falhas = []
    with servidor(**opcoes_servidor) as base, sync_playwright() as pw:
        # NAVEGADOR=webkit usa o motor do Safari. Os casos 18 e 46 medem recursos que só o Chrome mostra.
        navegador = getattr(pw, os.environ.get("NAVEGADOR", "chromium")).launch()
        for nome in nomes:
            inicio = time.monotonic()
            p = abrir(navegador, base)
            try:
                casos[nome](p)
                assert not p.falhas, p.falhas
                print(f"{nome.replace('_', '-')} ok {time.monotonic() - inicio:.1f} s", flush=True)
            except Exception:
                falhas.append(nome)
                print(f"{nome.replace('_', '-')} FALHOU", flush=True)
                traceback.print_exc(limit=-4, file=sys.stdout)
                for c in navegador.contexts:
                    for aba in c.pages:
                        print("   tela:", aba.url, " ".join(aba.locator("body").inner_text().split())[:700], flush=True)
            for c in navegador.contexts:
                c.close()
        navegador.close()
    sys.exit(1 if falhas or not nomes else 0)


# Navegação e formulários ------------------------------------------------------------

def ir(p, rota):
    """Troca de tela como o app faz, sem recarregar. Funciona sem internet."""
    p.evaluate("""r => {
      history.pushState({ interno: true }, '', (location.pathname.startsWith('/milhogestor/') ? '/milhogestor' : '') + r)
      dispatchEvent(new PopStateEvent('popstate'))
      scrollTo(0, 0)
    }""", rota)


def texto(p):
    return " ".join(p.locator("main").inner_text().split())


def ver(p, trecho):
    p.get_by_text(trecho).filter(visible=True).first.wait_for()


def tocar(p, nome):
    p.get_by_role("button", name=nome, exact=True).click()


def campo(p, nome):
    return p.locator("#campo-" + nome)


def preencher(p, /, **valores):
    for nome, valor in valores.items():
        c = campo(p, nome)
        tipo = c.evaluate("e => e.tagName")
        if tipo == "SELECT":
            c.select_option(valor)
        elif tipo in ("INPUT", "TEXTAREA"):
            c.fill(str(valor))
        else:
            c.get_by_text(valor, exact=True).click()


def salvar(p, /, **valores):
    """Preenche, salva e espera o formulário fechar."""
    preencher(p, **valores)
    antes = p.url
    p.get_by_role("button", name="Salvar", exact=True).click()
    p.wait_for_function("antes => location.href !== antes", arg=antes)


def recusado(p, nome_do_campo, /, **valores):
    """Preenche, tenta salvar e confere que o foco parou no campo com erro. Devolve a mensagem."""
    preencher(p, **valores)
    p.locator("button[type=submit]").press("Enter")
    erro = p.locator(f"#campo-{nome_do_campo}-erro")
    erro.wait_for()
    assert p.evaluate("document.activeElement.closest('[id^=campo-]')?.id") == "campo-" + nome_do_campo
    return erro.inner_text()


# Conta ------------------------------------------------------------------------------

def novo_email():
    return f"produtor.{uuid4().hex[:12]}@exemplo.com"


def pelo_google(p, email, acao="Continuar", nome="Maria do Teste"):
    """Entra pela tela que faz o papel do Google. Na primeira vez, a conta é criada."""
    tocar(p, "Continuar com o Google")
    p.get_by_role("heading", name="Google de teste").wait_for()
    p.get_by_label("Nome").fill(nome)
    p.get_by_label("E-mail").fill(email)
    tocar(p, acao)


def aceitar(p):
    ver(p, "Falta só o seu aceite")
    p.get_by_role("checkbox").click()
    tocar(p, "Continuar")
    enviado(p)


def cadastrar(p, email=None, nome="Lia do Vale"):
    p.email = email or novo_email()
    p.goto("/")
    pelo_google(p, p.email, nome=nome)
    aceitar(p)
    return sessao(p)


def entrar(p, email, abrir_tela=True):
    if abrir_tela:
        p.goto("/")
    pelo_google(p, email)


def na_entrada(p):
    p.get_by_role("button", name="Continuar com o Google", exact=True).wait_for()


def sair(p):
    p.goto("/mais")
    enviado(p)
    tocar(p, "Sair da conta")
    na_entrada(p)


def sessao(p):
    return p.evaluate("JSON.parse(localStorage[Object.keys(localStorage).find(k => /^sb-.*-auth-token$/.test(k))] ?? null)")


# Servidor visto por fora do app -------------------------------------------------------

def enviado(p):
    """Espera o topo da tela dizer que não falta enviar nem receber nada."""
    p.locator('header a[href$="/envio"][aria-label="Tudo enviado"]').wait_for(timeout=40_000)


def api(p, tabela, metodo="GET", dados=None, conta=None):
    token = (conta or sessao(p))["access_token"]
    return p.request.fetch(f"{p.base}/rest/v1/{tabela}", method=metodo, data=dados, headers={"Authorization": "Bearer " + token})


def linhas(p, tabela, conta=None):
    r = api(p, tabela, conta=conta)
    assert r.ok, (r.status, r.text())
    return r.json()


def gravar(p, tabela, /, **dados):
    """Grava direto no servidor, como se viesse de outro aparelho. Devolve o id."""
    dados.setdefault("id", str(uuid4()))
    r = api(p, tabela, "POST", dados)
    assert r.ok, (tabela, r.status, r.text())
    return dados["id"]


def fazenda_pronta(p, plantio=False):
    """Conta nova com fazenda, talhão e safra, e talvez um plantio, já no aparelho."""
    cadastrar(p)
    f = gravar(p, "fazendas", nome="Boa Lua", municipio="Vale", uf="CE", area_total_ha=10)
    t = gravar(p, "talhoes", nome="Sul", fazenda_id=f, area_ha=8)
    s = gravar(p, "safras", epoca="verao", ano_agricola="2025/2026")
    if plantio:
        gravar(p, "plantios", safra_id=s, talhao_id=t, area_plantada_ha=6, data_plantio="2025-10-10", cultivar="Amarelo")
    p.reload()
    enviado(p)
    return f, t, s

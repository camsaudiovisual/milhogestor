"""Testes do pacote web do APK. Rode npm run android:web antes de executar este arquivo."""
from datetime import date, timedelta

from base import CEPEA, CONAB, MUNICIPIOS, RAIZ, TEMPO, campo, executar, expect, ir, salvar, tocar, ver
from offline import escolher_foto


def inicio(p, exemplo):
    p.goto("/")
    tocar(p, "Explorar fazenda de exemplo" if exemplo else "Meus registros")
    ver(p, "Fazenda Santa Rita" if exemplo else "Cadastre a fazenda")


def trocar(p):
    ir(p, "/mais")
    tocar(p, "Trocar de perfil")
    ver(p, "Explorar fazenda de exemplo")


def guardados(p):
    return p.evaluate("""async () => {
      const id = JSON.parse(localStorage.getItem("milhogestor-usuario")).id
      const ler = req => new Promise((ok, erro) => {
        req.onsuccess = () => ok(req.result)
        req.onerror = () => erro(req.error)
      })
      const db = await ler(indexedDB.open("milhogestor-" + id))
      const tx = db.transaction(["diario", "pendentes", "fotos"])
      const [lista, fila, fotos] = await Promise.all(["diario", "pendentes", "fotos"].map(t => ler(tx.objectStore(t).getAll())))
      db.close()
      return { lista, fila, fotos: fotos.map(f => [f.situacao, f.blob.byteLength]) }
    }""")


def TST_E2E_90(p):
    """A fazenda fictícia, o perfil pessoal e a exclusão de um perfil ficam isolados."""
    consultadas = []
    p.on("request", lambda r: consultadas.append(r.url))
    inicio(p, True)
    assert len(guardados(p)["lista"]) == 9
    trocar(p)
    tocar(p, "Meus registros")
    ver(p, "Cadastre a fazenda")
    assert guardados(p) == dict(lista=[], fila=[], fotos=[])
    ir(p, "/fazendas/nova")
    salvar(p, nome="Minha fazenda", municipio="Ipu", uf="CE", area_total_ha=50)
    p.reload()
    ver(p, "Minha fazenda")
    trocar(p)
    tocar(p, "Explorar fazenda de exemplo")
    ver(p, "Fazenda Santa Rita")
    ir(p, "/perfil")
    tocar(p, "Apagar este perfil")
    p.locator("#confirmar-exclusao").fill("EXCLUIR")
    tocar(p, "Apagar perfil")
    ver(p, "Por onde quer começar?")
    tocar(p, "Meus registros")
    ir(p, "/fazendas")
    ver(p, "Minha fazenda")
    assert all(url.startswith((p.base + "/", CEPEA.rstrip("*"), CONAB, TEMPO.rstrip("*"), MUNICIPIOS.rstrip("*"))) and not any(t in url for t in ("/auth/", "/rest/", "/storage/", "/sw.js")) for url in consultadas), consultadas
    assert not p.context.service_workers


def TST_E2E_91(p):
    """A foto local sobrevive a reinício e sai do aparelho quando removida, sem fila de sincronização."""
    inicio(p, True)
    p.context.set_offline(True)
    ir(p, "/diario")
    ir(p, "/diario/novo?tipo=chuva")
    escolher_foto(p)
    salvar(p, descricao="Depois da chuva", quantidade=37)
    dados = guardados(p)
    [registro] = [r for r in dados["lista"] if r["descricao"] == "Depois da chuva"]
    assert not dados["fila"] and len(registro["fotos"]) == 1
    assert dados["fotos"][0][0] == "local" and dados["fotos"][0][1] > 0
    p.context.set_offline(False)
    p.reload()
    ver(p, "Depois da chuva")
    ir(p, "/diario/" + registro["id"])
    expect(p.locator('form img[src^="blob:"]')).to_have_count(1)
    tocar(p, "Remover foto")
    salvar(p)
    dados = guardados(p)
    assert not dados["fila"] and not dados["fotos"]
    ir(p, "/envio")
    ver(p, "Verificar atualização")


def TST_E2E_97(p):
    """O backup local contém a fazenda. Apagar o perfil em uma aba fecha o mesmo perfil na outra."""
    p.add_init_script(PONTE + """
    MilhoGestor.salvar = (nome, base64) => {
      const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0))
      window.backup = [nome, JSON.parse(new TextDecoder().decode(bytes))]
      avisar('milho-arquivo', 'ok')
    }""")
    inicio(p, False)
    p.context.set_offline(True)
    ir(p, "/fazendas/nova")
    salvar(p, nome="Do aparelho", municipio="Ipu", uf="CE", area_total_ha=50)
    assert not guardados(p)["fila"]
    p.context.set_offline(False)
    p.reload()
    ver(p, "Do aparelho")
    ir(p, "/perfil")
    tocar(p, "Baixar backup")
    ver(p, "Backup baixado")
    nome, copia = p.evaluate("window.backup")
    assert nome.endswith(".json") and copia["formato"] == "milhogestor-backup-1"
    assert [f["nome"] for f in copia["dados"]["fazendas"]] == ["Do aparelho"]
    outra = p.context.new_page()
    outra.goto(p.base + "/")
    ver(outra, "Do aparelho")
    ir(p, "/perfil")
    tocar(p, "Apagar este perfil")
    p.locator("#confirmar-exclusao").fill("EXCLUIR")
    tocar(p, "Apagar perfil")
    ver(p, "Explorar fazenda de exemplo")
    ver(outra, "Explorar fazenda de exemplo")


def TST_E2E_98(p):
    """Com fazendas em mais de um estado, o app oferece os preços recentes e a pessoa escolhe."""
    dia = date.today() - timedelta(days=5)
    semana = dict(de=str(dia - timedelta(days=4)), ate=str(dia))
    precos = dict(CE=dict(semana, kg=1.17), MT=dict(semana, kg=0.72), PA=dict(de="2026-01-05", ate="2026-01-09", kg=2))
    p.context.route(CONAB, lambda r: r.fulfill(json=precos, headers={"access-control-allow-origin": "*"}))
    inicio(p, False)
    p.wait_for_function("() => localStorage['milhogestor-conab']")
    for nome, uf in (("Do Ceará", "CE"), ("Do Mato Grosso", "MT"), ("Do Pará", "PA")):
        ir(p, "/fazendas/nova")
        salvar(p, nome=nome, municipio="Centro", uf=uf, area_total_ha=10)
    ir(p, "/safras/nova")
    usar = p.get_by_role("button", name="Usar ")
    expect(campo(p, "preco_saca_previsto")).to_have_value("")
    expect(usar).to_have_text(["Usar R$\xa070,20, Conab em CE", "Usar R$\xa043,20, Conab em MT"])
    usar.last.click()
    expect(campo(p, "preco_saca_previsto")).to_have_value("43,20")


def TST_E2E_92(p):
    """Uma preferência corrompida não bloqueia a abertura nem apaga a lavoura."""
    inicio(p, False)
    ir(p, "/fazendas/nova")
    salvar(p, nome="Fazenda dos Ipês", municipio="Ipu", uf="CE", area_total_ha=30)
    p.evaluate("""() => {
      localStorage.setItem("milhogestor-recorte", "{")
      localStorage.setItem("milhogestor-usuario", "{")
    }""")
    p.reload()
    tocar(p, "Meus registros")
    ver(p, "Fazenda dos Ipês")
    p.evaluate("""localStorage.setItem("milhogestor-usuario", '{"id":"inexistente"}')""")
    p.reload()
    ver(p, "Por onde quer começar?")
    tocar(p, "Meus registros")
    ver(p, "Fazenda dos Ipês")


PONTE = """window.listas = JSON.parse(sessionStorage.listas ?? '[]')
const avisar = (nome, detail) => setTimeout(() => dispatchEvent(new CustomEvent(nome, { detail })), 30)
window.MilhoGestor = {
  versao: () => '0.1.0', verificar() {}, sessaoAtualizacao(token) { window.atualizacaoAutenticada = !!token }, salvar() {}, tema() {}, ocupado() {}, retorno: () => '',
  avisos(json) { listas.push(json); sessionStorage.listas = JSON.stringify(listas) },
  limparHistorico() { this.avisos('') },
  pedirAvisos() { avisar('milho-avisos', window.liberado ? 'ok' : 'negado') },
  ouvir() { avisar('milho-fala', window.fala) },
}"""


def TST_E2E_124(p):
    """Avisos ligam só com a permissão do Android, seguem os registros e somem ao trocar de perfil. A voz usa a ponte."""
    p.add_init_script(PONTE)
    inicio(p, False)
    ir(p, "/fazendas/nova")
    salvar(p, nome="Minha", municipio="Ipu", uf="CE", area_total_ha=50)
    ir(p, "/talhoes/novo")
    salvar(p, nome="Sul", area_ha=8)
    ultima = lambda: p.evaluate("listas.at(-1)")
    ir(p, "/mais")
    tocar(p, "Ligar avisos")
    ver(p, "O Android não liberou os avisos.")
    assert ultima() == ""
    p.evaluate("window.liberado = true")
    tocar(p, "Ligar avisos")
    ver(p, "Desligar avisos")
    assert ultima() == "[]"
    ir(p, "/registrar")
    p.evaluate("window.fala = { texto: 'amanhã vou passar herbicida no talhão Sul' }")
    tocar(p, "Registrar por voz")
    salvar(p)
    p.wait_for_timeout(200)
    [aviso] = p.evaluate("JSON.parse(listas.at(-1))")
    assert aviso["titulo"] == "Para hoje" and "herbicida" in aviso["texto"] and "Sul" in aviso["texto"], aviso
    ir(p, "/registrar")
    p.evaluate("window.fala = { falha: 'indisponivel' }")
    tocar(p, "Registrar por voz")
    ver(p, "O reconhecimento de voz não está disponível.")
    p.evaluate("window.fala = { falha: 'permissao' }")
    tocar(p, "Registrar por voz")
    ver(p, "O Android bloqueou o ditado.")
    ir(p, "/diario/novo?tipo=tratos")
    campo = p.locator("#campo-observacoes")
    campo.fill("Primeira anotação.")
    p.evaluate("window.fala = { texto: 'Segunda anotação.' }")
    tocar(p, "Ditar observações")
    expect(campo).to_have_value("Primeira anotação. Segunda anotação.")
    expect(campo).to_be_focused()
    tocar(p, "Voltar")
    trocar(p)
    assert ultima() == ""
    tocar(p, "Explorar fazenda de exemplo")
    ver(p, "Fazenda Santa Rita")
    assert ultima() == ""
    trocar(p)
    tocar(p, "Meus registros")
    ver(p, "Minha")
    assert "herbicida" in ultima()


def TST_E2E_130(p):
    """Salvar o PDF no Android deixa Compartilhar PDF livre para o próximo toque."""
    p.add_init_script(PONTE + """
    window.pdfs = []
    addEventListener('milho-arquivo', e => {
      document.body.dataset.pdf = pdfs.length + '-' + e.detail
    })
    MilhoGestor.salvar = (nome, base64, compartilhar) => {
      pdfs.push([nome, atob(base64.slice(0, 8)).startsWith('%PDF-'), compartilhar])
      avisar('milho-arquivo', window.cancelar ? 'cancelado' : 'ok')
    }""")
    inicio(p, True)
    ir(p, "/relatorios")
    baixar = p.get_by_role("button", name="Baixar PDF")
    enviar = p.get_by_role("button", name="Compartilhar PDF")
    # A posição em que o aviso de download cobria o botão acima do menu inferior.
    enviar.evaluate("""b => window.scrollBy({
      top: b.getBoundingClientRect().bottom - innerHeight + 120, behavior: 'instant'
    })""")
    baixar.click()
    salvo = p.get_by_role("status").filter(has_text="PDF salvo na pasta escolhida.")
    expect(salvo).to_be_visible()
    enviar.click(timeout=1200)
    expect(p.locator("body")).to_have_attribute("data-pdf", "2-ok")
    primeiro, segundo = p.evaluate("pdfs")
    assert primeiro[0].endswith(".pdf") and primeiro[1:] == [True, False]
    assert segundo == [primeiro[0], True, True]
    p.evaluate("window.cancelar = true")
    baixar.click()
    expect(p.locator("body")).to_have_attribute("data-pdf", "3-cancelado")
    expect(salvo).to_have_count(0)
    p.evaluate("window.cancelar = false")
    baixar.click()
    expect(salvo).to_be_visible()
    p.get_by_role("combobox", name="Relatório").select_option(index=1)
    expect(salvo).to_have_count(0)


if __name__ == "__main__":
    executar(globals(), app=RAIZ / "dist-android")

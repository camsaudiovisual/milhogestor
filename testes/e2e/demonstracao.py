"""Site de demonstração, sem conta, na subpasta do GitHub Pages. Rode npm run demonstracao antes de executar este arquivo."""
from datetime import date, timedelta

from android import guardados, trocar
from base import CEPEA, CONAB, RAIZ, campo, executar, expect, ir, salvar, tocar, ver


def TST_E2E_96(p):
    """Abre na subpasta, funciona sem internet, guarda os registros no navegador e não chama nenhum servidor de contas."""
    consultadas = []
    p.on("request", lambda r: consultadas.append(r.url))
    p.goto("/milhogestor/")
    p.locator('img[src="/milhogestor/fotos/colheitadeira.webp"]').evaluate("i => i.decode()")
    p.evaluate("navigator.serviceWorker.ready.then(() => 1)")
    tocar(p, "Explorar fazenda de exemplo")
    ver(p, "Fazenda Santa Rita")
    p.locator('a[href="/milhogestor/mais"]').click()
    p.wait_for_url("**/milhogestor/mais")
    tocar(p, "Trocar de perfil")
    tocar(p, "Meus registros")
    p.reload()
    ver(p, "Cadastre a fazenda")
    p.context.set_offline(True)
    ir(p, "/fazendas/nova")
    p.reload()
    salvar(p, nome="Do navegador", municipio="Ipu", uf="CE", area_total_ha=50)
    p.reload()
    ver(p, "Do navegador")
    assert not guardados(p)["fila"]
    ir(p, "/envio")
    ver(p, "Limpar os dados dele apaga tudo.")
    expect(p.get_by_role("button", name="Verificar atualização")).to_have_count(0)
    ir(p, "/perfil")
    with p.expect_download():
        tocar(p, "Baixar backup")
    trocar(p)
    tocar(p, "Explorar fazenda de exemplo")
    ir(p, "/relatorios")
    with p.expect_download() as pdf:
        tocar(p, "Baixar PDF")
    assert pdf.value.path().read_bytes().startswith(b"%PDF")
    p.context.set_offline(False)
    p.goto("/milhogestor/privacidade")
    ver(p, "O GitHub hospeda este site.")
    assert all(url.startswith((p.base + "/milhogestor/", "blob:", CEPEA.rstrip("*"), CONAB)) for url in consultadas), consultadas


def TST_E2E_97(p):
    """Apagar o perfil em uma aba fecha o mesmo perfil na outra."""
    p.goto("/milhogestor/")
    tocar(p, "Meus registros")
    ver(p, "Cadastre a fazenda")
    outra = p.context.new_page()
    outra.goto(p.base + "/milhogestor/")
    ver(outra, "Cadastre a fazenda")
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
    p.goto("/milhogestor/")
    tocar(p, "Meus registros")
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


if __name__ == "__main__":
    executar(globals(), app=RAIZ / "dist-demonstracao")

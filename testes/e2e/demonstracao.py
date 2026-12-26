"""Site de demonstração, sem conta, na subpasta do GitHub Pages. Rode npm run demonstracao antes de executar este arquivo."""
from android import guardados, trocar
from base import CEPEA, RAIZ, executar, expect, ir, salvar, tocar, ver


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
    assert all(url.startswith((p.base + "/milhogestor/", "blob:", CEPEA.rstrip("*"))) for url in consultadas), consultadas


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


if __name__ == "__main__":
    executar(globals(), app=RAIZ / "dist-demonstracao")

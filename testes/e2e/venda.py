"""Rodar com DIST apontando para a compilação comercial de teste, preço de 2990 centavos."""
import hmac
import sys
import time
from pathlib import Path
from urllib.parse import urlparse
from base import DIST, abrir, api, cadastrar, enviado, ir, servidor, sync_playwright, ver


def testar_pausa():
    with servidor(DIST) as url, sync_playwright() as pw:
        navegador = pw.chromium.launch()
        try:
            p = abrir(navegador, url, viewport=dict(width=375, height=812))
            externas = []
            p.on("request", lambda r: externas.append(r.url) if "mercadopago" in r.url else None)
            p.goto("/")
            p.get_by_role("button", name="Continuar com o Google", exact=True).wait_for()
            assert not p.locator('#planos, a[href="#planos"], a[href*=".apk"], a[href*="/releases"]').count()
            conta = cadastrar(p)
            enviado(p)
            ir(p, "/plano?retorno=1&status=approved")
            ver(p, "Novas compras estão pausadas")
            assert "29,90" not in p.locator("body").inner_text()
            assert not p.get_by_role("button", name="Ir para o pagamento").count()
            assert not p.get_by_role("button", name="Baixar para Android").count()
            r = api(p, "rpc/comprar_produtor", "POST", {"conta": conta["user"]["id"], "termos": "2026-12-29", "centavos": 2990})
            assert r.status == 404 and r.json()["code"] == "vendas_fechadas", (r.status, r.text())
            for rota in ["versao", "download"]:
                assert p.request.get(url + "/android/" + rota).status == 401
                r = p.request.get(url + "/android/" + rota, headers={"Authorization": "Bearer " + conta["access_token"]})
                assert r.status == 403
            assert not externas and not p.falhas, (externas, p.falhas)
            print("OK: vendas pausadas no site e no servidor, sem preço, checkout ou APK público")
        finally:
            navegador.close()


def testar():
    with servidor(DIST, Path(__file__).with_name("venda-local.mjs")) as url, sync_playwright() as pw:
        navegador = pw.chromium.launch()
        try:
            p = abrir(navegador, url, viewport=dict(width=375, height=812))
            externas = []
            p.on("request", lambda r: externas.append(r.url) if urlparse(r.url).hostname not in ("localhost", None) else None)
            p.route("https://sandbox.mercadopago.com.br/**", lambda r: r.fulfill(body="Checkout de teste", content_type="text/plain"))
            p.goto("/")
            assert not p.get_by_role("link", name="Baixar app para Android").count()
            p.locator('a[href="#planos"]:visible').first.click()
            ver(p, "Quantos talhões")
            assert "29,90" in p.locator("#planos").inner_text()
            p.locator("#planos a[href='/termos']").click()
            ver(p, "Desistência e suporte")
            p.locator("a[href='/excluir-conta']").click()
            ver(p, "Sem acesso ao app")
            assert p.locator("a[href^='mailto:']").count() == 1
            p.locator("a[href='/privacidade']").click()
            ver(p, "Quem responde pelos seus dados")
            conta = cadastrar(p)
            headers = {"Authorization": "Bearer " + conta["access_token"]}
            assert p.request.get(url + "/android/download").status == 401
            assert p.request.get(url + "/android/download", headers=headers).status == 403
            ir(p, "/plano?retorno=1&status=approved")
            ver(p, "Evite pagar de novo")
            assert "Plano Básico" in p.locator("body").inner_text()
            p.get_by_role("button", name="Atualizar dados").click()
            assert not p.get_by_role("button", name="Ir para o pagamento", exact=False).count(), "Pagamento duplicado disponível no retorno"
            p.get_by_role("button", name="Não concluí a compra").click()
            p.get_by_role("button", name="Ir para o pagamento", exact=False).click()
            p.wait_for_url("https://sandbox.mercadopago.com.br/checkout/**")
            assert "?teste=" in p.url and len(externas) == 1, externas
            p.goto("/plano?retorno=1&collection_status=approved")
            ver(p, "Evite pagar de novo")
            assert not p.get_by_role("button", name="Baixar para Android").count()
            assert p.request.get(url + "/android/download?status=approved", headers=headers).status == 403
            ts = int(time.time())
            assinatura = hmac.digest(b"teste", f"id:123;request-id:local;ts:{ts};".encode(), "sha256").hex()
            r = p.request.post(url + "/pagamentos/mp?type=payment&data.id=123",
                               headers={"x-request-id": "local", "x-signature": f"ts={ts},v1={assinatura}"})
            assert r.status == 200, r.status
            p.get_by_role("button", name="Atualizar dados").click()
            ver(p, "Plano Produtor ativo")
            ver(p, "Aplicativo Android")
            with p.expect_download() as baixado:
                p.get_by_role("button", name="Baixar para Android").click()
            assert baixado.value.suggested_filename == "MilhoGestor.apk"
            assert baixado.value.path().read_bytes() == b"APK de ensaio local"
            versao = p.request.get(url + "/android/versao", headers=headers)
            assert versao.status == 200 and versao.json() == {"versao": "0.1.29", "tamanho": len(b"APK de ensaio local")}
            assert p.request.post(url + "/auth/v1/logout?scope=local", headers=headers).status == 204
            assert p.request.get(url + "/android/download", headers=headers).status == 401
            assert p.request.get(url + "/android/versao", headers=headers).status == 401
            ver(p, "Pagamentos")
            ver(p, "Referência do pedido")
            assert not p.get_by_role("button", name="Ir para o pagamento", exact=False).count()
            assert not p.falhas, p.falhas
            print("OK: oferta, termos, exclusão, privacidade, cadastro, retorno, pagamento simulado e liberação do plano")
        finally:
            navegador.close()


if __name__ == "__main__":
    testar_pausa() if "--pausada" in sys.argv else testar()

"""Conta descartável, com o Worker e o cliente reais no servidor de testes."""
import base64
import hashlib
import hmac
import time
from base import cadastrar, enviado, executar, ir, pelo_google, sair, sessao, tocar, ver


def codigo(chave, passo=0):
    contador = (int(time.time() / 30) + passo).to_bytes(8, "big")
    assinatura = hmac.new(base64.b32decode(chave), contador, hashlib.sha1).digest()
    posicao = assinatura[-1] & 15
    return f"{(int.from_bytes(assinatura[posicao:posicao + 4], 'big') & 0x7fffffff) % 1000000:06d}"


def TST_E2E_MFA(p):
    cadastrar(p)
    ir(p, "/perfil")
    tocar(p, "Verificação em duas etapas")
    tocar(p, "Configurar")
    dialogo = p.get_by_role("alertdialog", name="Verificação em duas etapas")
    dialogo.locator("code").first.wait_for()
    segredo, reserva = dialogo.locator("code").all_inner_texts()
    for largura in (375, 768, 1280, 1920):
        p.set_viewport_size({"width": largura, "height": 812})
        assert dialogo.evaluate("d => d.scrollWidth <= d.clientWidth + 1")
    p.set_viewport_size({"width": 375, "height": 812})
    dialogo.get_by_role("checkbox", name="Guardei o código de recuperação").check()
    dialogo.get_by_label("Código de 6 dígitos").fill(codigo(segredo))
    assert dialogo.get_by_role("button", name="Ativar", exact=True).is_disabled()
    dialogo.get_by_role("checkbox", name="Entendi que").check()
    tocar(p, "Ativar")
    ver(p, "Verificação ativada")
    tocar(p, "Fechar")
    sair(p)
    pelo_google(p, p.email)
    ver(p, "Confirme sua entrada")
    assert not sessao(p)
    p.get_by_label("Código de 6 dígitos").fill(codigo(segredo, 1))
    tocar(p, "Confirmar entrada")
    enviado(p)
    assert sessao(p)["user"]["email"] == p.email
    sair(p)
    pelo_google(p, p.email)
    ver(p, "Confirme sua entrada")
    assert not sessao(p)
    tocar(p, "Usar código de recuperação")
    p.get_by_label("Código de recuperação", exact=True).fill(reserva)
    tocar(p, "Confirmar entrada")
    enviado(p)
    assert sessao(p)["user"]["email"] == p.email
    ir(p, "/perfil")
    tocar(p, "Verificação em duas etapas")
    ver(p, "Configurar")


if __name__ == "__main__":
    executar(globals())

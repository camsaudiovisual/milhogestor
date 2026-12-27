"""Fazenda de exemplo, com uma safra colhida e outra em andamento.

Para ver o app cheio, deixe "npm run local" aberto e rode em outro terminal:
python -X utf8 testes/e2e/amostra.py http://localhost:4173
Isso cria a conta produtor@exemplo.com, que some quando o servidor para. Para abri-la, digite esse e-mail no Google de teste.
"""
import json
import sys
from pathlib import Path
from uuid import uuid4

from base import abrir, cadastrar, enviado, gravar, sync_playwright

EMAIL = "produtor@exemplo.com"


def linhas_de_exemplo():
    """Use a mesma fazenda fictícia do APK, com novos IDs em cada conta de teste."""
    exemplo = Path(__file__).resolve().parents[2] / "src/dados/exemplo.json"
    tabelas = json.loads(exemplo.read_text(encoding="utf8"))
    ids = {linha["id"]: str(uuid4()) for linhas in tabelas.values() for linha in linhas}
    for tabela, linhas in tabelas.items():
        for linha in linhas:
            yield tabela, {k: ids.get(v, v) if k == "id" or k.endswith("_id") else v for k, v in linha.items()}


def criar(p):
    """Grava a fazenda de exemplo na conta que está aberta. Devolve o último id de cada tabela."""
    ids = {tabela: gravar(p, tabela, **linha) for tabela, linha in linhas_de_exemplo()}
    p.reload()
    enviado(p)
    return ids


if __name__ == "__main__":
    with sync_playwright() as pw:
        navegador = pw.chromium.launch()
        p = abrir(navegador, sys.argv[1].rstrip("/"))
        cadastrar(p, EMAIL, "João Batista")
        criar(p)
        navegador.close()
    print(f"Pronto. No Google de teste, entre com {EMAIL}.")

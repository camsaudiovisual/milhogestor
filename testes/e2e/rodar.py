"""Roda todos os testes de ponta a ponta, um processo por arquivo: python -X utf8 testes/e2e/rodar.py"""
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

inicio = time.monotonic()
# Os mais demorados primeiro, para nenhum sobrar sozinho no fim.
arquivos = [Path(__file__).with_name(n + ".py") for n in ("telas", "formularios", "pedidos", "offline", "concorrencia", "contas", "visual", "relatorios", "fotos", "safra", "fluxo", "tempo", "google", "produto", "atualizacao")]


def rodar(arquivo):
    return subprocess.run([sys.executable, "-X", "utf8", arquivo], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, encoding="utf8")


certos = falhas = 0
# Com os 15 navegadores de uma vez, a máquina não dá conta e testes certos estouram o limite de 6 s.
with ThreadPoolExecutor(8) as fila:
    for processo in fila.map(rodar, arquivos):
        saida = processo.stdout
        print(saida, end="", flush=True)
        certos += saida.count(" ok ")
        # Arquivo que nem chegou a rodar também é falha.
        falhas += saida.count(" FALHOU") or int(processo.returncode != 0)
print(f"\n{certos} certos, {falhas} com falha, em {time.monotonic() - inicio:.0f} s")
sys.exit(1 if falhas else 0)

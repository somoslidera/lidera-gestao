"""Lê a saída do tools/smoke/rodar.mjs e imprime um smoke que falhou por linha.

Formato da última linha do rodar.mjs:
  smokes=N falharam=M -> a.mjs, b.mjs (+ conferência de demo: K)
A conferência de demo vira o item "conferencia-de-demo".
Sem a linha final (o build caiu, por exemplo), imprime "rodar-sem-resultado".
"""
import re
import sys


def falhas(texto):
    linhas = [l for l in texto.splitlines() if l.startswith("smokes=")]
    if not linhas:
        return ["rodar-sem-resultado"]
    ult = linhas[-1]
    itens = []
    m = re.search(r"->\s*([^()]+)", ult)
    if m:
        itens += [x.strip().removesuffix(".mjs") for x in m.group(1).split(",") if x.strip()]
    if "conferência de demo" in ult:
        itens.append("conferencia-de-demo")
    return sorted(set(itens))


if __name__ == "__main__":
    with open(sys.argv[1], encoding="utf-8", errors="replace") as f:
        print("\n".join(falhas(f.read())))

"""Quais smokes o job entregar roda na branch do agente (#410).

A suíte inteira leva ~55 min num runner só; ela fica com o smokes.yml, que o entregar dispara na branch do PR
(4 partes em paralelo). Aqui roda só o que a mudança toca:
  - os smokes que o PR criou ou alterou em tools/smoke/;
  - os smokes que importam um ajudante (tools/smoke/_*.mjs) que o PR alterou;
  - os smokes que o agente declarou em resultado.json ("smokes"), os mesmos que ele rodou;
  - as SENTINELAS: rápidas e largas (todas as rotas abrem, abas presas no topo em toda tela).
Nome declarado que não existe ou não tem cara de nome de smoke é ignorado (o rodar.mjs sairia com código 2).
"""
import os
import re

SENTINELAS = ("rotas", "abas-fixas")
PASTA = "tools/smoke"
NOME = re.compile(r"^[a-z0-9][a-z0-9-]*$")
IMPORTA = re.compile(r"""(?:from\s+|import\s*\(\s*)["']\./(_[\w-]+)\.mjs["']""")


def _nome_na_pasta(caminho):
    """'tools/smoke/x.mjs' -> 'x'; qualquer outra coisa (subpasta, outro tipo) -> None."""
    pasta, arq = os.path.split(caminho)
    if pasta != PASTA or not arq.endswith(".mjs"):
        return None
    return arq[: -len(".mjs")]


def selecionar(mudados, declarados, existentes, helpers):
    """mudados: caminhos do diff; declarados: o campo "smokes" do resultado.json (qualquer coisa);
    existentes: nomes dos smokes na branch; helpers: {smoke: {ajudantes que ele importa}}."""
    sel = set(SENTINELAS)
    ajudantes = set()
    for caminho in mudados:
        nome = _nome_na_pasta(caminho)
        if not nome:
            continue
        if nome.startswith("_"):
            ajudantes.add(nome)
        else:
            sel.add(nome)
    if ajudantes:
        sel |= {s for s, usa in helpers.items() if usa & ajudantes}
    if isinstance(declarados, list):
        for d in declarados:
            if isinstance(d, str):
                d = d.strip().removesuffix(".mjs")
                if NOME.match(d):
                    sel.add(d)
    return sorted(s for s in sel if s in existentes)


def ler_pasta(pasta=PASTA):
    """Devolve (nomes dos smokes, {smoke: ajudantes importados}), com as mesmas regras do rodar.mjs:
    todo *.mjs da pasta, menos _*.mjs e o próprio rodar.mjs."""
    existentes, helpers = set(), {}
    for arq in sorted(os.listdir(pasta)):
        if not arq.endswith(".mjs") or arq.startswith("_") or arq == "rodar.mjs":
            continue
        nome = arq[: -len(".mjs")]
        existentes.add(nome)
        with open(os.path.join(pasta, arq), encoding="utf-8", errors="replace") as f:
            helpers[nome] = set(IMPORTA.findall(f.read()))
    return existentes, helpers

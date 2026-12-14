#!/usr/bin/env python3
"""Gera o MAPA.md: onde fica cada função do Flow depois do corte em src/ (#201).

Uso:
    python3 tools/mapa.py              # corta o index.html (sem gravar src/) e grava MAPA.md
    python3 tools/mapa.py --conferir   # falha se o MAPA.md não for o que o index.html de hoje gera

O mapa lista, por módulo e por arquivo de src/, com a linha dentro do arquivo:
  - os banners de seção (`/* ===== … */` na coluna 0);
  - as funções de nível superior (`function`, `async function` e `const nome=(…)=>`);
  - as constantes de nível superior em maiúsculas (`const NOME=`);
  - os textos fixos de src/dados/, só pelo nome (o conteúdo nunca entra no mapa).

"Nível superior" é a coluna 0 do arquivo: é a convenção do index.html (o código de dentro das
funções é indentado). Uma linha na coluna 0 dentro de um corpo de função entraria no mapa; o
título dos banners sai sem as notas entre parênteses.

Toda linha de símbolos começa com o caminho do arquivo: buscar um nome no mapa já
devolve o arquivo e a linha. Nenhuma linha passa de MAX_LINHA caracteres.

O mapa não entra no index.html (montar.py ignora MAPA.md). Só usa a biblioteca padrão.
"""
from __future__ import annotations

import argparse
import os
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from cortar import BANNER, BANNER_INTERNO, ErroCorte, cortar, titulo_do_banner  # noqa: E402
from montar import INDICE  # noqa: E402

RAIZ = Path(__file__).resolve().parent.parent
MAX_LINHA = 300
MAX_TITULO = 90
REGENERAR = "python3 tools/mapa.py"

FUNCAO = re.compile(r"^(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)")
# `const|let|var nome=(…)=>`, `=x=>` e `=function(…)` / `=async function(…)`
SETA = re.compile(
    r"^(?:const|let|var) ([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?"
    r"(?:(?:\([^()]*\)|[A-Za-z_$][\w$]*)\s*=>|function\b)"
)
# nota entre parênteses no título do banner (data, pedido, caso de um cliente): fica fora do
# mapa, que é público, e o título encurta
NOTA = re.compile(r"\s*\([^()]*\)")
CONSTANTE = re.compile(r"^const ([A-Z][A-Z0-9_]*)\s*=")


def _modulo(nome: str) -> str | None:
    """Módulo da parte de src/ (None = parte sem símbolos, como head.html)."""
    if nome.startswith("js/"):
        return nome.split("/")[1]
    if nome.startswith("dados/"):
        return "dados"
    if nome.startswith("css/"):
        return "css"
    return None


def _simbolos(texto: str, so_banners: bool) -> tuple[list[tuple[int, str]], list[str]]:
    """(banners [(linha, título)], símbolos ["nome:linha"]) de uma parte."""
    banners, simbolos = [], []
    linhas = texto.split("\n")
    for i, l in enumerate(linhas):
        n = i + 1
        if BANNER.match(l) or (i == 0 and BANNER_INTERNO.match(l)):
            t = NOTA.sub("", titulo_do_banner(linhas, i)).strip(" ,:;·-")
            if len(t) > MAX_TITULO:
                t = t[: MAX_TITULO - 1].rstrip() + "…"
            banners.append((n, t))
            continue
        if so_banners:
            continue
        m = FUNCAO.match(l) or SETA.match(l) or CONSTANTE.match(l)
        if m:
            simbolos.append(f"{m.group(1)}:{n}")
    return banners, simbolos


def _embrulhar(prefixo: str, itens: list[str]) -> list[str]:
    """Junta os itens em linhas `prefixo item item …` de até MAX_LINHA caracteres."""
    saida, atual = [], prefixo
    for it in itens:
        if atual != prefixo and len(atual) + 1 + len(it) > MAX_LINHA:
            saida.append(atual)
            atual = prefixo
        atual += " " + it
    if atual != prefixo:
        saida.append(atual)
    return saida


def gerar_mapa(arquivos: list[tuple[str, bytes]]) -> str:
    """Texto do MAPA.md a partir das partes do corte [(nome em src/, bytes)]."""
    por_modulo: dict[str, list[str]] = {}
    total = 0
    for nome, dados in arquivos:
        mod = _modulo(nome)
        if mod is None or nome == INDICE:
            continue
        caminho = f"src/{nome}"
        banners, simbolos = _simbolos(dados.decode("utf-8"), so_banners=(mod == "css"))
        total += len(simbolos)
        linhas = por_modulo.setdefault(mod, [])
        linhas += [f"{caminho}:{n} ===== {t}" for n, t in banners]
        linhas += _embrulhar(f"{caminho}:", simbolos)

    cab = [
        "# MAPA do código do Flow",
        "",
        f"Gerado por `{REGENERAR}` a partir do corte do `index.html` em `src/` (#201). Não edite à mão.",
        "Cada linha começa com o arquivo em `src/`: `arquivo:N ===== TÍTULO` é um banner de seção na",
        "linha N; `arquivo: nome:N …` são as funções e constantes de nível superior e a linha de cada uma.",
        "Busque o nome aqui e abra só o trecho do arquivo. Enquanto o `src/` não é commitado, edite o",
        "`index.html` (a função fica no banner de mesmo título) e rode o comando acima antes do PR.",
        f"`src/dados/` (textos fixos) aparece só pelo nome. {total} símbolos.",
    ]
    corpo = []
    # módulos na ordem em que aparecem no app; css e dados no fim
    ordem = [m for m in por_modulo if m not in ("css", "dados")] + [m for m in ("dados", "css") if m in por_modulo]
    for mod in ordem:
        corpo += ["", f"## {mod}", ""] + por_modulo[mod]
    return "\n".join(cab + corpo) + "\n"


def mapa_do_index(conteudo: bytes) -> str:
    return gerar_mapa(cortar(conteudo).arquivos)


def conferir(entrada: Path, saida: Path) -> str | None:
    """None se o MAPA.md está em dia com o index.html; senão, a mensagem de erro."""
    esperado = mapa_do_index(entrada.read_bytes())
    if not saida.is_file():
        return f"não achei {saida.name}. Gere com: {REGENERAR}"
    if saida.read_bytes() != esperado.encode("utf-8"):
        return (
            f"o {saida.name} está desatualizado (alguma função, constante ou seção mudou de lugar). "
            f"Rode {REGENERAR} e commite o {saida.name} junto"
        )
    return None


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--entrada", default=str(RAIZ / "index.html"), help="padrão: index.html")
    ap.add_argument("--saida", default=str(RAIZ / "MAPA.md"), help="padrão: MAPA.md")
    ap.add_argument("--conferir", action="store_true", help="só confere se o MAPA.md está em dia")
    args = ap.parse_args(argv)
    entrada, saida = Path(args.entrada), Path(args.saida)
    try:
        if args.conferir:
            erro = conferir(entrada, saida)
            if erro:
                pref = "::error::" if os.environ.get("GITHUB_ACTIONS") else ""
                print(f"{pref}mapa.py: {erro}", file=sys.stderr)
                return 1
            print(f"mapa.py: {saida.name} em dia")
            return 0
        texto = mapa_do_index(entrada.read_bytes())
        saida.write_bytes(texto.encode("utf-8"))
    except (ErroCorte, OSError, UnicodeDecodeError) as e:
        print(f"mapa.py: ERRO: {e}", file=sys.stderr)
        return 1
    print(f"mapa.py: {saida} gerado ({len(texto.encode('utf-8'))} bytes)")
    return 0


if __name__ == "__main__":
    sys.exit(main())

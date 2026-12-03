#!/usr/bin/env python3
"""Monta o index.html do Flow a partir das partes de src/ (decisão 0001, #200).

Uso:
    python3 tools/montar.py                       # src/ -> index.html
    python3 tools/montar.py --src X --saida Y

Junta os arquivos na ordem de `src/index.parts` (um caminho por linha, relativo a
src/; linha vazia e linha começando com # são ignoradas), byte a byte: não acrescenta
nem tira nenhum caractere, nem quebra de linha. Falha se faltar um arquivo da lista
ou se houver arquivo em src/ que a lista não cita (código que sumiria do app).

Só usa a biblioteca padrão do Python 3.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
INDICE = "index.parts"
# arquivos de src/ que não entram no index.html
FORA_DA_MONTAGEM = {INDICE, "MAPA.md"}


class ErroMontagem(Exception):
    pass


def _oculto(rel: str) -> bool:
    """Arquivo oculto ou de editor (.DS_Store, .swp, ~), que a montagem ignora."""
    return any(p.startswith(".") for p in rel.split("/")) or rel.endswith("~")


def ler_indice(src: Path) -> list[str]:
    arq = src / INDICE
    if not arq.is_file():
        raise ErroMontagem(f"não achei {arq}. Rode antes: python3 tools/cortar.py")
    partes = []
    for linha in arq.read_text(encoding="utf-8").splitlines():
        linha = linha.strip()
        if linha and not linha.startswith("#"):
            partes.append(linha)
    if not partes:
        raise ErroMontagem(f"{arq} está vazio")
    return partes


def montar(src: Path) -> bytes:
    """Devolve o index.html montado (bytes)."""
    partes = ler_indice(src)
    raiz = src.resolve()
    fora = [p for p in partes if raiz not in (src / p).resolve().parents]
    if fora:
        raise ErroMontagem("caminho fora de src/ no index.parts: " + ", ".join(fora))
    faltam = [p for p in partes if not (src / p).is_file()]
    if faltam:
        raise ErroMontagem("faltam arquivos citados no index.parts: " + ", ".join(faltam))
    repetidos = sorted({p for p in partes if partes.count(p) > 1})
    if repetidos:
        raise ErroMontagem("arquivo citado mais de uma vez no index.parts: " + ", ".join(repetidos))
    citados = set(partes)
    soltos = sorted(
        p.relative_to(src).as_posix()
        for p in src.rglob("*")
        if p.is_file() and p.relative_to(src).as_posix() not in citados | FORA_DA_MONTAGEM
        and not _oculto(p.relative_to(src).as_posix())
    )
    if soltos:
        raise ErroMontagem(
            "arquivo em src/ fora do index.parts (o código dele não entraria no app): "
            + ", ".join(soltos)
        )
    return b"".join((src / p).read_bytes() for p in partes)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--src", default=str(RAIZ / "src"), help="pasta das partes (padrão: src/)")
    ap.add_argument("--saida", default=str(RAIZ / "index.html"), help="arquivo gerado (padrão: index.html)")
    args = ap.parse_args(argv)
    try:
        dados = montar(Path(args.src))
        Path(args.saida).write_bytes(dados)
    except (ErroMontagem, OSError) as e:
        print(f"montar.py: ERRO: {e}", file=sys.stderr)
        return 1
    print(f"montar.py: {args.saida} montado ({len(dados)} bytes)")
    return 0


if __name__ == "__main__":
    sys.exit(main())

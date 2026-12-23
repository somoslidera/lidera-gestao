#!/usr/bin/env python3
"""Monta o index.html do Flow a partir das partes de src/ (decisão 0001, #200).

Uso:
    python3 tools/montar.py                       # src/ -> index.html
    python3 tools/montar.py --src X --saida Y

Junta os arquivos na ordem de `src/index.parts` (um caminho por linha, relativo a
src/; linha vazia e linha começando com # são ignoradas), byte a byte: não acrescenta
nem tira nenhum caractere, nem quebra de linha. Falha se faltar um arquivo da lista
ou se houver arquivo em src/ que a lista não cita (código que sumiria do app).
Montando o index.html do repo, grava também o MAPA.md da raiz (tools/mapa.py); --mapa escolhe outro.
Com o MAPA.md da raiz, regrava também o diagrama de módulos de docs/arquitetura.md (tools/arquitetura.py, #245), sem contagens, e grava a tabela com elas no LIGACOES.md local (#465).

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
    ap.add_argument("--mapa", default=None,
                    help="onde gravar o MAPA.md (padrão: MAPA.md da raiz, só quando a saída é o index.html do repo)")
    args = ap.parse_args(argv)
    try:
        src = Path(args.src)
        dados = montar(src)
        saida = Path(args.saida)
        # MAPA.md (#201), com as linhas das partes de src/: só para o index.html do repo ou com --mapa
        mapa_arq = Path(args.mapa) if args.mapa else (
            RAIZ / "MAPA.md" if saida.resolve() == (RAIZ / "index.html").resolve() else None
        )
        texto_mapa = None
        if mapa_arq is not None:
            import mapa  # aqui dentro: mapa.py importa cortar.py, que importa este arquivo
            texto_mapa = mapa.gerar_mapa([(p, (src / p).read_bytes()) for p in ler_indice(src)])
        saida.write_bytes(dados)
        if texto_mapa is not None:
            mapa_arq.write_bytes(texto_mapa.encode("utf-8"))
            # diagrama de módulos (#245): só com o MAPA.md do repo, para não mexer no repo a partir de outra pasta
            if mapa_arq.resolve() == (RAIZ / "MAPA.md").resolve():
                import arquitetura
                if arquitetura.DOC.is_file():
                    arqs = [(p, (src / p).read_bytes()) for p in ler_indice(src)]
                    arquitetura.gravar(arqs, arquitetura.DOC)
                    arquitetura.gravar_tabela(arqs)  # LIGACOES.md: contagens, local e fora do git (#465)
    except (ErroMontagem, OSError, UnicodeDecodeError, ValueError) as e:
        print(f"montar.py: ERRO: {e}", file=sys.stderr)
        return 1
    extra = f" e {mapa_arq}" if texto_mapa is not None else ""
    print(f"montar.py: {args.saida} montado ({len(dados)} bytes){extra}")
    return 0


if __name__ == "__main__":
    sys.exit(main())

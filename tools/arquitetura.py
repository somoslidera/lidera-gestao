#!/usr/bin/env python3
"""Gera o diagrama de módulos de docs/arquitetura.md: quem chama quem no src/ (#245).

Uso:
    python3 tools/arquitetura.py              # lê src/ e regrava o bloco gerado de docs/arquitetura.md
    python3 tools/arquitetura.py --conferir   # falha se o bloco não for o que o src/ de hoje gera

Irmão do tools/mapa.py: usa os mesmos módulos (a pasta de src/js/, mais `dados` e `css`) e os
mesmos símbolos de nível superior (funções e constantes em maiúsculas). Uma seta A → B quer dizer
"o código do módulo A cita N funções ou constantes definidas no módulo B" (inclusive dentro de
textos HTML, como `onclick="go('x')"`). Nome definido em mais de um módulo fica de fora (não dá
para saber qual é o chamado), e `obj.nome` não conta (é propriedade, não a função).

O desenho (commitado) mostra só as setas com pelo menos LIMIAR nomes, sem número: o número muda
em quase todo PR e fazia o docs/arquitetura.md conflitar na main (#465). A tabela com todas as
ligações e a contagem vai para LIGACOES.md na raiz, local e fora do git. Nenhuma seta é escrita à mão.

O bloco gerado fica entre os marcadores INICIO e FIM de docs/arquitetura.md; o resto da página
é escrito à mão. montar.py regrava o bloco e o LIGACOES.md junto com o MAPA.md. Só usa a biblioteca padrão.
"""
from __future__ import annotations

import argparse
import os
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from mapa import CONSTANTE, FUNCAO, SETA, _modulo  # noqa: E402

RAIZ = Path(__file__).resolve().parent.parent
DOC = RAIZ / "docs" / "arquitetura.md"
LIGACOES = RAIZ / "LIGACOES.md"  # tabela com as contagens: local, fora do git (#465)
REGENERAR = "python3 tools/arquitetura.py"
INICIO = "<!-- arquitetura.py: início do bloco gerado. Não edite à mão: rode python3 tools/arquitetura.py -->"
FIM = "<!-- arquitetura.py: fim do bloco gerado -->"
LIMIAR = 10

# Uma frase por módulo: que telas ele entrega. Módulo novo sem frase aparece com "(sem descrição)".
DESCRICAO: dict[str, str] = {
    "nucleo": "base de tudo: login, salvar na nuvem e mesclagem, roteador e menu, cálculos e ajudantes",
    "inicio": "Dashboard, filtro de período e boas-vindas",
    "financeiro": "Lançamentos, Contas a Pagar e Receber, Faturamento, meios de recebimento e taxas",
    "relatorios": "DRE",
    "compras-estoque": "Produtos, Estoque, Contagem, Lista de Compras, Controle de CMV e desperdícios",
    "cardapio-producao": "Fichas técnicas, Engenharia de menu, Buffet, Produção e canais de venda",
    "equipe": "Equipe, Checklists, Descrições de cargo e POPs",
    "configuracoes": "Parâmetros, Metas, Configurações e Dados do negócio",
    "addons": "Notas da Sefaz, Bancos e integrações de PDV",
    "consultoria": "Painel Lidera: Gestão de projetos, Plano de Guerra, Formação e Uso",
    "dados": "textos fixos: cargos, POPs e ícones dos pratos",
    "css": "aparência: estilos, celular, tema escuro e impressão (não chama funções)",
}
# módulos que só guardam texto ou estilo: podem ser citados, mas não chamam ninguém
SO_CONTEUDO = {"dados", "css"}
NOME = re.compile(r"(?<![\w$.])([A-Za-z_$][\w$]*)(?![\w$])")


class ErroArquitetura(ValueError):
    pass


def _ordem(mods: list[str]) -> list[str]:
    """Módulos na ordem em que aparecem no app, com dados e css no fim (como o MAPA.md)."""
    return [m for m in mods if m not in SO_CONTEUDO] + [m for m in ("dados", "css") if m in mods]


def ligacoes(arquivos: list[tuple[str, bytes]]) -> tuple[list[str], dict[tuple[str, str], int]]:
    """(módulos na ordem, {(quem chama, quem é chamado): quantos nomes distintos})."""
    textos: dict[str, list[str]] = {}
    donos: dict[str, set[str]] = {}
    for nome, dados in arquivos:
        mod = _modulo(nome)
        if mod is None:
            continue
        texto = dados.decode("utf-8")
        textos.setdefault(mod, []).append(texto)
        if mod == "css":
            continue
        for linha in texto.split("\n"):
            m = FUNCAO.match(linha) or SETA.match(linha) or CONSTANTE.match(linha)
            if m:
                donos.setdefault(m.group(1), set()).add(mod)
    contagem: dict[tuple[str, str], int] = {}
    for mod, partes in textos.items():
        if mod in SO_CONTEUDO:
            continue
        citados = set()
        for t in partes:
            citados.update(NOME.findall(t))
        for n in citados:
            ds = donos.get(n)
            if not ds or len(ds) > 1 or mod in ds:
                continue
            (dono,) = ds
            contagem[(mod, dono)] = contagem.get((mod, dono), 0) + 1
    return _ordem(list(textos)), contagem


def _id(mod: str) -> str:
    return "m_" + re.sub(r"\W", "_", mod)


def gerar_bloco(arquivos: list[tuple[str, bytes]]) -> str:
    """Texto entre os marcadores (sem eles): o diagrama Mermaid, sem contagens (a tabela é gerar_tabela)."""
    mods, cont = ligacoes(arquivos)
    pos = {m: i for i, m in enumerate(mods)}
    arestas = sorted(cont.items(), key=lambda kv: (pos[kv[0][0]], pos[kv[0][1]]))
    fortes = [(a, b) for (a, b), n in arestas if n >= LIMIAR]
    linhas = [
        "```mermaid",
        "flowchart LR",
    ]
    for m in mods:
        desc = DESCRICAO.get(m, "(sem descrição)").replace('"', "'")
        linhas.append(f'  {_id(m)}["<b>{m}</b><br/>{desc}"]')
    for a, b in fortes:
        linhas.append(f"  {_id(a)} --> {_id(b)}")
    linhas.append("```")
    linhas += [
        "",
        f"No desenho, só as setas com {LIMIAR} nomes ou mais, sem o número (ele muda em quase todo PR). "
        "A tabela com todas as ligações e a contagem sai local: rode `python3 tools/montar.py` e abra o `LIGACOES.md`.",
    ]
    sem = [m for m in mods if not any(m in par for par in cont)]
    if sem:
        linhas += ["", "Sem ligação com outro módulo: " + ", ".join(f"`{m}`" for m in sem) + "."]
    return "\n".join(linhas) + "\n"


def gerar_tabela(arquivos: list[tuple[str, bytes]]) -> str:
    """O LIGACOES.md local: todas as ligações, com quantas funções ou constantes um módulo cita do outro."""
    mods, cont = ligacoes(arquivos)
    pos = {m: i for i, m in enumerate(mods)}
    arestas = sorted(cont.items(), key=lambda kv: (pos[kv[0][0]], pos[kv[0][1]]))
    linhas = [
        "# Ligações entre módulos",
        "",
        "Gerado por `python3 tools/montar.py` (ou `tools/arquitetura.py`), local e fora do git (#465). "
        f"Todas as ligações, com quantas funções ou constantes de um módulo o outro cita; o desenho de "
        f"`docs/arquitetura.md` mostra só as com {LIMIAR} nomes ou mais, sem o número.",
        "",
        "| Quem chama | Quem é chamado | Nomes |",
        "|---|---|---:|",
    ]
    linhas += [f"| `{a}` | `{b}` | {n} |" for (a, b), n in arestas]
    return "\n".join(linhas) + "\n"


def gravar_tabela(arquivos: list[tuple[str, bytes]], destino: Path = LIGACOES) -> None:
    destino.write_text(gerar_tabela(arquivos), encoding="utf-8")


def aplicar(doc: str, bloco: str) -> str:
    """A página com o bloco gerado trocado. Falha se os marcadores não estiverem lá, uma vez cada."""
    if doc.count(INICIO) != 1 or doc.count(FIM) != 1 or doc.index(INICIO) > doc.index(FIM):
        raise ErroArquitetura(f"{DOC.name}: os marcadores do bloco gerado sumiram ou estão repetidos")
    antes, resto = doc.split(INICIO, 1)
    _, depois = resto.split(FIM, 1)
    return f"{antes}{INICIO}\n{bloco}{FIM}{depois}"


def arquivos_do_src(src: Path) -> list[tuple[str, bytes]]:
    from montar import ler_indice
    return [(p, (src / p).read_bytes()) for p in ler_indice(src)]


def conferir(arquivos: list[tuple[str, bytes]], doc: Path) -> str | None:
    """None se o bloco de docs/arquitetura.md está em dia com o src/; senão, a mensagem de erro."""
    if not doc.is_file():
        return f"não achei {doc}"
    atual = doc.read_text(encoding="utf-8")
    if aplicar(atual, gerar_bloco(arquivos)) != atual:
        return (
            f"o diagrama de módulos de docs/{doc.name} está desatualizado (alguma ligação entre módulos "
            f"mudou). Rode {REGENERAR} (ou python3 tools/montar.py) e commite docs/{doc.name} junto"
        )
    return None


def gravar(arquivos: list[tuple[str, bytes]], doc: Path) -> bool:
    """Regrava o bloco; True se o arquivo mudou."""
    atual = doc.read_text(encoding="utf-8")
    novo = aplicar(atual, gerar_bloco(arquivos))
    if novo == atual:
        return False
    doc.write_text(novo, encoding="utf-8")
    return True


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--src", default=str(RAIZ / "src"), help="padrão: src/")
    ap.add_argument("--doc", default=str(DOC), help="padrão: docs/arquitetura.md")
    ap.add_argument("--conferir", action="store_true", help="só confere se o diagrama está em dia")
    args = ap.parse_args(argv)
    doc = Path(args.doc)
    try:
        arquivos = arquivos_do_src(Path(args.src))
        if args.conferir:
            erro = conferir(arquivos, doc)
            if erro:
                pref = "::error::" if os.environ.get("GITHUB_ACTIONS") else ""
                print(f"{pref}arquitetura.py: {erro}", file=sys.stderr)
                return 1
            print(f"arquitetura.py: {doc.name} em dia")
            return 0
        mudou = gravar(arquivos, doc)
        if doc.resolve() == DOC.resolve():  # a tabela local só acompanha o doc do repo
            gravar_tabela(arquivos)
    except Exception as e:  # noqa: BLE001 (ErroMontagem, ErroArquitetura, OSError, UnicodeDecodeError)
        print(f"arquitetura.py: ERRO: {e}", file=sys.stderr)
        return 1
    print(f"arquitetura.py: {doc} {'atualizado' if mudou else 'já estava em dia'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())

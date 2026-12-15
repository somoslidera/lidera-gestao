#!/usr/bin/env python3
"""Corta o index.html do Flow em partes dentro de src/ (decisão 0001, #200).

Uso:
    python3 tools/cortar.py                 # index.html -> src/
    python3 tools/cortar.py --saida X       # outra pasta
    python3 tools/cortar.py --conferir      # corta numa pasta temporária, monta de novo
                                            # e exige o mesmo arquivo, byte a byte, e o
                                            # MAPA.md em dia (tools/mapa.py, #201)

Como corta (sem mudar nenhum byte; montar.py junta tudo de volta):
  - head.html:  do começo até a linha `<style>` do <head>.
  - css/:       o CSS, cortado nos banners `/* ===== … */` (uma seção por arquivo).
  - body.html:  de `</style>` até a linha `<script>` do app (menu lateral e esqueleto).
  - js/<módulo>/: o JS, cortado nos banners `/* ===== … */` que começam na coluna 0.
                O módulo sai do título do banner (tabela MODULOS abaixo). Seções vizinhas
                do mesmo módulo dividem o arquivo enquanto ele tiver menos de ALVO linhas.
                Banner que a tabela não conhece vai para o módulo da seção anterior, com aviso.
  - dados/:     constantes de texto fixo enormes (`const NOME=` com linha de milhares de
                caracteres, como CARGO_DEFAULTS e POP_DEFAULTS), da linha `const` até a
                linha que termina em `;`. Linhas inteiras, sem mexer no conteúdo.
  - fim.html:   de `</script>` até o fim.
  - index.parts: a ordem da montagem.

Nenhum arquivo passa de LIMITE linhas (fora dados/): seção maior é cortada no banner
interno mais próximo (`// =====` ou `/* =====` indentado). Sem banner interno, fica
inteira e sai um aviso.

Só usa a biblioteca padrão do Python 3.
"""
from __future__ import annotations

import argparse
import hashlib
import os
import re
import sys
import tempfile
import unicodedata
from dataclasses import dataclass, field
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from montar import FORA_DA_MONTAGEM, INDICE, ErroMontagem, _oculto, montar  # noqa: E402

RAIZ = Path(__file__).resolve().parent.parent

ALVO = 300      # junta seções vizinhas do mesmo módulo até o arquivo ter isso
LIMITE = 1000   # nenhum arquivo (fora dados/) passa disso
DADOS_MIN = 2000  # caracteres: linha `const X=` maior que isso é texto fixo

BANNER = re.compile(r"^/\*\s*={3,}")                 # banner de seção, na coluna 0
BANNER_INTERNO = re.compile(r"^\s+(?://|/\*)\s*={3,}")  # banner dentro de uma seção
CONST_DADOS = re.compile(r"^const ([A-Z][A-Z0-9_]*)\s*=")
FIM_DADOS = re.compile(r"[\]})]\s*;?\s*(?://.*)?$")  # `];`, `]`, `}; // …`
DADOS_MAX_LINHAS = 200

# Título do banner (começo, sem acento, minúsculo) -> módulo. A primeira que casar vale.
MODULOS: list[tuple[str, str]] = [
    ("lidera gestao v2", "nucleo"),
    ("motor de calculo", "nucleo"),
    ("roteador", "nucleo"),
    ("endereco por tela", "nucleo"),
    ("menu lateral", "nucleo"),
    ("ajustes de interface", "nucleo"),
    ("helpers", "nucleo"),
    ("saas: auth", "nucleo"),
    ("notificacoes internas", "nucleo"),
    ("mesclagem 3-way", "nucleo"),
    ("gravacao de chaves no json", "nucleo"),
    ("falha ao salvar na nuvem", "nucleo"),
    ("alteracoes que nao chegaram", "nucleo"),
    ("revisao geral", "nucleo"),
    ("rascunho no aparelho", "nucleo"),
    ("filtro de periodo", "inicio"),
    ("dashboard", "inicio"),
    ("comparar com", "inicio"),
    ("boas-vindas", "inicio"),
    ("espelhar custos fixos", "financeiro"),
    ("faturamento", "financeiro"),
    ("categorias + lancamentos", "financeiro"),
    ("periodo livre do financeiro", "financeiro"),
    ("competencia", "financeiro"),
    ("fiscal", "financeiro"),
    ("boletos", "financeiro"),
    ("detalhe da parcela", "financeiro"),
    ("cnpj do beneficiario", "financeiro"),
    ("baixa com a forma", "financeiro"),
    ("taxas de cartao", "financeiro"),
    ("meios de recebimento", "financeiro"),
    ("seletor de categoria", "financeiro"),
    ("financeiro", "financeiro"),
    ("contas a pagar", "financeiro"),
    ("boleto ja no lancamento", "financeiro"),
    ("impressao dos pagamentos", "financeiro"),
    ("dre", "relatorios"),
    ("insumos", "compras-estoque"),
    ("fornecedor derivado", "compras-estoque"),
    ("ingrediente apagado", "compras-estoque"),
    ("nota sem valor", "compras-estoque"),
    ("permuta com fornecedor", "compras-estoque"),
    ("controle de cmv", "compras-estoque"),
    ("cmv real a partir", "compras-estoque"),
    ("setor da ficha escolhido", "cardapio-producao"),
    ("controle de desperdicios", "compras-estoque"),
    ("estoque", "compras-estoque"),
    ("porcionados no estoque", "compras-estoque"),
    ("lista de compras", "compras-estoque"),
    ("marcar comprado", "compras-estoque"),
    ("historico de compras", "compras-estoque"),
    ("retorno ao estoque", "compras-estoque"),
    ("revenda", "cardapio-producao"),
    ("canais de venda", "cardapio-producao"),
    ("fichas tecnicas", "cardapio-producao"),
    ("icone ilustrativo do prato", "cardapio-producao"),
    ("grade de fichas", "cardapio-producao"),
    ("porcao do preparado", "cardapio-producao"),
    ("ficha modular", "cardapio-producao"),
    ("engenharia de menu", "cardapio-producao"),
    ("mapa do buffet", "cardapio-producao"),
    ("buffet do dia", "cardapio-producao"),
    ("ordem de producao", "cardapio-producao"),
    ("#126", "cardapio-producao"),
    ("checklists", "equipe"),
    ("rh ", "equipe"),
    ("equipe", "equipe"),
    ("plano de guerra", "consultoria"),
    ("formacao em gestao", "consultoria"),
    ("uso do flow", "consultoria"),
    ("controle de projeto", "consultoria"),
    ("painel: barra canonica", "consultoria"),
    ("painel lidera", "consultoria"),
    ("gestao de projetos", "consultoria"),
    ("demandas do dia a dia", "consultoria"),
    ("importar plano de projeto", "consultoria"),
    ("nf-e recebidas", "addons"),
    ("aviso de vencimento do certificado", "addons"),
    ("bancos", "addons"),
    ("integracao", "addons"),
    ("metas de faturamento", "configuracoes"),
    ("feriados", "configuracoes"),
    ("meta repetida", "configuracoes"),
    ("parametros", "configuracoes"),
    ("configuracoes", "configuracoes"),
    ("dados do negocio", "configuracoes"),
]
MODULO_INICIAL = "nucleo"


class ErroCorte(Exception):
    pass


@dataclass
class Peca:
    """Trecho contíguo de linhas [ini, fim) que vira (parte de) um arquivo."""
    tipo: str        # head, css, body, js, dados, fim
    ini: int
    fim: int
    titulo: str = ""
    modulo: str = ""
    nome: str = ""   # dados: nome da constante

    @property
    def linhas(self) -> int:
        return self.fim - self.ini


@dataclass
class Resultado:
    arquivos: list[tuple[str, bytes]] = field(default_factory=list)
    avisos: list[str] = field(default_factory=list)


def _normal(txt: str) -> str:
    txt = unicodedata.normalize("NFKD", txt)
    txt = "".join(c for c in txt if not unicodedata.combining(c))
    return re.sub(r"\s+", " ", txt).strip().lower()


def _slug(txt: str, maximo: int = 40) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", _normal(txt)).strip("-")
    if len(s) > maximo:
        s = s[:maximo].rsplit("-", 1)[0] or s[:maximo]
    return s or "secao"


def titulo_do_banner(linhas: list[str], i: int) -> str:
    """Texto do banner da linha i. Banner sem texto (só `====`) usa a linha seguinte."""
    t = linhas[i].strip()
    t = re.sub(r"^(?://|/\*)\s*=+", "", t)
    t = t.split("*/")[0]
    t = re.sub(r"=+\s*$", "", t).strip(" =")
    if not t and i + 1 < len(linhas):
        t = linhas[i + 1].strip().strip("=* ").strip()
    return t


def modulo_do_titulo(titulo: str) -> str | None:
    n = _normal(titulo)
    for prefixo, mod in MODULOS:
        if n.startswith(prefixo):
            return mod
    return None


def _primeira(linhas: list[str], alvo: str, de: int, ate: int) -> int:
    for i in range(de, ate):
        if linhas[i].strip() == alvo:
            return i
    raise ErroCorte(f"não achei a linha `{alvo}` (estrutura do index.html mudou?)")


def _unica(linhas: list[str], alvo: str, de: int, ate: int) -> int:
    """Como _primeira, mas exige que a linha apareça uma vez só em [de, ate)."""
    achadas = [i for i in range(de, ate) if linhas[i].strip() == alvo]
    if not achadas:
        raise ErroCorte(f"não achei a linha `{alvo}` (estrutura do index.html mudou?)")
    if len(achadas) > 1:
        raise ErroCorte(
            f"a linha `{alvo}` aparece {len(achadas)} vezes (linhas "
            + ", ".join(str(i + 1) for i in achadas)
            + "): não sei onde começa o CSS/JS do app. Junte o trecho novo ao bloco existente"
        )
    return achadas[0]


def _ultima(linhas: list[str], alvo: str) -> int:
    for i in range(len(linhas) - 1, -1, -1):
        if linhas[i].strip() == alvo:
            return i
    raise ErroCorte(f"não achei a linha `{alvo}`")


def _secoes(linhas: list[str], ini: int, fim: int) -> list[tuple[int, int, str]]:
    """Divide [ini, fim) nos banners da coluna 0: (início, fim, título)."""
    cortes = [i for i in range(ini, fim) if BANNER.match(linhas[i])]
    if not cortes or cortes[0] != ini:
        cortes.insert(0, ini)
    out = []
    for k, c in enumerate(cortes):
        f = cortes[k + 1] if k + 1 < len(cortes) else fim
        t = titulo_do_banner(linhas, c) if BANNER.match(linhas[c]) else ""
        out.append((c, f, t))
    return out


def _quebrar_grande(linhas: list[str], ini: int, fim: int, avisos: list[str], titulo: str) -> list[tuple[int, int]]:
    """Seção com mais de LIMITE linhas: corta no banner interno mais perto do limite."""
    pedacos = []
    while fim - ini > LIMITE:
        candidatos = [i for i in range(ini + 1, ini + LIMITE + 1) if BANNER_INTERNO.match(linhas[i])]
        if not candidatos:
            avisos.append(
                f"seção \"{titulo}\" tem {fim - ini} linhas e nenhum banner interno até a linha "
                f"{LIMITE}: ficou num arquivo só (acrescente um banner `// ===== … =====` para dividir)"
            )
            break
        corte = candidatos[-1]
        pedacos.append((ini, corte))
        ini = corte
    pedacos.append((ini, fim))
    return pedacos


def _separar_dados(linhas: list[str], ini: int, fim: int, avisos: list[str]) -> list[tuple[int, int, str]]:
    """Dentro de [ini, fim), acha blocos de texto fixo: (início, fim, NOME).

    O bloco vai da linha `const NOME=` até a primeira linha que fecha com `]`, `}` ou `)`
    (com `;` e comentário opcionais). Sem fechamento em DADOS_MAX_LINHAS linhas, a
    constante fica no código, com aviso: na dúvida, código não vai para dados/."""
    blocos = []
    i = ini
    while i < fim:
        m = CONST_DADOS.match(linhas[i])
        if m and len(linhas[i]) >= DADOS_MIN:
            j = i
            ate = min(fim, i + DADOS_MAX_LINHAS)
            while j < ate and not FIM_DADOS.search(linhas[j].rstrip()):
                j += 1
            if j < ate:
                blocos.append((i, j + 1, m.group(1)))
                i = j + 1
                continue
            avisos.append(
                f"texto fixo {m.group(1)} (linha {i + 1}) não fecha com `];` em "
                f"{DADOS_MAX_LINHAS} linhas: ficou no código, fora de dados/"
            )
        i += 1
    return blocos


def planejar(linhas: list[str]) -> tuple[list[Peca], list[str]]:
    avisos: list[str] = []
    i_head = _primeira(linhas, "<head>", 0, len(linhas))
    i_fhead = _primeira(linhas, "</head>", i_head, len(linhas))
    i_style = _unica(linhas, "<style>", i_head, i_fhead)
    i_fstyle = _unica(linhas, "</style>", i_style, i_fhead)
    i_body = _primeira(linhas, "<body>", i_fhead, len(linhas))
    i_fscript = _ultima(linhas, "</script>")
    if i_fscript <= i_body:
        raise ErroCorte("o último </script> vem antes do <body>")
    i_script = _unica(linhas, "<script>", i_body, i_fscript)

    pecas = [Peca("head", 0, i_style + 1)]

    for c, f, t in _secoes(linhas, i_style + 1, i_fstyle):
        for a, b in _quebrar_grande(linhas, c, f, avisos, t or "css"):
            pecas.append(Peca("css", a, b, titulo=t or "base", modulo="css"))

    pecas.append(Peca("body", i_fstyle, i_script + 1))

    modulo = MODULO_INICIAL
    for c, f, t in _secoes(linhas, i_script + 1, i_fscript):
        if t:
            m = modulo_do_titulo(t)
            if m is None:
                avisos.append(
                    f"banner desconhecido na linha {c + 1}: \"{t[:80]}\" foi para o módulo "
                    f"\"{modulo}\" (da seção anterior). Para escolher o módulo, acrescente o "
                    f"título em MODULOS no tools/cortar.py"
                )
            else:
                modulo = m
        titulo = t or "inicio"
        # texto fixo sai da seção, em linhas inteiras
        pos = c
        trechos: list[Peca] = []
        for a, b, nome in _separar_dados(linhas, c, f, avisos):
            if a > pos:
                trechos.append(Peca("js", pos, a, titulo=titulo, modulo=modulo))
            trechos.append(Peca("dados", a, b, titulo=nome, modulo="dados", nome=nome))
            pos = b
        if pos < f:
            trechos.append(Peca("js", pos, f, titulo=titulo, modulo=modulo))
        for p in trechos:
            if p.tipo == "js":
                for a, b in _quebrar_grande(linhas, p.ini, p.fim, avisos, titulo):
                    pecas.append(Peca("js", a, b, titulo=titulo, modulo=modulo))
            else:
                pecas.append(p)

    pecas.append(Peca("fim", i_fscript, len(linhas)))
    return pecas, avisos


def agrupar(pecas: list[Peca]) -> list[tuple[str, list[Peca]]]:
    """Junta peças vizinhas de css/js do mesmo módulo em arquivos e dá nome a cada um."""
    grupos: list[list[Peca]] = []
    for p in pecas:
        g = grupos[-1] if grupos else None
        if (
            g is not None
            and p.tipo in ("css", "js")
            and g[0].tipo == p.tipo
            and g[0].modulo == p.modulo
            and sum(x.linhas for x in g) < ALVO
            and sum(x.linhas for x in g) + p.linhas <= LIMITE
        ):
            g.append(p)
        else:
            grupos.append([p])

    contagem: dict[str, int] = {}
    usados: set[str] = set()
    saida = []
    for g in grupos:
        p = g[0]
        if p.tipo in ("head", "body", "fim"):
            nome = f"{p.tipo}.html"
        elif p.tipo == "dados":
            nome = f"dados/{p.nome}.js"
        else:
            pasta = "css" if p.tipo == "css" else f"js/{p.modulo}"
            contagem[pasta] = contagem.get(pasta, 0) + 1
            ext = "css" if p.tipo == "css" else "js"
            nome = f"{pasta}/{contagem[pasta]:02d}-{_slug(p.titulo)}.{ext}"
        base, n = nome, 2
        while nome in usados:
            raiz, ext = os.path.splitext(base)
            nome = f"{raiz}-{n}{ext}"
            n += 1
        usados.add(nome)
        saida.append((nome, g))
    return saida


def cortar(conteudo: bytes) -> Resultado:
    """Divide o index.html (bytes) em arquivos. Juntar `arquivos` na ordem devolve `conteudo`."""
    try:
        texto = conteudo.decode("utf-8")
    except UnicodeDecodeError as e:
        raise ErroCorte(f"index.html não é UTF-8 válido: {e}") from e
    # linhas com o "\n" no fim (a última pode não ter); "\r" fica dentro da linha
    linhas_txt = texto.split("\n")
    linhas = [l + "\n" for l in linhas_txt[:-1]]
    if linhas_txt[-1]:
        linhas.append(linhas_txt[-1])
    # os mesmos cortes, em bytes
    linhas_b = [l.encode("utf-8") for l in linhas]

    pecas, avisos = planejar([l.rstrip("\n") for l in linhas])
    res = Resultado(avisos=avisos)
    indice = []
    for nome, grupo in agrupar(pecas):
        ini, fim = grupo[0].ini, grupo[-1].fim
        res.arquivos.append((nome, b"".join(linhas_b[ini:fim])))
        indice.append(nome)
    cab = (
        "# Ordem da montagem do index.html (tools/montar.py). Gerado por tools/cortar.py.\n"
        "# Um arquivo por linha, relativo a src/.\n"
    )
    res.arquivos.append((INDICE, (cab + "\n".join(indice) + "\n").encode("utf-8")))
    return res


def gravar(res: Resultado, saida: Path, forcar: bool = False) -> None:
    """Grava as partes em `saida`. Pasta que já existe só é refeita se nada nela
    se perderia: todo arquivo dela tem que ser igual ao do corte novo, ou ser um
    arquivo que a montagem não usa (MAPA.md, ocultos), que fica. `forcar` apaga
    mesmo assim (as edições feitas à mão em src/ se perdem)."""
    if saida.exists() and not saida.is_dir():
        raise ErroCorte(f"{saida} existe e não é uma pasta")
    if saida.exists():
        novos = dict(res.arquivos)
        existentes = [p for p in saida.rglob("*") if p.is_file()]
        if existentes and not (saida / INDICE).is_file():
            raise ErroCorte(
                f"{saida} já existe e não parece saída do cortar.py (sem {INDICE}); não vou apagar"
            )
        perderia = []
        for p in existentes:
            rel = p.relative_to(saida).as_posix()
            if rel in FORA_DA_MONTAGEM - {INDICE} or _oculto(rel):
                continue
            if rel not in novos or (rel != INDICE and p.read_bytes() != novos[rel]):
                perderia.append(rel)
        if perderia and not forcar:
            raise ErroCorte(
                f"{saida} tem {len(perderia)} arquivo(s) diferentes do index.html atual "
                f"(ex.: {', '.join(sorted(perderia)[:5])}). Cortar de novo apagaria essas "
                "mudanças. Monte antes (python3 tools/montar.py) ou use --forcar para descartar"
            )
        for p in existentes:
            rel = p.relative_to(saida).as_posix()
            if not (rel in FORA_DA_MONTAGEM - {INDICE} or _oculto(rel)):
                p.unlink()
        for d in sorted((d for d in saida.rglob("*") if d.is_dir()), key=lambda d: -len(d.parts)):
            if not any(d.iterdir()):
                d.rmdir()
    for nome, dados in res.arquivos:
        arq = saida / nome
        arq.parent.mkdir(parents=True, exist_ok=True)
        arq.write_bytes(dados)


def _avisar(msg: str) -> None:
    pref = "::warning::" if os.environ.get("GITHUB_ACTIONS") else "AVISO: "
    print(f"{pref}cortar.py: {msg}", file=sys.stderr)


def _sha(b: bytes) -> str:
    return hashlib.sha256(b).hexdigest()


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--entrada", default=str(RAIZ / "index.html"), help="padrão: index.html")
    ap.add_argument("--saida", default=str(RAIZ / "src"), help="padrão: src/")
    ap.add_argument("--conferir", action="store_true",
                    help="corta numa pasta temporária, monta e compara byte a byte (não grava src/); "
                         "confere também o MAPA.md")
    ap.add_argument("--mapa", default=None,
                    help="MAPA.md que o --conferir confere (padrão: o da raiz, só quando a entrada é o index.html do repo)")
    ap.add_argument("--forcar", action="store_true",
                    help="refaz o src/ mesmo que ele tenha mudanças que o index.html não tem")
    args = ap.parse_args(argv)

    try:
        original = Path(args.entrada).read_bytes()
    except OSError as e:
        print(f"cortar.py: ERRO: não consegui ler {args.entrada}: {e}", file=sys.stderr)
        return 1
    try:
        res = cortar(original)
    except ErroCorte as e:
        print(f"cortar.py: ERRO: {e}", file=sys.stderr)
        return 1
    for a in res.avisos:
        _avisar(a)

    if args.conferir:
        with tempfile.TemporaryDirectory() as tmp:
            pasta = Path(tmp) / "src"
            gravar(res, pasta)
            try:
                montado = montar(pasta)
            except ErroMontagem as e:
                print(f"cortar.py: ERRO na montagem: {e}", file=sys.stderr)
                return 1
        n = len(res.arquivos) - 1
        print(f"original: sha256 {_sha(original)} ({len(original)} bytes)")
        print(f"montado:  sha256 {_sha(montado)} ({len(montado)} bytes), {n} partes")
        if montado != original:
            print("cortar.py: FALHOU: a ida e volta não devolveu o mesmo arquivo", file=sys.stderr)
            return 1
        print("ida e volta OK: idêntico byte a byte")
        if args.mapa is None and Path(args.entrada).resolve() != (RAIZ / "index.html").resolve():
            return 0  # outro arquivo: o MAPA.md do repo não é dele (use --mapa para conferir um)
        import mapa  # aqui dentro: mapa.py importa este arquivo
        mapa_arq = Path(args.mapa or RAIZ / "MAPA.md")
        esperado = mapa.gerar_mapa(res.arquivos).encode("utf-8")
        if not mapa_arq.is_file() or mapa_arq.read_bytes() != esperado:
            pref = "::error::" if os.environ.get("GITHUB_ACTIONS") else ""
            print(
                f"{pref}cortar.py: FALHOU: o {mapa_arq.name} não está em dia com o index.html "
                f"(função, constante ou seção mudou de lugar). Rode {mapa.REGENERAR} e commite o {mapa_arq.name}",
                file=sys.stderr,
            )
            return 1
        print(f"{mapa_arq.name} em dia")
        return 0

    try:
        gravar(res, Path(args.saida), forcar=args.forcar)
    except (ErroCorte, OSError) as e:
        print(f"cortar.py: ERRO: {e}", file=sys.stderr)
        return 1
    print(f"cortar.py: {len(res.arquivos) - 1} partes em {args.saida} (ordem em {INDICE})")
    return 0


if __name__ == "__main__":
    sys.exit(main())

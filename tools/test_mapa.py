#!/usr/bin/env python3
"""Testes do MAPA.md (#201) e do diagrama de módulos de docs/arquitetura.md (#245).
Rodar: python3 tools/test_mapa.py"""
from __future__ import annotations

import re
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cortar  # noqa: E402
import arquitetura  # noqa: E402
import mapa  # noqa: E402

RAIZ = Path(__file__).resolve().parent.parent
from test_cortar import index_do_repo, pagina  # noqa: E402


def mapa_de(conteudo: bytes) -> str:
    return mapa.gerar_mapa(cortar.cortar(conteudo).arquivos)


JS = (
    "/* ===================== ROTEADOR ===================== */\n"
    "const ROTA_SLUG={a:1};\n"
    "function go(){\n"
    "  function interna(){}\n"
    "}\n"
    "/* ===================== DASHBOARD ===================== */\n"
    "async function viewDash(){}\n"
    "const fmtX=(v)=>v;\n"
    "const conta=1+2;\n"
    "let fmtY=x=>x;\n"
    "var fmtZ=async function(){};\n"
    "let estado=(function(){return 1})();\n"
    "/* ===== PORCIONADOS (Cliente Real, reunião de 23/11) ===== */\n"
    "function porc(){}\n"
)


class TestMapa(unittest.TestCase):
    def test_lista_funcoes_com_arquivo_e_linha_agrupadas_por_modulo(self):
        m = mapa_de(pagina("", JS))
        self.assertIn("## nucleo", m)
        self.assertIn("## inicio", m)
        # cada linha de símbolos traz o arquivo: buscar o nome devolve arquivo e linha
        self.assertRegex(m, r"(?m)^src/js/nucleo/01-roteador\.js: .*\bgo:3\b")
        self.assertRegex(m, r"(?m)^src/js/nucleo/01-roteador\.js: .*\bROTA_SLUG:2\b")
        self.assertRegex(m, r"(?m)^src/js/inicio/01-dashboard\.js: .*\bviewDash:2\b")
        self.assertRegex(m, r"(?m)^src/js/inicio/01-dashboard\.js: .*\bfmtX:3\b")
        # banner da seção, com a linha
        self.assertRegex(m, r"(?m)^src/js/inicio/01-dashboard\.js:1 =+ DASHBOARD")
        # função aninhada e const que não é função ficam de fora
        self.assertNotIn("interna", m)
        self.assertNotIn("conta:", m)
        # let/var com seta ou function entram; let com valor calculado, não
        self.assertRegex(m, r"\bfmtY:5\b")
        self.assertRegex(m, r"\bfmtZ:6\b")
        self.assertNotIn("estado:", m)
        # nota entre parênteses do banner (pode ter nome de cliente) fica fora do mapa
        self.assertRegex(m, r"(?m):8 =+ PORCIONADOS$")
        self.assertNotIn("Cliente Real", m)
        self.assertIn(mapa.REGENERAR, m)

    def test_texto_fixo_aparece_so_pelo_nome(self):
        grande = '{"id":"a","html":"' + "x" * cortar.DADOS_MIN + '"}'
        js = "/* ===== RH · POPS ===== */\n" f"const POP_DEFAULTS=[{grande}];\nfunction viewPops(){{}}\n"
        m = mapa_de(pagina("", js))
        self.assertRegex(m, r"(?m)^src/dados/POP_DEFAULTS\.js: POP_DEFAULTS:1$")
        self.assertNotIn("xxxx", m)

    def test_nenhuma_linha_passa_do_limite(self):
        js = "/* ===== DRE ===== */\n" + "".join(f"function funcaoComNomeLongo{i:04d}(){{}}\n" for i in range(400))
        m = mapa_de(pagina("", js))
        self.assertTrue(all(len(l) <= mapa.MAX_LINHA for l in m.splitlines()))
        achados = re.findall(r"funcaoComNomeLongo\d{4}:\d+", m)
        self.assertEqual(len(achados), 400)

    def test_mapa_do_repo_cabe_e_tem_todas_as_funcoes(self):
        original = index_do_repo()
        m = mapa_de(original)
        self.assertLess(len(m.encode("utf-8")), 100_000)
        self.assertTrue(all(len(l) <= mapa.MAX_LINHA for l in m.splitlines()))
        nomes = set(re.findall(rb"(?m)^(?:async )?function ([A-Za-z_$][\w$]*)", original))
        no_mapa = set(re.findall(r"(?:^|\s)([A-Za-z_$][\w$]*):\d+", m))
        faltam = sorted(n.decode() for n in nomes if n.decode() not in no_mapa)
        self.assertEqual(faltam, [])
        # nenhuma nota entre parênteses de banner (data, cliente) no mapa público
        self.assertEqual([l for l in m.splitlines() if " ===== " in l and "(" in l], [])

    def test_conferir_acusa_mapa_desatualizado_e_diz_como_regenerar(self):
        with tempfile.TemporaryDirectory() as tmp:
            idx = Path(tmp) / "index.html"
            arq = Path(tmp) / "MAPA.md"
            idx.write_bytes(pagina("", JS))
            self.assertEqual(mapa.main(["--entrada", str(idx), "--saida", str(arq)]), 0)
            self.assertEqual(mapa.conferir(idx, arq), None)
            # a função mudou de lugar e o mapa não foi regenerado
            idx.write_bytes(pagina("", JS.replace("const ROTA_SLUG={a:1};\n", "const ROTA_SLUG={a:1};\n\n")))
            erro = mapa.conferir(idx, arq)
            self.assertIsNotNone(erro)
            self.assertIn("python3 tools/mapa.py", erro)
            self.assertNotEqual(mapa.main(["--entrada", str(idx), "--saida", str(arq), "--conferir"]), 0)
            arq.unlink()
            self.assertIn("python3 tools/mapa.py", mapa.conferir(idx, arq))

    def test_ida_e_volta_tambem_confere_o_mapa(self):
        with tempfile.TemporaryDirectory() as tmp:
            idx = Path(tmp) / "index.html"
            arq = Path(tmp) / "MAPA.md"
            idx.write_bytes(pagina("", JS))
            args = ["--entrada", str(idx), "--mapa", str(arq), "--conferir"]
            self.assertNotEqual(cortar.main(args), 0)  # sem mapa
            mapa.main(["--entrada", str(idx), "--saida", str(arq)])
            self.assertEqual(cortar.main(args), 0)
            idx.write_bytes(pagina("", "\n" + JS))  # tudo desceu uma linha
            self.assertNotEqual(cortar.main(args), 0)
            # outro arquivo sem --mapa: só a ida e volta, o MAPA.md do repo não é dele
            self.assertEqual(cortar.main(["--entrada", str(idx), "--conferir"]), 0)

    def test_montar_grava_o_mapa_e_o_index_nao_muda(self):
        import montar
        conteudo = pagina("", JS)
        with tempfile.TemporaryDirectory() as tmp:
            src = Path(tmp) / "src"
            res = cortar.cortar(conteudo)
            cortar.gravar(res, src)
            saida = Path(tmp) / "out" / "index.html"
            saida.parent.mkdir()
            # saída fora do repo e sem --mapa: não grava MAPA.md nenhum
            self.assertEqual(montar.main(["--src", str(src), "--saida", str(saida)]), 0)
            self.assertFalse((saida.parent / "MAPA.md").exists())
            arq = Path(tmp) / "MAPA.md"
            self.assertEqual(montar.main(["--src", str(src), "--saida", str(saida), "--mapa", str(arq)]), 0)
            self.assertEqual(saida.read_bytes(), conteudo)  # o mapa não entra no index.html
            self.assertEqual(arq.read_text(encoding="utf-8"), mapa.gerar_mapa(res.arquivos))
            # MAPA.md dentro de src/ é ignorado pela montagem
            (src / "MAPA.md").write_text("x")
            self.assertEqual(montar.montar(src), conteudo)


def partes(**mods: str) -> list[tuple[str, bytes]]:
    """Partes de src/ de mentira: um arquivo por módulo (css vira css/, dados vira dados/)."""
    saida = []
    for mod, texto in mods.items():
        if mod == "css":
            nome = "css/01-base.css"
        elif mod == "dados":
            nome = "dados/TEXTO.js"
        else:
            nome = f"js/{mod.replace('_', '-')}/01-x.js"
        saida.append((nome, texto.encode("utf-8")))
    return saida


DOC_MIN = f"# Arquitetura\n\nantes\n\n{arquitetura.INICIO}\nvelho\n{arquitetura.FIM}\n\ndepois\n"


class TestArquitetura(unittest.TestCase):
    def test_modulo_sem_chamadas_aparece_sem_seta(self):
        arqs = partes(
            nucleo="function esc(){}\nfunction go(){ esc(); }\n",
            equipe="function viewEquipe(){ return 1; }\n",
            css=".go{color:red}\n",
        )
        mods, cont = arquitetura.ligacoes(arqs)
        self.assertEqual(mods, ["nucleo", "equipe", "css"])
        self.assertEqual(cont, {})  # chamada dentro do mesmo módulo e nome em CSS não contam
        bloco = arquitetura.gerar_bloco(arqs)
        for m in mods:
            self.assertIn(f'{arquitetura._id(m)}["<b>{m}</b>', bloco)
        self.assertNotIn("-->", bloco)
        self.assertIn("Sem ligação com outro módulo: `nucleo`, `equipe`, `css`.", bloco)

    def test_chamada_entre_dois_modulos_vira_seta_com_contagem(self):
        js_estoque = "".join(f"function estF{i}(){{}}\n" for i in range(arquitetura.LIMIAR))
        arqs = partes(
            nucleo="function esc(){}\nconst ROTA_SLUG={};\nfunction go(){}\n",
            compras_estoque=js_estoque + "function viewEstoque(){ esc(); go(); x.esc(); }\n",
            financeiro=(
                "function viewFin(){ return `<b onclick=\"esc()\">${ROTA_SLUG}</b>` + "
                + " + ".join(f"estF{i}()" for i in range(arquitetura.LIMIAR)) + "; }\n"
            ),
        )
        _, cont = arquitetura.ligacoes(arqs)
        # x.esc() é propriedade: não conta de novo; esc dentro de texto HTML conta
        self.assertEqual(cont[("compras-estoque", "nucleo")], 2)
        self.assertEqual(cont[("financeiro", "nucleo")], 2)
        self.assertEqual(cont[("financeiro", "compras-estoque")], arquitetura.LIMIAR)
        self.assertNotIn(("nucleo", "compras-estoque"), cont)
        bloco = arquitetura.gerar_bloco(arqs)
        # no desenho só a seta forte e sem número; a tabela com todas é local (#465)
        self.assertIn("m_financeiro --> m_compras_estoque", bloco)
        self.assertNotIn("m_compras_estoque --> m_nucleo", bloco)
        self.assertNotRegex(bloco, r"-->\|")
        self.assertNotIn("| `compras-estoque`", bloco)
        tabela = arquitetura.gerar_tabela(arqs)
        self.assertIn("| `compras-estoque` | `nucleo` | 2 |", tabela)
        self.assertIn("| `financeiro` | `nucleo` | 2 |", tabela)

    def test_contagem_que_muda_sem_cruzar_o_limiar_nao_mexe_no_diagrama(self):
        # o motivo do #465: mudar quantos nomes um módulo cita do outro não pode alterar o docs/arquitetura.md
        defs = "".join(f"function estF{i}(){{}}\n" for i in range(arquitetura.LIMIAR + 5))
        def com(n):
            return partes(compras_estoque=defs, financeiro="function v(){ " + " ".join(f"estF{i}();" for i in range(n)) + " }\n")
        a, b = com(arquitetura.LIMIAR), com(arquitetura.LIMIAR + 5)
        self.assertEqual(arquitetura.gerar_bloco(a), arquitetura.gerar_bloco(b))
        self.assertNotEqual(arquitetura.gerar_tabela(a), arquitetura.gerar_tabela(b))

    def test_nome_definido_em_dois_modulos_fica_de_fora(self):
        arqs = partes(nucleo="function fmt(){}\n", inicio="function fmt(){}\n", equipe="function v(){ fmt(); }\n")
        self.assertEqual(arquitetura.ligacoes(arqs)[1], {})

    def test_saida_estavel_e_bloco_trocado_so_entre_os_marcadores(self):
        arqs = partes(nucleo="function go(){}\n", inicio="function d(){ go(); }\n")
        b1 = arquitetura.gerar_bloco(arqs)
        self.assertEqual(b1, arquitetura.gerar_bloco(arqs))  # mesma entrada, mesma saída, byte a byte
        doc = arquitetura.aplicar(DOC_MIN, b1)
        self.assertEqual(arquitetura.aplicar(doc, b1), doc)  # rodar de novo não muda nada
        self.assertTrue(doc.startswith("# Arquitetura\n\nantes\n\n"))
        self.assertTrue(doc.endswith("\n\ndepois\n"))
        self.assertNotIn("velho", doc)
        with self.assertRaises(arquitetura.ErroArquitetura):
            arquitetura.aplicar("sem marcadores", b1)
        with self.assertRaises(arquitetura.ErroArquitetura):
            arquitetura.aplicar(DOC_MIN + arquitetura.INICIO, b1)

    def test_conferir_acusa_diagrama_desatualizado(self):
        arqs = partes(nucleo="function go(){}\n", inicio="function d(){ return 1; }\n")
        with tempfile.TemporaryDirectory() as tmp:
            doc = Path(tmp) / "arquitetura.md"
            doc.write_text(DOC_MIN, encoding="utf-8")
            self.assertIsNotNone(arquitetura.conferir(arqs, doc))
            self.assertTrue(arquitetura.gravar(arqs, doc))
            self.assertFalse(arquitetura.gravar(arqs, doc))
            self.assertIsNone(arquitetura.conferir(arqs, doc))
            # o código passou a chamar outro módulo e o diagrama não foi regenerado
            outros = partes(nucleo="function go(){}\n", inicio="function d(){ go(); }\n")
            erro = arquitetura.conferir(outros, doc)
            self.assertIn(arquitetura.REGENERAR, erro)
            # à mão no bloco também é acusado
            doc.write_text(doc.read_text(encoding="utf-8").replace("m_inicio[", "m_inicio2["), encoding="utf-8")
            self.assertIsNotNone(arquitetura.conferir(arqs, doc))

    def test_diagrama_do_repo_em_dia_e_com_todos_os_modulos(self):
        arqs = arquitetura.arquivos_do_src(RAIZ / "src")
        self.assertIsNone(arquitetura.conferir(arqs, arquitetura.DOC))
        # MAPA.md está fora do git (#401): gera o mapa em memória a partir do src/
        mods_mapa = re.findall(r"(?m)^## (\S+)$", mapa.gerar_mapa(arqs))
        bloco = arquitetura.gerar_bloco(arqs)
        for m in mods_mapa:
            self.assertIn(f"<b>{m}</b>", bloco)
            self.assertIn(m, arquitetura.DESCRICAO, f"módulo {m} sem frase em DESCRICAO")
        self.assertNotIn("(sem descrição)", bloco)


if __name__ == "__main__":
    unittest.main()

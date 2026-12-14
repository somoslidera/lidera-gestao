#!/usr/bin/env python3
"""Testes do MAPA.md (#201). Rodar: python3 tools/test_mapa.py"""
from __future__ import annotations

import re
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cortar  # noqa: E402
import mapa  # noqa: E402

RAIZ = Path(__file__).resolve().parent.parent
from test_cortar import pagina  # noqa: E402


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
        original = (RAIZ / "index.html").read_bytes()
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


if __name__ == "__main__":
    unittest.main()

// Itens do pedido do Cardápio Web -> vendas por produto. Puro (sem rede), testado em itens_test.ts:
//   deno test -A supabase/functions/cardapioweb-sync/

export const r2 = (v: number) => Math.round(v * 100) / 100;
export const r3 = (v: number) => Math.round(v * 1000) / 1000;
export const num = (v: any) => { const n = Number(v); return isFinite(n) ? n : 0; };
export const norm = (s: string) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

// ---------------- itens do pedido ----------------
// Itens viram vendas pelo nome (o Cardápio Web não manda código). Opções: as pagas e as que consomem estoque (pão, batata, hambúrguer do combo,
// refri) viram "Adicional · nome"; grupos de ponto da carne, guardanapo, gelo e observações ficam de fora.
export const GRUPO_IGNORAR = /ponto|guardanapo|gelo|observa|talher|precisa de/i;
export const GRUPO_ESTOQUE = /p[aã]o|batata|hamb|burg|refri|bebid|acompanh|escolha seu|selecione|sabor|molho|turbine|extra|adicion/i;
export type Item = { codigo: string; nome: string; qtd: number; valor: number };
// Regra da API (docs.cardapioweb.com): item.total_price = quantity × (unit_price + Σ option.quantity × option.unit_price),
// ou seja, o total do item JÁ inclui as opções; o combo vale a soma dos subitens. Para cada pedido somar o total uma vez só (#543):
//   · "Adicional · nome" fica com a receita da opção (unit_price × quantidade da opção × quantidade do item);
//   · o item fica com o total MENOS os adicionais que viraram linha (o preço base);
//   · subitem de combo entra só com a quantidade (para a ficha e o estoque); a receita fica no combo.
// O total_price da opção não existe no schema da API (só nos exemplos): só vale quando falta o unit_price.
// Sem total_price no item, o total é unit_price × qtd + opções + o total dos subitens (combo).
// Devolve { adicional, total }: o que foi para as linhas de adicional (quem chamou desconta do próprio item) e o total bruto dos itens.
export function coletarItens(items: any[], mult: number, acc: Map<string, Item>, comValor = true): { adicional: number; total: number } {
  let adicTotal = 0, brutoTotal = 0;
  for (const it of (items || [])) {
    const q = num(it.quantity) * mult; if (!(q > 0)) continue;
    const nome = String(it.name || "").trim(); if (!nome) continue;
    const k = norm(nome);
    const cur = acc.get(k) || { codigo: nome, nome, qtd: 0, valor: 0 };
    cur.qtd = r3(cur.qtd + q); acc.set(k, cur);
    let adic = 0, opcoes = 0;
    for (const op of (it.options || [])) {
      const oq = (num(op.quantity) || 1) * q;
      const v = num(op.unit_price) > 0 ? r2(num(op.unit_price) * oq) : r2(num(op.total_price) * q);
      opcoes = r2(opcoes + v);
      const g = String(op.option_group_name || "");
      if (GRUPO_IGNORAR.test(g)) continue;
      if (!(v > 0) && !GRUPO_ESTOQUE.test(g)) continue;
      const on = String(op.name || "").trim(); if (!on || /^(sem|nao|não) /i.test(on)) continue;
      const nk = "Adicional · " + on; const kk = norm(nk);
      const c2 = acc.get(kk) || { codigo: nk, nome: nk, qtd: 0, valor: 0 };
      c2.qtd = r3(c2.qtd + oq); c2.valor = r2(c2.valor + v); acc.set(kk, c2);
      adic = r2(adic + v);
    }
    let subTotal = 0;
    if (Array.isArray(it.items) && it.items.length) { const s = coletarItens(it.items, q, acc, false); adic = r2(adic + s.adicional); subTotal = s.total; } // combos
    const total = it.total_price != null ? num(it.total_price) : r2(num(it.unit_price) * q + opcoes + subTotal);
    if (comValor) {
      const base = r2(total - adic);
      if (base < 0) console.warn(`cardapioweb: adicionais (${adic}) acima do total do item "${nome}" (${total}); item fica com 0`);
      cur.valor = r2(cur.valor + Math.max(0, base));
    }
    adicTotal = r2(adicTotal + adic); brutoTotal = r2(brutoTotal + total);
  }
  return { adicional: adicTotal, total: brutoTotal };
}

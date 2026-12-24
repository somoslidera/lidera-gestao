// Teste local dos itens do Cardápio Web:  deno test -A supabase/functions/cardapioweb-sync/   (sem rede, sem banco)
// Regra da API (docs.cardapioweb.com, "Consultar detalhes do pedido"):
//   item.total_price = quantity × (unit_price + Σ option.quantity × option.unit_price)
// Ou seja, o total do item JÁ inclui as opções. O combo vale a soma dos subitens. (#543)
import { coletarItens, r2, type Item } from './itens.ts'

function igual(a: unknown, b: unknown, msg: string) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg}: esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)}`) }
const coletar = (items: any[], acc = new Map<string, Item>()) => { coletarItens(items, 1, acc); return acc }
const soma = (acc: Map<string, Item>) => r2([...acc.values()].reduce((s, x) => s + x.valor, 0))
const linha = (acc: Map<string, Item>, nome: string) => { const x = [...acc.values()].find((i) => i.nome === nome); return x ? { qtd: x.qtd, valor: x.valor } : null }

// Exemplo da própria documentação: 2 × (12,90 + 10 + 4 + 5 + 2×10) = 103,80
const HAMBURGUER_DOC = {
  name: 'Hamburguer', quantity: 2, unit_price: 12.9, total_price: 103.8, items: [],
  options: [
    { name: 'Brioche', quantity: 1, unit_price: 10, option_group_name: 'Tipo de pão' },
    { name: 'Bacon', quantity: 1, unit_price: 4, option_group_name: 'Adicionais Pagos' },
    { name: 'Latinha de Coca Cola', quantity: 1, unit_price: 5, option_group_name: 'Selecione o Refri' },
    { name: 'Guaraná Antarctica Zero', quantity: 2, unit_price: 10, option_group_name: 'Selecione o Refri' },
  ],
}

Deno.test('adicional pago entra uma vez só: soma por produto = total do item', () => {
  const acc = coletar([HAMBURGUER_DOC])
  igual(soma(acc), 103.8, 'soma das linhas')
  igual(linha(acc, 'Hamburguer'), { qtd: 2, valor: 25.8 }, 'item fica com o preço base')
  igual(linha(acc, 'Adicional · Bacon'), { qtd: 2, valor: 8 }, 'adicional com a receita dele')
  igual(linha(acc, 'Adicional · Brioche'), { qtd: 2, valor: 20 }, 'pão pago')
  igual(linha(acc, 'Adicional · Guaraná Antarctica Zero'), { qtd: 4, valor: 40 }, 'opção com quantidade 2 em item com quantidade 2')
})

Deno.test('opção de estoque sem preço: conta a quantidade, valor 0, item fica com o total', () => {
  const acc = coletar([{ name: 'X-Burger', quantity: 1, unit_price: 20, total_price: 20,
    options: [{ name: 'Pão australiano', quantity: 1, unit_price: 0, option_group_name: 'Escolha seu pão' }] }])
  igual(linha(acc, 'Adicional · Pão australiano'), { qtd: 1, valor: 0 }, 'quantidade para a baixa de estoque')
  igual(linha(acc, 'X-Burger'), { qtd: 1, valor: 20 }, 'item')
  igual(soma(acc), 20, 'soma')
})

Deno.test('opção paga de grupo ignorado continua dentro do item (não vira linha)', () => {
  const acc = coletar([{ name: 'X-Burger', quantity: 1, unit_price: 20, total_price: 21,
    options: [{ name: 'Talher descartável', quantity: 1, unit_price: 1, option_group_name: 'Precisa de talher?' }] }])
  igual(acc.size, 1, 'só o item')
  igual(linha(acc, 'X-Burger'), { qtd: 1, valor: 21 }, 'item com a opção ignorada')
})

Deno.test('combo não conta duas vezes: o combo fica com a receita, subitens só com a quantidade', () => {
  // combo = soma dos subitens: (12,90 + 4) + 5 = 21,90
  const acc = coletar([{ name: 'Combo Smash', kind: 'combo', quantity: 1, unit_price: 0, total_price: 21.9, options: [], items: [
    { name: 'Smash', quantity: 1, unit_price: 12.9, total_price: 16.9, options: [{ name: 'Bacon', quantity: 1, unit_price: 4, option_group_name: 'Adicionais' }] },
    { name: 'Refri lata', quantity: 1, unit_price: 5, total_price: 5, options: [] },
  ] }])
  igual(soma(acc), 21.9, 'soma das linhas = total do combo')
  igual(linha(acc, 'Combo Smash'), { qtd: 1, valor: 17.9 }, 'combo sem o adicional')
  igual(linha(acc, 'Adicional · Bacon'), { qtd: 1, valor: 4 }, 'adicional do subitem')
  igual(linha(acc, 'Smash'), { qtd: 1, valor: 0 }, 'subitem: quantidade para a ficha, sem receita')
  igual(linha(acc, 'Refri lata'), { qtd: 1, valor: 0 }, 'subitem')
})

Deno.test('combo sem total_price: o total sai da soma dos subitens', () => {
  const acc = coletar([{ name: 'Combo Smash', kind: 'combo', quantity: 1, unit_price: 0, options: [], items: [
    { name: 'Smash', quantity: 1, unit_price: 12.9, options: [{ name: 'Bacon', quantity: 1, unit_price: 4, option_group_name: 'Adicionais' }] },
    { name: 'Refri lata', quantity: 1, unit_price: 5, options: [] },
  ] }])
  igual(soma(acc), 21.9, 'soma = 12,90 + 4 + 5')
  igual(linha(acc, 'Combo Smash'), { qtd: 1, valor: 17.9 }, 'combo sem o adicional')
})

Deno.test('opção sem unit_price usa o total_price dela por unidade do item', () => {
  // suposição: o total_price da opção (fora do schema, só nos exemplos) vale para UMA unidade do item
  const acc = coletar([{ name: 'X-Burger', quantity: 2, unit_price: 20, total_price: 48,
    options: [{ name: 'Cheddar', quantity: 1, total_price: 4, option_group_name: 'Adicionais' }] }])
  igual(linha(acc, 'Adicional · Cheddar'), { qtd: 2, valor: 8 }, 'adicional')
  igual(soma(acc), 48, 'soma')
})

Deno.test('vários pedidos no mesmo acumulador somam certo', () => {
  const acc = coletar([HAMBURGUER_DOC])
  coletar([{ ...HAMBURGUER_DOC, quantity: 1, total_price: 51.9 }], acc)
  igual(soma(acc), 155.7, 'soma de 103,80 + 51,90')
  igual(linha(acc, 'Adicional · Bacon'), { qtd: 3, valor: 12 }, 'adicional acumulado')
})

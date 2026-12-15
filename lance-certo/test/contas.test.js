import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EXEMPLO, cenarios, comparar, custoDoConsorcio, custoDoFinanciamento, doEndereco, lerNumero, lerPlano, paraEndereco, valorDoBem } from '../src/comparar.js';
import { parcelaPrice, simularConsorcio, simularFinanciamento, taxaMensal } from '../src/consorcio.js';

const perto = (a, b, folga = 1e-6) => assert.ok(Math.abs(a - b) <= folga, `${a} deveria ser ${b}`);
const SIMPLES = {
  carta: 120_000, prazo: 100, taxa: 0.18, fundo: 0.02, reajuste: 0, lance: 0, embutido: 0, uso: 'prazo',
  esperaPorMes: 0, jurosAoAno: 0.12, parcelasFinanciamento: 100, entrada: 0.2, rendimento: 0,
};
const com = (mudancas) => ({ ...SIMPLES, ...mudancas });
const soma = (lista, campo) => lista.reduce((t, x) => t + x[campo], 0);

test('sem lance e sem reajuste: carta mais taxas, dividido pelo prazo', () => {
  const { meses, recebido } = simularConsorcio(SIMPLES, 40);
  assert.equal(meses.length, 100);
  for (const { parcela } of meses) perto(parcela, 1_440); // 120.000 × 1,20 ÷ 100
  perto(soma(meses, 'parcela'), 144_000);
  assert.deepEqual([recebido.credito, recebido.lanceDoBolso], [120_000, 0]);
  perto(meses.at(-1).saldo, 0);
});

test('o reajuste vem a cada 12 meses e sobe a carta e a parcela', () => {
  const { meses, recebido } = simularConsorcio(com({ reajuste: 0.1, prazo: 36 }), 25);
  const base = (120_000 * 1.2) / 36;
  for (const { mes, parcela } of meses) perto(parcela, base * 1.1 ** Math.floor((mes - 1) / 12));
  // Progressão geométrica: 12 parcelas por ano, três anos.
  perto(soma(meses, 'parcela'), (base * 12 * (1.1 ** 3 - 1)) / 0.1, 1e-5);
  perto(recebido.credito, 120_000 * 1.21);
});

test('lance de 30% com 10% embutidos, caso resolvido na mão', () => {
  // Depois de 20 parcelas faltam 120% − 24% = 96%. O lance paga 30% e sobram 66%.
  const prazo = simularConsorcio(com({ lance: 0.3, embutido: 0.1 }), 20);
  perto(prazo.recebido.credito, 108_000);
  perto(prazo.recebido.lanceDoBolso, 24_000);
  perto(prazo.recebido.lanceEmbutido, 12_000);
  perto(prazo.meses[19].saldo, 79_200);
  // Reduzindo o prazo, 66% ÷ 1,2% = 55 parcelas iguais às de antes.
  assert.equal(prazo.meses.length, 75);
  perto(prazo.meses.at(-1).parcela, 1_440);

  // Reduzindo a parcela, 66% ÷ 80 meses = 0,825% por mês.
  const parcela = simularConsorcio(com({ lance: 0.3, embutido: 0.1, uso: 'parcela' }), 20);
  assert.equal(parcela.meses.length, 100);
  perto(parcela.meses[20].parcela, 990);
  perto(soma(parcela.meses, 'parcela'), soma(prazo.meses, 'parcela'));
});

test('em qualquer mês e combinação, o que se paga fecha com o que se deve', () => {
  for (const uso of ['prazo', 'parcela']) {
    for (const [lance, embutido] of [[0, 0], [0.3, 0], [0.3, 0.3], [0.5, 0.2], [1, 0.6]]) {
      for (const mes of [1, 2, 13, 50, 99, 100]) {
        const plano = com({ uso, lance, embutido, reajuste: 0.07 });
        const { meses, recebido } = simularConsorcio(plano, mes);
        // Em percentual da carta de cada mês, parcelas mais lance somam 120%.
        const pago = meses.reduce((t, m) => t + m.parcela / m.carta, 0) + recebido.lanceTotal / recebido.carta;
        perto(pago, 1.2, 1e-9);
        perto(meses.at(-1).saldo, 0, 1e-4);
        perto(recebido.lanceTotal, recebido.lanceDoBolso + recebido.lanceEmbutido);
        assert.ok(meses.every((m) => m.parcela > 0 && m.saldo >= 0));
      }
    }
  }
});

test('contemplado no último mês, não há o que adiantar: carta inteira e nenhum lance', () => {
  const { recebido } = simularConsorcio(com({ lance: 0.3, embutido: 0.1 }), 100);
  perto(recebido.lanceTotal, 0);
  perto(recebido.credito, 120_000);
});

test('Price: parcela conhecida, saldo zerado e juros somados', () => {
  perto(parcelaPrice(100_000, 0.01, 60), 2_224.444768, 1e-5);
  assert.equal(parcelaPrice(1_200, 0, 12), 100);
  perto((1 + taxaMensal(0.12)) ** 12, 1.12, 1e-12);
  const { meses, parcela } = simularFinanciamento({ valor: 100_000, entrada: 20_000, jurosAoAno: 0.12, parcelas: 240 });
  perto(meses.at(-1).saldo, 0, 1e-5);
  perto(soma(meses, 'juros'), parcela * 240 - 80_000, 1e-5);
});

test('se o dinheiro rende o mesmo que os juros, financiar custa hoje o preço do bem', () => {
  // É a definição de juros: descontadas à própria taxa, as parcelas voltam ao valor financiado.
  const { hoje, valor } = custoDoFinanciamento(com({ rendimento: 0.12 }));
  perto(hoje, valor, 1e-5);
});

test('sem rendimento, o custo em dinheiro de hoje é a soma do que se paga', () => {
  const plano = com({ lance: 0.3, embutido: 0.1, esperaPorMes: 1_000, reajuste: 0.05 });
  for (const mes of [1, 13, 60, 100]) {
    const c = custoDoConsorcio(plano, mes);
    perto(c.hoje, c.desembolso, 1e-5);
  }
  perto(custoDoConsorcio(plano, 13).espera, 12 * 1_000 + 1_050);
});

test('a sobra da carta entra na conta, para comparar o mesmo bem', () => {
  const plano = com({ lance: 0.3, embutido: 0.1 });
  perto(valorDoBem(plano), 108_000);
  perto(custoDoConsorcio(plano, 20).sobra, 0);
  perto(custoDoConsorcio(plano, 100).sobra, 12_000);
  // Com e sem lance, o custo é a taxa e o fundo mais o bem: 108.000 + 24.000.
  perto(custoDoConsorcio(plano, 20).desembolso, 132_000);
  perto(custoDoConsorcio(plano, 100).desembolso, 132_000);
});

test('a leitura diz até que mês compensa, e o limite é exato', () => {
  const { plano } = lerPlano(EXEMPLO);
  const { leitura, porMes, financiamento } = comparar(plano);
  assert.equal(leitura.tipo, 'ate');
  assert.ok(porMes[leitura.mes - 1].hoje < financiamento.hoje);
  assert.ok(porMes[leitura.mes].hoje >= financiamento.hoje);
  assert.equal(comparar({ ...plano, esperaPorMes: 0, jurosAoAno: 0.5 }).leitura.tipo, 'todos');
  assert.equal(comparar({ ...plano, jurosAoAno: 0, esperaPorMes: 5_000 }).leitura.tipo, 'nenhum');
});

test('lance sobre a carta mais taxas é o mesmo que um lance maior sobre a carta', () => {
  const textos = { ...EXEMPLO, taxa: '18', fundo: '2', lance: '30', embutido: '10' };
  const { plano } = lerPlano({ ...textos, base: 'total' });
  perto(plano.lance, 0.36);
  perto(plano.embutido, 0.12);
  // 30% sobre 360.000 são 108.000. Sobre os 300.000 da carta, seriam 90.000.
  perto(simularConsorcio(plano, 1).recebido.lanceTotal, 108_000, 1e-6);
  perto(simularConsorcio(lerPlano(textos).plano, 1).recebido.lanceTotal, 90_000, 1e-6);
  const igual = lerPlano({ ...textos, lance: '36', embutido: '12' }).plano;
  perto(custoDoConsorcio(plano, 40).hoje, custoDoConsorcio(igual, 40).hoje, 1e-6);
  assert.match(lerPlano({ ...textos, taxa: '60', lance: '100', embutido: '60', base: 'total' }).erros.embutido, /90%/);
});

test('seguro incide sobre o que falta pagar, nos dois lados', () => {
  const plano = com({ seguro: 0.001, seguroFinanciamento: 0.001, jurosAoAno: 0 });
  const c = custoDoConsorcio(plano, 100), f = custoDoFinanciamento(plano);
  perto(c.meses[0].seguro, 144); // 144.000 × 0,1%
  perto(c.meses.at(-1).seguro, 1.44);
  // Saldo que cai em linha reta: 0,1% × 1.440 × (100 + 99 + ... + 1).
  perto(c.seguros, 0.001 * 1_440 * 5_050);
  perto(f.seguros, 0.001 * 960 * 5_050);
  perto(c.hoje, 144_000 + c.seguros, 1e-6);
  perto(f.desembolso, 120_000 + f.seguros, 1e-6);
  perto(custoDoConsorcio(SIMPLES, 100).seguros, 0);
});

test('o link guarda a simulação e ignora o que não conhece', () => {
  const textos = { ...EXEMPLO, carta: '85.000', lance: '12,5', uso: 'parcela', base: 'total' };
  assert.deepEqual(doEndereco(`#${paraEndereco(textos)}`), textos);
  assert.deepEqual(doEndereco(''), EXEMPLO);
  const estranho = doEndereco('#carta=<b>1</b>&__proto__=x&outro=1');
  assert.deepEqual(Object.keys(estranho), Object.keys(EXEMPLO));
  assert.ok(lerPlano(estranho).erros.carta);
});

test('cenários ficam dentro do prazo', () => {
  assert.deepEqual(cenarios(180).map((c) => c.mes), [18, 90, 180]);
  for (const prazo of [12, 13, 420]) for (const { mes } of cenarios(prazo)) assert.ok(mes >= 1 && mes <= prazo);
});

test('entrada de dados', () => {
  assert.deepEqual(['300.000', 'R$ 1.200,50', '0,5', '18%', '1.5', '-3', '', 'abc', '1e5'].map(lerNumero), [300_000, 1200.5, 0.5, 18, null, null, null, null, null]);
  const { erros } = lerPlano({ ...EXEMPLO, carta: '', prazo: '10,5', lance: '10', embutido: '20' });
  assert.deepEqual(Object.keys(erros).sort(), ['carta', 'embutido', 'prazo']);
  assert.match(erros.embutido, /parte do lance/);
  assert.equal(lerPlano({ ...EXEMPLO, prazo: '60,5' }).erros.prazo, 'O prazo é em meses inteiros.');
});

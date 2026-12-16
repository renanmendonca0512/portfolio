import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lerCarteira, lerData, lerDinheiro } from '../src/importar.js';

const TITULOS = 'Contrato;Consultor;Unidade;Segmento;Crédito;Vendida em;Cancelada em;vence_1;paga_1;vence_2;paga_2';
const ler = (linhas, data_base = '2026-06-30') => lerCarteira({ texto: [TITULOS, ...linhas].join('\r\n'), data_base });

test('lê a carteira, com parcelas, aspas e nomes iguais em unidades diferentes', () => {
  const { carteira, dataBase } = ler([
    '1;"Souza; Ana";Centro;Imóvel;R$ 250.000,00;10/01/2026;;10/01/2026;10/01/2026;10/02/2026;',
    '2;"Souza; Ana";Norte;SERVIÇOS;15000;2026-01-15;02/04/2026;;;;',
    ';;;;;;;;;;',
  ]);
  assert.equal(dataBase, '2026-06-30');
  assert.deepEqual(carteira.unidades, ['Centro', 'Norte']);
  assert.equal(carteira.consultores.length, 2);
  assert.deepEqual(carteira.cotas[0], {
    contrato: '1', consultor: 'Souza; Ana', unidade: 'Centro', segmento: 'imovel', credito: 250000, vendida_em: '2026-01-10', cancelada_em: null,
  });
  assert.equal(carteira.cotas[1].segmento, 'servicos');
  assert.deepEqual(carteira.parcelas, [
    { contrato: '1', numero: 1, vence_em: '2026-01-10', pago_em: '2026-01-10' },
    { contrato: '1', numero: 2, vence_em: '2026-02-10', pago_em: null },
  ]);
});

test('cada problema é apontado com a linha', () => {
  const casos = [
    ['1;Ana;A;barco;1;10/01/2026;;;;;', /Linha 2: segmento "barco"/],
    ['1;Ana;A;auto;0;10/01/2026;;;;;', /crédito "0"/],
    ['1;Ana;A;auto;1;31/02/2026;;;;;', /vendida_em "31\/02\/2026" não é uma data/],
    ['1;Ana;A;auto;1;;;;;;', /vendida_em "" não é uma data/],
    ['1;Ana;A;auto;1;10/07/2026;;;;;', /vendida_em é depois da data da posição/],
    ['1;Ana;A;auto;1;10/01/2026;09/01/2026;;;;', /cancelamento é antes da venda/],
    ['1;;A;auto;1;10/01/2026;;;;;', /consultor vazio/],
    ['1;Ana;A;auto;1;10/01/2026;;;10/01/2026;;', /paga_1 sem vence_1/],
  ];
  for (const [linha, mensagem] of casos) assert.throws(() => ler([linha]), { status: 400, message: mensagem }, linha);
  assert.throws(() => ler(['1;Ana']), /Linha 2/);
  assert.throws(() => ler([]), /nenhuma cota/);
  assert.throws(() => ler(Array(40).fill('x')), /E mais 25/);
  assert.throws(() => lerCarteira({ texto: 'contrato;consultor\n', data_base: '2026-06-30' }), /Faltam colunas.*unidade/);
  for (const corpo of [undefined, {}, { texto: 5, data_base: '2026-01-01' }, { texto: 'x', data_base: 7 }]) {
    assert.throws(() => lerCarteira(corpo), { status: 400 });
  }
});

test('dinheiro e datas nos dois formatos', () => {
  const valores = { '150.000,00': 150000, '150.000': 150000, '1.500.000,5': 1500000.5, 150000: 150000, '150000.50': 150000.5, 'R$ 10,00': 10 };
  for (const [texto, valor] of Object.entries(valores)) assert.equal(lerDinheiro(texto), valor, texto);
  for (const ruim of ['', '-5', '1,2,3', '1.50.000', 'mil', '1e9']) assert.equal(lerDinheiro(ruim), null, ruim);
  assert.equal(lerData('1/3/2026'), '2026-03-01');
  assert.equal(lerData('29/02/2026'), null);
});

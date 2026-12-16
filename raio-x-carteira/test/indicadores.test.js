import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { criarConsultas } from '../src/consultas.js';
import { popular } from '../src/popular.js';
import { SQL } from '../src/sql.js';
import { bancoDeTeste } from './apoio.js';

// Carteira pequena, com resultado conhecido. Data-base: 30/06/2026.
const cota = (contrato, vendida_em, cancelada_em, consultor = 'Ana') => ({
  consultor, unidade: consultor === 'Ana' ? 'A' : 'B', contrato, segmento: 'auto', credito: 100_000, vendida_em, cancelada_em,
});
const carteira = {
  unidades: ['A', 'B'],
  consultores: [{ nome: 'Ana', unidade: 'A' }, { nome: 'Beto', unidade: 'B' }],
  cotas: [
    cota('1', '2025-06-10', null),         // completou 12 meses ativa
    cota('2', '2025-06-15', '2025-08-01'), // cancelou no 2º mês
    cota('3', '2025-06-20', '2026-02-20'), // cancelou no 9º mês: passou do 6º
    cota('4', '2026-05-31', null),         // completa 1 mês exatamente na data-base
    cota('5', '2026-01-31', '2026-02-28', 'Beto'), // fevereiro curto: já é 1 mês completo
  ],
  parcelas: [
    { contrato: '1', numero: 1, vence_em: '2025-06-10', pago_em: '2025-06-10' },
    { contrato: '1', numero: 2, vence_em: '2025-07-10', pago_em: '2025-07-09' },
    { contrato: '3', numero: 1, vence_em: '2025-06-20', pago_em: '2025-06-20' },
    { contrato: '3', numero: 2, vence_em: '2025-07-20', pago_em: '2025-07-30' },
    { contrato: '3', numero: 3, vence_em: '2025-08-20', pago_em: null },
  ],
};
const SEM_FILTRO = { unidade: null, segmento: null, desde: null, consultor: null, safra: null };

let banco, consultas;
const indicador = (_, ...resto) => consultas.indicador(...resto);
const cancelamentos = (_, ...resto) => consultas.cancelamentos(...resto);
before(async () => {
  banco = await bancoDeTeste();
  consultas = criarConsultas(banco, SQL);
  await popular(banco, { senha: 'teste', usuarios: [], carteira, dataBase: '2026-06-30' });
});
after(() => banco.fechar());

test('permanência só conta cotas que já tiveram tempo de completar o período', async () => {
  const [r] = await indicador(banco, 'resumo', SEM_FILTRO);
  assert.equal(r.vendidas, 5);
  assert.equal(r.canceladas, 3);
  assert.equal(r.credito_cancelado, 300_000);
  // 12 meses: cotas 1, 2 e 3. Só a 1 ficou.
  assert.equal(r.base_12, 3);
  assert.ok(Math.abs(r.permanencia_12 - 1 / 3) < 1e-9);
});

test('cota nova fica fora da base de 6 meses', async () => {
  const [r] = await indicador(banco, 'resumo', { ...SEM_FILTRO, unidade: 1 });
  assert.equal(r.base_6, 3);
  assert.ok(Math.abs(r.permanencia_6 - 2 / 3) < 1e-9);
});

test('a curva divide pelos que começaram o mês ativos', async () => {
  const curva = await indicador(banco, 'curva', { ...SEM_FILTRO, unidade: 1 });
  const mes = (n) => curva.find((l) => l.mes === n);
  assert.deepEqual([mes(1).em_risco, mes(1).cancelamentos], [4, 0]);
  assert.deepEqual([mes(2).em_risco, mes(2).cancelamentos], [3, 1]);
  assert.deepEqual([mes(3).em_risco, mes(3).cancelamentos], [2, 0]);
  assert.deepEqual([mes(9).em_risco, mes(9).cancelamentos], [2, 1]);
});

test('venda no dia 31 completa um mês no último dia de fevereiro', async () => {
  const curva = await indicador(banco, 'curva', { ...SEM_FILTRO, unidade: 2 });
  assert.equal(curva.find((l) => l.mes === 1).cancelamentos, 0);
  assert.equal(curva.find((l) => l.mes === 2).cancelamentos, 1);
});

test('a curva e a lista de contratos concordam sobre o mês do cancelamento', async () => {
  const lista = await cancelamentos(banco, SEM_FILTRO);
  const mes = Object.fromEntries(lista.map((l) => [l.contrato, l.mes_de_vida]));
  assert.deepEqual(mes, { 2: 2, 3: 9, 5: 2 });
});

test('safra só mostra meses que ela inteira já completou', async () => {
  const safras = await indicador(banco, 'safras', SEM_FILTRO);
  assert.equal(safras.some((l) => l.safra === '2026-05' && l.mes === 1), true);
  assert.equal(safras.some((l) => l.safra === '2026-05' && l.mes === 2), false);
  const junho = safras.filter((l) => l.safra === '2025-06').at(-1);
  assert.equal(junho.mes, 12);
  assert.ok(Math.abs(junho.permanencia - 1 / 3) < 1e-9);
});

test('consultor com poucas vendas não é destacado', async () => {
  const linhas = await indicador(banco, 'consultores', SEM_FILTRO);
  const ana = linhas.find((l) => l.consultor === 'Ana');
  assert.equal(ana.vendas, 3);
  assert.equal(ana.situacao, 'poucas_vendas');
  // Wilson 95% para 1 em 3, conferido com a fórmula publicada.
  assert.ok(Math.abs(ana.minimo - 0.0615) < 0.001);
  assert.ok(Math.abs(ana.maximo - 0.7923) < 0.001);
});

test('atrasos ignoram quem cancelou antes do 3º mês', async () => {
  const linhas = await indicador(banco, 'atrasos', SEM_FILTRO);
  assert.deepEqual(
    linhas.map((l) => [l.parcelas_atrasadas, l.cotas, l.cancelamentos]),
    [[0, 1, 0], [2, 1, 1]],
  );
});

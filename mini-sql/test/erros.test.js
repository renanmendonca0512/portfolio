import assert from 'node:assert/strict';
import { test } from 'node:test';
import { apontar } from '../src/erro.js';
import { executar } from '../src/motor.js';

const tabelas = new Map([
  ['vendas', { colunas: [{ nome: 'id' }, { nome: 'credito' }, { nome: 'mes' }], linhas: [[1, 10, '2026-01'], [2, 0, '2026-02']] }],
  ['metas', { colunas: [{ nome: 'id' }, { nome: 'mes' }], linhas: [['1', '2026-01']] }],
]);

// Cada erro precisa dizer o que houve e apontar para o lugar certo.
const casos = [
  ['selec id from vendas', 'selec', /Esperava "SELECT"/],
  ['select id form vendas', 'vendas', /Esperava o fim/],
  ['select id from venda', 'venda', /Você quis dizer "vendas"/],
  ['select credto from vendas', 'credto', /Você quis dizer "credito"/],
  ['select id from vendas v join metas m on v.mes = m.mes', 'id from', /mais de uma tabela.*v\.id ou m\.id/],
  ['select v.id from vendas v join metas m on v.id = m.id', '= m.id', /número com texto/],
  ['select mes, count(*) from vendas', 'mes', /vários valores em cada grupo/],
  ['select id from vendas where count(*) > 1', '>', /HAVING/],
  ["select id from vendas where id = '1'", "= '1'", /comparar número com texto/],
  ['select id from vendas where id', 'id from', /Esperava uma condição/, 28],
  ['select id / credito from vendas', '/', /nullif/],
  ['select sum(mes) from vendas', 'sum', /só funciona com número/],
  ['select sum(count(*)) from vendas', 'sum', /dentro de outra/],
  ['select constructor(id) from vendas', 'constructor', /Função desconhecida/],
  ['select toString from vendas', 'toString', /não encontrada/],
  ['select round() from vendas', 'round', /de 1 a 2/],
  ["select 'aberto from vendas", "'aberto", /fechar as aspas/],
  ['select id from vendas order by 5', '5', /de 1 a 1/],
  ['select id from vendas limit 1.5', '1.5', /número inteiro/],
  ['select distinct id from vendas order by mes', 'mes', /DISTINCT/],
  ['select id from vendas where id not 3', '3', /IN, LIKE ou BETWEEN/],
  ['select id from (select id from vendas)', ')', /precisa de um apelido/, 38],
  ['select id from vendas where id in (select id, mes from vendas)', 'in (', /uma coluna só, e tem 2/],
  ['select id from vendas where id = (select id from vendas)', '(select', /trouxe 2 linhas/],
  ['select id from vendas v where id in (select id from metas where v.id = 1)', 'v.id', /não encontrada/],
  ['select id from vendas where mes in (select id from vendas)', 'in (', /comparar texto com número/],
  ['select id from vendas where row_number() over () = 1', 'row_number', /só pode ficar no SELECT/],
  ['select upper(mes) over () from vendas', 'upper', /não funciona com OVER/],
  ['select row_number(id) over () from vendas', 'row_number', /argumentos errados/],
  ['select count(distinct id) over () from vendas', 'count', /DISTINCT não funciona/],
  ['select row_number() from vendas', 'row_number', /Função desconhecida/],
  ['with t as (select id from vendas), t as (select 1) select * from t', 't as (select 1', /duas vezes/],
  ['with t as (select id from vendas) select credito from t', 'credito', /não encontrada/],
  ['select vendas.id from vendas, metas', ',', /Esperava o fim/],
];
for (const [sql, trecho, mensagem, pos = sql.indexOf(trecho)] of casos) {
  test(sql, () => assert.throws(() => executar(sql, tabelas), { name: 'ErroSql', message: mensagem, pos }));
}

test('aponta linha e coluna em consulta de várias linhas', () => {
  const sql = 'select id\nfrom vendas\nwhere crédito > 1';
  assert.deepEqual(apontar(sql, 28), { linha: 3, coluna: 7, trecho: 'where crédito > 1\n      ^' });
});

test('consulta absurda dá erro comum, sem derrubar o programa', () => {
  assert.throws(() => executar(`select ${'('.repeat(4900)}1${')'.repeat(4900)}`, tabelas), { name: 'ErroSql' });
  assert.throws(() => executar(`select ${'1+'.repeat(6000)}1`, tabelas), { name: 'ErroSql' });
});

test('junção sem igualdade em tabela grande é interrompida', () => {
  const linhas = Array.from({ length: 3000 }, (_, i) => [i]);
  const grande = new Map([['t', { colunas: [{ nome: 'x' }], linhas }]]);
  assert.throws(() => executar('select count(*) from t a join t b on a.x < b.x', grande), /2 milhões/);
});

test('LIKE com muitos % não trava', () => {
  const inicio = performance.now();
  executar(`select '${'a'.repeat(3000)}' like '${'%a'.repeat(30)}%b'`, tabelas);
  assert.ok(performance.now() - inicio < 1000);
});

test('a árvore mostrada não carrega as linhas da subconsulta', () => {
  const { arvore, plano } = executar('with t as (select id from vendas) select * from t where id in (select id from t)', tabelas);
  assert.ok(!JSON.stringify(arvore).includes('"linhas"'));
  assert.equal(plano.find((p) => p.nome === 'Guardar t').linhas, 2);
});

test('with, over e partition continuam valendo como nome de coluna', () => {
  const t = new Map([['t', { colunas: [{ nome: 'over' }, { nome: 'partition' }, { nome: 'with' }], linhas: [[1, 2, 3]] }]]);
  assert.deepEqual(executar('select over, partition, (with) from t where over = 1', t).linhas, [[1, 2, 3]]);
  assert.deepEqual(executar('select count(*) over from t', t).titulos, ['over']);
});

test('a consulta não altera a tabela de origem', () => {
  const antes = structuredClone(tabelas.get('vendas').linhas);
  executar('select * from vendas order by id desc limit 1', tabelas);
  assert.deepEqual(tabelas.get('vendas').linhas, antes);
});

test('acentos: ordem alfabética do português', () => {
  const nomes = new Map([['t', { colunas: [{ nome: 'nome' }], linhas: [['Zeca'], ['Álvaro'], ['Bento']] }]]);
  assert.deepEqual(executar('select nome from t order by nome', nomes).linhas.flat(), ['Álvaro', 'Bento', 'Zeca']);
});

test('arredonda 1,005 para 1,01', () => {
  assert.deepEqual(executar('select round(1.005, 2), round(-2.5), round(0.0000001, 2)', tabelas).linhas, [[1.01, -3, 0]]);
});

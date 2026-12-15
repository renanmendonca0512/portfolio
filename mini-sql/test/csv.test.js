import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decodificar, lerCsv, nomeDaTabela, paraCsv } from '../src/csv.js';

test('descobre o separador e os tipos', () => {
  const { colunas, linhas } = lerCsv('﻿nome;valor;cep\r\nAna;1.234,50;01310100\r\nBeto;20;\r\n');
  assert.deepEqual(colunas, [{ nome: 'nome', tipo: 'texto' }, { nome: 'valor', tipo: 'número' }, { nome: 'cep', tipo: 'texto' }]);
  assert.deepEqual(linhas, [['Ana', 1234.5, '01310100'], ['Beto', 20, null]]);
});

test('aspas protegem separador, aspas e quebra de linha', () => {
  const { linhas } = lerCsv('a,b\n"x, ""y""","linha 1\nlinha 2"\n');
  assert.deepEqual(linhas, [['x, "y"', 'linha 1\nlinha 2']]);
});

test('número longo demais continua texto, para não perder dígitos', () => {
  assert.deepEqual(lerCsv('doc\n12345678901234567\n').linhas, [['12345678901234567']]);
});

test('um valor fora do padrão deixa a coluna toda como texto', () => {
  assert.deepEqual(lerCsv('v,x\n1,a\nn/d,b\n').linhas, [['1', 'a'], ['n/d', 'b']]);
});

test('datas brasileiras viram aaaa-mm-dd, e uma impossível deixa tudo como texto', () => {
  const { colunas, linhas } = lerCsv('a;b;c;d\n25/03/2026;31/04/2026;2026-03-25;1/2/2026 10:30\n;01/01/2026;2024-02-29;\n');
  assert.deepEqual(colunas.map((c) => c.tipo), ['data', 'texto', 'data', 'data']);
  assert.deepEqual(linhas, [['2026-03-25', '31/04/2026', '2026-03-25', '2026-02-01 10:30'], [null, '01/01/2026', '2024-02-29', null]]);
});

test('lê o CSV antigo do Excel, em Windows-1252, e avisa quando é .xlsx', () => {
  assert.equal(decodificar(Uint8Array.from([0x4a, 0x6f, 0xe3, 0x6f])), 'João');
  assert.equal(decodificar(new TextEncoder().encode('João')), 'João');
  assert.throws(() => decodificar(Uint8Array.from([0x50, 0x4b, 3, 4])), /xlsx/);
});

test('diz qual registro está torto', () => {
  assert.throws(() => lerCsv('a,b\n1,2\n1,2,3\n'), /registro 3 tem 3 campos/);
  assert.throws(() => lerCsv(''), /vazio/);
  assert.throws(() => lerCsv('a\n"x'), /aspas/);
});

test('cabeçalho repetido ou vazio ganha nome próprio', () => {
  assert.deepEqual(lerCsv('a,A,,a_2\n1,2,3,4').colunas.map((c) => c.nome), ['a', 'A_2', 'coluna_3', 'a_2_2']);
});

test('nome de arquivo vira nome de tabela que dispensa aspas', () => {
  assert.equal(nomeDaTabela('Vendas 2026 (final).csv'), 'vendas_2026_final');
  assert.equal(nomeDaTabela('2026.csv'), 't_2026');
  assert.equal(nomeDaTabela('order.csv'), 't_order');
});

test('o que sai volta igual, e fórmula não chega viva ao Excel', () => {
  const csv = paraCsv(['nome', 'v'], [['a;b "c"', 1.5], ['=1+1', null]]);
  assert.deepEqual(lerCsv(csv).linhas, [['a;b "c"', 1.5], ["'=1+1", null]]);
});

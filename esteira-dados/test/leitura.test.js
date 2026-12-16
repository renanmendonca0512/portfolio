import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { examinar, lerRegistros, paraCsv, separar } from '../src/csv.js';
import { gerarCsv } from '../src/exemplo.js';
import { lerCabecalho, lerData, lerDinheiro, validar } from '../src/validar.js';

let pasta;
before(async () => { pasta = await mkdtemp(join(tmpdir(), 'esteira-teste-')); });
after(() => rm(pasta, { recursive: true, force: true }));

async function ler(...pedacos) {
  const registros = [];
  for await (const registro of separar(pedacos)) registros.push(registro);
  return registros;
}

test('aspas, separador e quebra de linha dentro do campo', async () => {
  assert.deepEqual(await ler('a;b\r\n"x;1";"diz ""oi""\r\nfim"\r\n\r\n;""\n'), [
    { linha: 1, campos: ['a', 'b'] },
    { linha: 2, campos: ['x;1', 'diz "oi"\r\nfim'] },
    { linha: 5, campos: ['', ''] },
  ]);
});

test('o resultado não depende de onde o arquivo foi cortado em pedaços', async () => {
  const texto = '﻿a,b\r\n"1\r\n2","""x"""\r\n3,"4"';
  const inteiro = await ler(texto);
  assert.equal(inteiro[0].campos[0], 'a');
  for (let corte = 1; corte < texto.length; corte++) {
    assert.deepEqual(await ler(texto.slice(0, corte), texto.slice(corte)), inteiro, `corte em ${corte}`);
  }
  assert.deepEqual(await ler(...texto), inteiro);
});

test('aspas sem fechar dão erro, e não engolem a memória', async () => {
  await assert.rejects(ler('a;b\n"x;1\n2;3\n'), /linha 2 abre aspas/);
  await assert.rejects(ler('a;b\n"x', 'y'.repeat(200_000)), /linha 2 é grande demais/);
});

test('reconhece UTF-8 e o Windows-1252 do Excel, mesmo com letra cortada ao meio', async () => {
  const casos = [['utf-8', Buffer.from('nome\nConceição\n')], ['windows-1252', Buffer.from('nome\nConceição\n', 'latin1')]];
  for (const [codificacao, conteudo] of casos) {
    const caminho = join(pasta, `${codificacao}.csv`);
    await writeFile(caminho, conteudo);
    const exame = await examinar(caminho);
    assert.equal(exame.codificacao, codificacao);
    const registros = [];
    for await (const r of lerRegistros(caminho, exame.codificacao)) registros.push(r.campos[0]);
    assert.deepEqual(registros, ['nome', 'Conceição']);
  }
  // Passa do tamanho do pedaço de leitura (64 KB), com as letras de 2 bytes desalinhadas.
  const grande = join(pasta, 'grande.csv');
  await writeFile(grande, `x${'ã'.repeat(50_000)}`);
  assert.equal((await examinar(grande)).codificacao, 'utf-8');
});

test('data no futuro é recusada, e a de hoje vale', () => {
  const linha = (venda, atualizado) => ({ linha: 2, campos: ['700001', 'Célia', 'auto', '1.000,00', venda, 'ativa', atualizado] });
  const hoje = '2026-12-16';
  assert.equal(validar(linha('16/12/2026', '16/12/2026'), hoje).registro.atualizado_em, hoje);
  assert.equal(validar(linha('01/02/2026', '01/02/2062'), hoje).motivo, 'data de atualização no futuro');
  assert.equal(validar(linha('17/12/2026', '17/12/2026'), hoje).motivo, 'data da venda no futuro; data de atualização no futuro');
});

test('cabeçalho em qualquer ordem, com acento e colunas a mais', () => {
  const { largura, posicoes } = lerCabecalho(['Obs', 'Situação', 'CONTRATO', 'cliente', 'segmento', 'Crédito', 'Data venda', 'atualizado em']);
  assert.equal(largura, 8);
  assert.deepEqual(posicoes, [2, 3, 4, 5, 6, 1, 7]);
  assert.throws(() => lerCabecalho(['contrato', 'cliente']), /Faltam colunas.*segmento/);
  assert.throws(() => lerCabecalho(['contrato', 'contrato', 'cliente', 'segmento', 'credito', 'data_venda', 'situacao', 'atualizado_em']), /repetidas/);
});

test('dinheiro no formato brasileiro, e só nele', () => {
  const casos = {
    '150.000,00': '150000.00', '150000': '150000.00', 'R$ 1.234,5': '1234.50', '0,01': '0.01', '1.500': '1500.00',
    '150000.00': null, '1.50': null, '1,234.50': null, '-5,00': null, '0,00': null, '': null, '1e5': null, '999.999.999,00': null,
  };
  for (const [texto, certo] of Object.entries(casos)) assert.equal(lerDinheiro(texto), certo, texto);
});

test('datas que não existem são recusadas', () => {
  const casos = {
    '29/02/2024': '2024-02-29', '2025-12-31': '2025-12-31',
    '29/02/2025': null, '31/04/2025': null, '12/31/2025': null, '1/2/2025': null, '00/01/2025': null, '01/01/0025': null, '': null,
  };
  for (const [texto, certo] of Object.entries(casos)) assert.equal(lerData(texto), certo, texto);
});

test('a linha recusada diz todos os motivos de uma vez', () => {
  const { motivo } = validar({ linha: 2, campos: ['12', '', 'barco', 'x', '31/02/2025', 'sumiu', 'ontem'] });
  assert.equal(motivo.split(';').length, 7);
  const boa = validar({ linha: 9, campos: ['700001', ' Célia ', 'IMÓVEL', '1.000,10', '01/02/2025', 'Ativa', '2025-03-01'] });
  assert.deepEqual(boa.registro, {
    linha: 9, contrato: '700001', cliente: 'Célia', segmento: 'imovel', credito: '1000.10',
    data_venda: '2025-02-01', situacao: 'ativa', atualizado_em: '2025-03-01',
  });
});

test('o CSV de saída não vira fórmula no Excel', () => {
  assert.equal(paraCsv([['=1+1', '@x', 'a;b', 'diz "oi"']]), '﻿\'=1+1;\'@x;"a;b";"diz ""oi"""\r\n');
});

test('o arquivo de exemplo é sempre igual', () => {
  assert.equal(gerarCsv({ linhas: 300 }).texto, gerarCsv({ linhas: 300 }).texto);
});

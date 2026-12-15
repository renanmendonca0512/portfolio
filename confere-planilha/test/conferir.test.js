import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lerArquivo, paraCsv } from '../src/arquivo.js';
import { conferirCpf, conferirData, conferirTelefone, conferirTexto } from '../src/campos.js';
import { REGRAS, aplicar, aplicarNoCabecalho, conferir, descobrirTipos, relatorio, temCorrecao } from '../src/conferir.js';
import { HOJE_DO_EXEMPLO as HOJE, gerarExemplo } from '../src/exemplo.js';

const bytes = (texto) => new TextEncoder().encode(texto);
const abrir = (texto) => lerArquivo(bytes(texto));
const tudo = (texto, hoje = HOJE) => {
  const tabela = abrir(texto);
  const tipos = descobrirTipos(tabela, hoje);
  return { tabela, tipos, ...conferir(tabela, tipos, hoje) };
};
const aceitar = (achados) => new Set(achados.filter(temCorrecao).map((a) => a.id));
const comparavel = (lista) => lista.map((a) => `${a.linha} ${a.coluna} ${a.regra}`).sort();

// O exemplo tem gabarito: sabemos cada erro plantado e como era a planilha antes deles.
test('acha todos os erros plantados, e nenhum a mais, em 20 planilhas diferentes', () => {
  for (let semente = 1; semente <= 20; semente++) {
    const { csv, plantados } = gerarExemplo(semente);
    assert.deepEqual(comparavel(tudo(csv).achados), comparavel(plantados), `semente ${semente}`);
  }
});

test('com tudo aceito, a planilha volta a ser a original sem erros', () => {
  const { csv, limpas, plantados } = gerarExemplo();
  const { tabela, achados } = tudo(csv);
  const corrigidas = aplicar(tabela.linhas, achados, aceitar(achados));
  assert.equal(corrigidas.length, limpas.length);
  const semConserto = new Set(plantados.filter((p) => !temCorrecao(p)).map((p) => `${p.linha} ${p.coluna}`));
  limpas.slice(0, 60).forEach((linha, l) => linha.forEach((certo, c) => {
    if (!semConserto.has(`${l} ${c}`)) assert.equal(corrigidas[l][c], certo, `linha ${l}, coluna ${c}`);
  }));
});

test('conferir de novo o arquivo corrigido não acha mais nada para corrigir', () => {
  const { tabela, achados } = tudo(gerarExemplo().csv);
  const saida = paraCsv(tabela.cabecalho, aplicar(tabela.linhas, achados, aceitar(achados)), tabela.separador);
  assert.deepEqual(tudo(saida).achados.filter(temCorrecao), []);
});

test('recusar deixa a célula como estava, e o original nunca muda', () => {
  const { tabela, achados } = tudo(gerarExemplo().csv);
  const antes = structuredClone(tabela.linhas);
  assert.deepEqual(aplicar(tabela.linhas, achados, new Set()), antes);
  aplicar(tabela.linhas, achados, aceitar(achados));
  assert.deepEqual(tabela.linhas, antes);
  const um = achados.find((a) => a.regra === 'cpf-formato');
  const so = aplicar(tabela.linhas, achados, new Set([um.id]));
  const mudaram = so.flatMap((linha, l) => linha.map((v, c) => [l, c, v])).filter(([l, c, v]) => antes[l][c] !== v);
  assert.deepEqual(mudaram, [[um.linha, um.coluna, um.depois]]);
});

test('CPF', () => {
  const casos = {
    '111.444.777-35': [undefined], '11144477735': ['cpf-formato', '111.444.777-35'], ' 111.444.777-35': ['cpf-formato', '111.444.777-35'],
    191: ['cpf-invalido'], 12345679: ['cpf-invalido'], '012.345.678-90': [undefined], '1234567-890': ['cpf-formato', '012.345.678-90'],
    '111.444.777-36': ['cpf-invalido'], '111.111.111-11': ['cpf-invalido'], '111.444.777-3X': ['cpf-invalido'], '11.222.333/0001-81': ['cpf-invalido'],
    // Com zero na frente é um CPF válido: o Excel apagou o zero.
    1234567890: ['cpf-formato', '012.345.678-90'],
  };
  for (const [texto, [regra, depois]] of Object.entries(casos)) {
    const r = conferirCpf(texto);
    assert.deepEqual([r.regra, r.depois], [regra, depois], texto);
  }
  assert.match(conferirCpf('11.222.333/0001-81').motivo, /CNPJ/);
});

test('telefone', () => {
  const casos = {
    '(11) 91234-5678': [undefined], '(11) 3234-5678': [undefined], 11912345678: ['telefone-formato', '(11) 91234-5678'],
    '+55 11 91234-5678': ['telefone-formato', '(11) 91234-5678'], '011 91234 5678': ['telefone-formato', '(11) 91234-5678'],
    '(11) 8234-5678': ['telefone-formato', '(11) 98234-5678'], '55 91234-5678': ['telefone-formato', '(55) 91234-5678'],
    '5555912345678': ['telefone-formato', '(55) 91234-5678'], '+351 912 345 678': [undefined],
    '91234-5678': ['telefone-invalido'], '(20) 91234-5678': ['telefone-invalido'], '(11) 81234-5678': ['telefone-invalido'], '(11) 1234-5678': ['telefone-invalido'],
    '(11) 99999-9999': ['telefone-invalido'], 'não tem': ['telefone-invalido'], '11912345678 / 11912345679': ['telefone-invalido'], 119: ['telefone-invalido'],
  };
  for (const [texto, [regra, depois]] of Object.entries(casos)) {
    const r = conferirTelefone(texto);
    assert.deepEqual([r.regra, r.depois], [regra, depois], texto);
  }
});

test('data', () => {
  const casos = {
    '25/03/2026': [undefined], '03/25/2026': ['data-trocada', '25/03/2026'], '5/3/26': ['data-formato', '05/03/2026'], '05/03/85': ['data-formato', '05/03/1985'],
    '2026-03-25': ['data-formato', '25/03/2026'], '2026-03-25T14:30': ['data-formato', '25/03/2026 14:30'], '25.03.2026': ['data-formato', '25/03/2026'],
    46106: ['data-formato', '25/03/2026'], 45351: ['data-formato', '29/02/2024'], '29/02/2024': [undefined], '29/02/2026': ['data-impossivel'], '31/04/2026': ['data-impossivel'], '00/05/2026': ['data-impossivel'],
    '13/13/2026': ['data-impossivel'], '10/05/0206': ['data-impossivel'], 'amanhã': ['data-impossivel'], '2026-13-01': ['data-impossivel'],
    // 5 de novembro ainda não chegou, e 11 de maio já passou. Já 20/11 não tem outra leitura.
    '05/11/2026': ['data-futura', '11/05/2026'], '20/11/2026': [undefined], '05/11/2025': [undefined], '11/05/2026 09:00': [undefined],
  };
  for (const [texto, [regra, depois]] of Object.entries(casos)) {
    const r = conferirData(texto, HOJE);
    assert.deepEqual([r.regra, r.depois], [regra, depois], texto);
  }
  assert.equal(conferirData('29/02/2026', HOJE).motivo, 'Fevereiro de 2026 tem 28 dias.');
});

test('texto: espaços saem, quebra de linha fica e fórmula é desarmada', () => {
  assert.equal(conferirTexto(' a  b ').depois, 'a b');
  assert.equal(conferirTexto('duas\nlinhas').regra, undefined);
  assert.equal(conferirTexto('=HYPERLINK("http://x")').depois, '\'=HYPERLINK("http://x")');
  assert.equal(conferirTexto('@SOMA(A1)').regra, 'formula');
  for (const normal of ['-5', '+3,5', '- item', 'a=b', '-']) assert.notEqual(conferirTexto(normal).regra, 'formula', normal);
});

test('fórmula disfarçada com + ou - é desarmada, e número ou texto comum passa', () => {
  const formulas = ['+1+HYPERLINK("http://x";"a")', "-2+3+cmd|' /C calc'!A0", '+1+A1', '-1*$B$2', ' =1+1', '\t=1+1', '- SOMA(A1)', '+5+Plan2!A1'];
  for (const texto of formulas) {
    assert.equal(conferirTexto(texto).regra, 'formula', texto);
    assert.equal(conferirTexto(texto).depois, `'${texto.trim()}`, texto);
  }
  for (const normal of ['+55 11 91234-5678', '-10% de desconto', '- ligar às 10h', '-1.234,56', '+1 cota', '- muito bom!']) {
    assert.notEqual(conferirTexto(normal).regra, 'formula', normal);
  }
});

test('fórmula é achada no título, em coluna de CPF e em linha torta', () => {
  const { tabela, achados } = tudo('Nome;CPF;=1+1\nAna;111.444.777-35;a\nBia;@SOMA(A1);b\nCaio;+1+A1\n');
  assert.deepEqual(achados.filter((a) => a.regra === 'formula').map((a) => [a.linha, a.coluna]), [[-1, 2], [1, 1], [2, 1]]);
  const aceitos = aceitar(achados);
  const saida = paraCsv(aplicarNoCabecalho(tabela.cabecalho, achados, aceitos), aplicar(tabela.linhas, achados, aceitos));
  assert.equal(saida, "\ufeffNome;CPF;'=1+1\r\nAna;111.444.777-35;a\r\nBia;'@SOMA(A1);b\r\nCaio;'+1+A1\r\n");
  assert.equal(tabela.cabecalho[2], '=1+1');
});

test('leitura do CSV: aspas, campo vazio no fim e quebras de linha', () => {
  const linhas = (texto) => abrir(`a;b;c\n${texto}`).linhas;
  assert.deepEqual(linhas('1;;3'), [['1', '', '3']]);
  assert.deepEqual(linhas('1;2;'), [['1', '2', '']]);
  assert.deepEqual(linhas('1;2;\r\n4;5;6\r\n'), [['1', '2', ''], ['4', '5', '6']]);
  assert.deepEqual(linhas('"x;y";"a""b";"l1\nl2"\r7;8;9'), [['x;y', 'a"b', 'l1\nl2'], ['7', '8', '9']]);
  assert.deepEqual(linhas('5" de cano;"";z'), [['5" de cano', '', 'z']]);
  assert.deepEqual(linhas('1;2;3\n\n4;5;6'), [['1', '2', '3'], [''], ['4', '5', '6']]);
});

test('descobre o tipo pelo conteúdo, e o título sozinho não engana', () => {
  const { tipos } = tudo('Documento;Tipo de telefone;Contato;Quando;Valor\n111.444.777-35;celular;(11) 91234-5678;25/03/2026;10,50\n');
  assert.deepEqual(tipos, ['cpf', 'texto', 'telefone', 'data', 'texto']);
});

test('linha com colunas a mais é avisada uma vez e fica como está', () => {
  const { achados, tabela } = tudo('Nome;CPF\nAna;111.444.777-35\nBruno;Silva;123\n;\nCarla\n');
  assert.deepEqual(achados.map((a) => [a.regra, a.linha]), [['campos', 1], ['campos', 3]]);
  assert.deepEqual(aplicar(tabela.linhas, achados, aceitar(achados)), tabela.linhas);
});

test('lê Windows-1252, mantém o separador e recusa o que não é CSV', () => {
  const antigo = lerArquivo(Uint8Array.from([...'Nome,Cidade\nJo'].map((c) => c.charCodeAt(0)).concat([0xe3], [...'o,"S, P"\n'].map((c) => c.charCodeAt(0)))));
  assert.equal(antigo.codificacao, 'Windows-1252');
  assert.deepEqual(antigo.linhas, [['João', 'S, P']]);
  assert.equal(paraCsv(antigo.cabecalho, antigo.linhas, antigo.separador), '﻿Nome,Cidade\r\nJoão,"S, P"\r\n');
  assert.equal(abrir('﻿a;b\n1;2').cabecalho[0], 'a');
  const recusados = { 'PK\u0003\u0004': /xlsx/, '': /vazio/, 'so uma\n1': /uma coluna/, 'a;b\n': /só tem o cabeçalho/, 'a;b\n"1;2': /aspas/, 'a\0b': /texto simples/ };
  for (const [conteudo, mensagem] of Object.entries(recusados)) assert.throws(() => abrir(conteudo), mensagem);
});

test('o relatório conta o destino de cada achado e não leva fórmula', () => {
  const { tabela, achados } = tudo(gerarExemplo().csv);
  const aceitos = new Set(achados.filter((a) => a.regra === 'linha-repetida' || a.regra === 'formula').map((a) => a.id));
  const { cabecalho, linhas } = relatorio(tabela.cabecalho, achados, aceitos);
  assert.equal(linhas.length, achados.length);
  for (const linha of linhas) assert.equal(linha.length, cabecalho.length);
  const de = (nome) => linhas.find((l) => l[2] === nome);
  assert.equal(de('Linha repetida').at(-1), 'linha removida');
  // O que havia para corrigir numa linha removida também consta como removido.
  assert.equal(linhas.filter((l) => l.at(-1) === 'linha removida').length, 3);
  assert.equal(de('CPF inválido').at(-1), 'para revisar');
  assert.equal(de('CPF fora do padrão').at(-1), 'recusado, ficou como estava');
  assert.equal(de('Texto que vira fórmula')[3], "'=1+1");
  assert.ok(linhas.flat().every((v) => !/^[=+@-]/.test(v)));
});

test('20 mil linhas em poucos segundos', () => {
  const { csv } = gerarExemplo(3, 20_000);
  const inicio = performance.now();
  tudo(csv);
  assert.ok(performance.now() - inicio < 15_000);
});

test('toda regra usada existe na lista', () => {
  const ids = new Set(REGRAS.map((r) => r.id));
  for (const { regra } of gerarExemplo().plantados) assert.ok(ids.has(regra), regra);
});

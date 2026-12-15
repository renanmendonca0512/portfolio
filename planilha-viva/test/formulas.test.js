import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { NOMES } from '../src/funcoes.js';
import { ajustar } from '../src/lexico.js';
import { Planilha } from '../src/planilha.js';
import { ehErro, mostrar } from '../src/valores.js';

const DADOS = {
  A1: '10', A2: '20', A3: '30', A4: 'texto', A5: '', A6: '=1/0',
  B1: 'Ana', B2: 'Bruno', B3: 'ana', C1: '1,5', C2: '2,5', C3: '10%', D1: 'VERDADEIRO',
};

function conta(formula, dados = DADOS) {
  const p = new Planilha();
  p.editar({ ...dados, Z60: formula });
  const v = p.valor('Z60');
  return ehErro(v) ? v.codigo : v;
}

// Resultados conferidos com o comportamento documentado do Excel em português.
const casos = {
  contas: {
    '=1+2*3': 7, '=(1+2)*3': 9, '=10/4': 2.5, '=2^3^2': 64, '=-2^2': 4, '=2^-1': 0.5, '=50%': 0.5, '=200*10%': 20,
    '=1,5+1,5': 3, '= 1 + 1 ': 2, '=--5': 5, '=3-2-1': 0, '="5"+1': 6, '=VERDADEIRO+1': 2, '=A5': 0, '=A5+1': 1,
    '=0,1+0,2=0,3': true, '="a"&1,5&VERDADEIRO': 'a1,5VERDADEIRO', '="diz ""oi"""': 'diz "oi"',
  },
  comparacoes: {
    '=1<2': true, '=2<=2': true, '=1<>1': false, '="ana"="ANA"': true, '="a"<"b"': true, '=A5=0': true, '=A5=""': true,
    '="10"=10': false, '=9999<"a"': true, '=1+1=2': true,
  },
  funcoes: {
    '=SOMA(A1:A5)': 60, '=SOMA(A1:A5)*2': 120, '=soma(A1;A2;5)': 35, '=SOMA(A1:A2;A3)': 60, '=MÉDIA(A1:A4)': 20, '=MEDIA(A1:A4)': 20,
    '=MÍNIMO(A1:A3)': 10, '=MÁXIMO(A1:A3;99)': 99, '=MÍNIMO(A5)': 0, '=CONT.NÚM(A1:A5)': 3, '=CONT.VALORES(A1:A5)': 4,
    '=SE(A1>5;"sim";"não")': 'sim', '=SE(A1>50;"sim";"não")': 'não', '=SE(FALSO;1)': false, '=SE(VERDADEIRO;1;1/0)': 1,
    '=SEERRO(A6;0)': 0, '=SEERRO(A1;0)': 10, '=E(A1=10;A2=20)': true, '=E(A1=10;A2=0)': false, '=OU(FALSO;A1=10)': true, '=NÃO(D1)': false,
    '=ARRED(1,005;2)': 1.01, '=ARRED(2,5)': 3, '=ARRED(-2,5)': -3, '=ARRED(1234;-2)': 1200, '=ABS(-3)': 3, '=INT(-1,5)': -2, '=MOD(-3;2)': 1,
    '=RAIZ(16)': 4, '=CONCATENAR(B1;" ";A1)': 'Ana 10', '=NÚM.CARACT("maçã")': 4, '=MAIÚSCULA("ç")': 'Ç', '=minuscula("Ç")': 'ç',
    '=CONT.SE(A1:A3;">=20")': 2, '=CONT.SE(B1:B3;"ANA")': 2, '=CONT.SE(A1:A5;10)': 1, '=CONT.SE(B1:B3;"<>ana")': 1,
    '=SOMASE(B1:B3;"ana";A1:A3)': 40, '=SOMASE(A1:A3;">10")': 50,
    '=PROCV(20;A1:B3;2;FALSO)': 'Bruno', '=PROCV(20;A1:B3;2)': 'Bruno', '=SOMA(C1:C3)': 4.1,
    '=CONT.SE(B1:B3;"an*")': 2, '=CONT.SE(B1:B3;"?na")': 2, '=CONT.SE(B1:B3;"*n*")': 3, '=CONT.SE(B1:B3;"<>an*")': 1, '=CONT.SE(A1:A5;"*")': 1,
    '=CONT.SE(B1:B3;"a~*")': 0, '=SOMASE(B1:B3;"*a";A1:A3)': 40, '=PROCV("br*";B1:C3;2)': 2.5,
    '=CONT.SES(B1:B3;"ana";A1:A3;">10")': 1, '=SOMASES(A1:A3;B1:B3;"an*";C1:C3;"<1")': 30, '=SOMASES(A1:A3;B1:B3;"x")': 0,
    '=CORRESP("bruno";B1:B3)': 2, '=CORRESP(30;A1:A3;0)': 3, '=ÍNDICE(A1:B3;2;2)': 'Bruno', '=INDICE(A1:A3;3)': 30, '=ÍNDICE(A1:C1;3)': 1.5,
    '=ÍNDICE(A1:A3;CORRESP("Bruno";B1:B3))': 20, '=ESQUERDA("consórcio";4)': 'cons', '=ESQUERDA("abc")': 'a', '=DIREITA(1234;2)': '34', '=DIREITA("abc";0)': '',
    '=EXT.TEXTO("11987654321";3;5)': '98765', '=EXT.TEXTO("abc";9;2)': '', '=ARRUMAR("  Ana   Lima ")': 'Ana Lima',
  },
  erros: {
    '=1/0': '#DIV/0!', '=A6+1': '#DIV/0!', '=SOMA(A1:A6)': '#DIV/0!', '=MÉDIA(A4:A5)': '#DIV/0!', '=MOD(1;0)': '#DIV/0!',
    '=NADA(1)': '#NOME?', '=nada': '#NOME?', '="a"+1': '#VALOR!', '=A4*2': '#VALOR!', '=SOMA("a")': '#VALOR!', '=A1:A3': '#VALOR!',
    '=SE(1)': '#VALOR!', '=ABS(1;2)': '#VALOR!', '=AA1': '#REF!', '=A61': '#REF!', '=SOMA(A1:A99)': '#REF!', '=#REF!+1': '#REF!',
    '=PROCV("x";A1:B3;2)': '#N/D', '=PROCV(10;A1:B3;5)': '#VALOR!', '=PROCV(10;A1:B3;2;VERDADEIRO)': '#VALOR!',
    '=RAIZ(-1)': '#NÚM!', '=10^400': '#NÚM!', '=Z60': '#CICLO!', '=SOMASE(A1:A3;1;B1:B2)': '#VALOR!',
    '=SOMASES(A1:A3;B1:B2;"x")': '#VALOR!', '=CONT.SES(A1:A3;1;B1:B3)': '#VALOR!', '=CORRESP("x";B1:B3)': '#N/D', '=CORRESP(10;A1:A3;1)': '#VALOR!',
    '=ÍNDICE(A1:B3;4;1)': '#REF!', '=ÍNDICE(A1:B3;0;1)': '#VALOR!', '=ESQUERDA("a";-1)': '#VALOR!', '=EXT.TEXTO("a";0;1)': '#VALOR!', '=ESQUERDA(A6)': '#DIV/0!',
  },
};
for (const [grupo, lista] of Object.entries(casos)) {
  test(`${grupo}: ${Object.keys(lista).length} fórmulas com resultado conhecido`, () => {
    for (const [formula, certo] of Object.entries(lista)) {
      const v = conta(formula);
      if (typeof certo === 'number' && typeof v === 'number') assert.ok(Math.abs(v - certo) < 1e-12, `${formula} deu ${v}, e não ${certo}`);
      else assert.strictEqual(v, certo, formula);
    }
  });
}

test('PGTO bate com a fórmula da tabela Price', () => {
  const [taxa, n, valor] = [0.01, 60, 100_000];
  assert.ok(Math.abs(conta('=PGTO(1%;60;100000)') + (valor * taxa) / (1 - (1 + taxa) ** -n)) < 1e-6);
  assert.equal(conta('=PGTO(0;10;1000)'), -100);
  assert.equal(conta('=PGTO(1%;0;1000)'), '#NÚM!');
});

test('fórmula quebrada diz onde está o problema', () => {
  const casosDeErro = {
    '=1+': [/incompleta/, 3], '=(1+2': [/Falta "\)"/, 5], '=1 2': [/"2" está fora/, 3], '="abc': [/aspas/, 1], '=1@2': [/"@"/, 2],
    '=SOMA(1;)': [/"\)" está fora/, 8], '=1.5': [/"\."/, 2], '=A1:': [/última célula/, 4], '=*2': [/"\*" está fora/, 1],
  };
  for (const [formula, [mensagem, posicao]] of Object.entries(casosDeErro)) {
    const p = new Planilha();
    p.editar({ A1: formula });
    assert.equal(p.valor('A1').codigo, '#ERRO!', formula);
    assert.match(p.problema('A1').mensagem, mensagem, formula);
    assert.equal(p.problema('A1').posicao, posicao, formula);
  }
});

test('fórmula feita para travar é recusada sem travar', () => {
  for (const formula of [`=${'('.repeat(1_900)}1`, `=${'-'.repeat(1_900)}1`, `=${'1+'.repeat(5_000)}1`, `=${'SE('.repeat(600)}1`]) {
    const inicio = performance.now();
    assert.equal(conta(formula), '#ERRO!');
    assert.ok(performance.now() - inicio < 500);
  }
});

// Uma expressão regular faz a mesma coisa de outro jeito. Padrões curtos, sorteados.
test('curingas: 3.000 padrões sorteados dão o mesmo que uma expressão regular', () => {
  let semente = 5;
  const inteiro = (n) => { semente = (semente * 48_271) % 2_147_483_647; return semente % n; };
  const sortear = (letras, maximo) => Array.from({ length: inteiro(maximo + 1) }, () => letras[inteiro(letras.length)]).join('');
  for (let i = 0; i < 3_000; i++) {
    const texto = sortear('ab', 8), padrao = `${sortear('ab*?', 6)}*`;
    const certo = new RegExp(`^${padrao.replaceAll('*', '.*').replaceAll('?', '.')}$`).test(texto);
    // O texto começa com "=" na fórmula, e não na célula: assim "" também é testado.
    assert.equal(conta(`=CONT.SE(A1;"${padrao}")`, { A1: `="${texto}"` }), Number(certo), `${texto} com ${padrao}`);
  }
});

test('curinga feito para travar responde na hora', () => {
  const inicio = performance.now();
  assert.equal(conta(`=CONT.SE(A1;"${'*a'.repeat(200)}b")`, { A1: 'a'.repeat(1_500) }), 0);
  assert.ok(performance.now() - inicio < 500);
});

test('o número de funções no README é o verdadeiro', () => {
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  assert.match(readme, new RegExp(`${NOMES.length} funções`));
});

test('nomes do JavaScript não são funções da planilha', () => {
  for (const nome of ['constructor', 'toString', '__proto__', 'eval', 'alert', 'hasOwnProperty']) {
    assert.equal(conta(`=${nome}("1")`), '#NOME?', nome);
  }
});

test('o que se digita vira número, texto ou lógico', () => {
  const entradas = {
    '1.234,56': 1234.56, '-5': -5, '10%': 0.1, ',5': 0.5, '1.5': '1.5', '12/05': '12/05', "'007": '007', '007': 7, falso: false, '=': '=', 'R$ 5': 'R$ 5', '-': '-', '%': '%',
  };
  for (const [texto, certo] of Object.entries(entradas)) {
    const p = new Planilha();
    p.editar({ A1: texto });
    assert.strictEqual(p.valor('A1'), certo, texto);
  }
});

test('a grade mostra no formato brasileiro', () => {
  assert.equal(mostrar(1234.5), '1.234,5');
  assert.equal(mostrar(0.1 + 0.2), '0,3');
  assert.equal(mostrar(true), 'VERDADEIRO');
  assert.equal(mostrar(null), '');
  assert.equal(mostrar(1.5e20), '1,5000e+20');
});

test('copiar ajusta as referências, menos as presas com $ e as que estão em texto', () => {
  assert.equal(ajustar('=A1+$B$2+C$3+$D4', 1, 2), '=B3+$B$2+D$3+$D6');
  assert.equal(ajustar('=SOMA( a1:B2 ) & "A1"', 0, 1), '=SOMA( A2:B3 ) & "A1"');
  assert.equal(ajustar('=A1', 0, -1), '=#REF!');
  assert.equal(ajustar('=Z60', 1, 0), '=#REF!');
  assert.equal(ajustar('A1', 1, 1), 'A1');
  assert.equal(ajustar('="sem fim', 1, 1), '="sem fim');
});

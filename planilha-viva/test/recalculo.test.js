import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Planilha } from '../src/planilha.js';
import { ehErro } from '../src/valores.js';

const ver = (p, nome) => (ehErro(p.valor(nome)) ? p.valor(nome).codigo : p.valor(nome));
const nova = (celulas) => {
  const p = new Planilha();
  p.editar(celulas);
  return p;
};

test('recalcula só o que depende da célula, uma vez cada e na ordem certa', () => {
  // Losango: D usa B e C, que usam A. Sem ordem, D seria calculada duas vezes.
  const p = nova({ D1: '=B1+C1', B1: '=A1*2', C1: '=A1*3', A1: '1', X1: '=Y1', Y1: '9' });
  assert.equal(ver(p, 'D1'), 5);
  const refeitas = p.editar({ A1: '10' });
  assert.deepEqual([...refeitas].sort(), ['A1', 'B1', 'C1', 'D1']);
  assert.equal(refeitas[0], 'A1');
  assert.equal(refeitas[3], 'D1');
  assert.equal(ver(p, 'D1'), 50);
});

test('trocar a fórmula desfaz as ligações antigas', () => {
  const p = nova({ A1: '1', B1: '2', C1: '=A1' });
  p.editar({ C1: '=B1' });
  assert.deepEqual(p.editar({ A1: '5' }), ['A1']);
  assert.equal(p.dependentes('A1').size, 0);
  assert.deepEqual(p.editar({ B1: '7' }), ['B1', 'C1']);
});

test('ciclo aparece, não trava e some quando é desfeito', () => {
  const p = nova({ A1: '=B1', B1: '=C1', C1: '=A1', D1: '=A1+1', E1: '=SEERRO(A1;"reserva")', F1: '=E1&"!"' });
  for (const nome of ['A1', 'B1', 'C1', 'D1']) assert.equal(ver(p, nome), '#CICLO!', nome);
  // Quem só depende do ciclo ainda pode ter resposta.
  assert.equal(ver(p, 'E1'), 'reserva');
  assert.equal(ver(p, 'F1'), 'reserva!');
  p.editar({ C1: '4' });
  assert.deepEqual(['A1', 'B1', 'D1', 'E1', 'F1'].map((n) => ver(p, n)), [4, 4, 5, 4, '4!']);
});

test('célula entre dois ciclos não é ciclo: calcula e repassa o erro que recebeu', () => {
  // C1 usa o ciclo A1-B1 e é usada pelo ciclo D1-E1, mas não faz parte de nenhum dos dois.
  const p = nova({ A1: '=B1', B1: '=A1', C1: '=SEERRO(A1;7)', D1: '=E1+C1', E1: '=D1' });
  assert.deepEqual(['A1', 'C1', 'D1', 'E1'].map((n) => ver(p, n)), ['#CICLO!', 7, '#CICLO!', '#CICLO!']);
});

test('um intervalo que inclui a própria célula é ciclo', () => {
  assert.equal(ver(nova({ A1: '1', A2: '2', A3: '=SOMA(A1:A3)' }), 'A3'), '#CICLO!');
});

test('desfazer e refazer voltam textos e valores', () => {
  const p = nova({ A1: '1', B1: '=A1*10' });
  p.editar({ A1: '2', C1: 'novo' });
  p.editar({ B1: '' });
  p.desfazer();
  assert.equal(ver(p, 'B1'), 20);
  p.desfazer();
  assert.deepEqual([ver(p, 'A1'), ver(p, 'B1'), ver(p, 'C1')], [1, 10, null]);
  p.refazer();
  assert.deepEqual([ver(p, 'A1'), ver(p, 'B1'), ver(p, 'C1')], [2, 20, 'novo']);
  // Uma edição nova descarta o que havia para refazer.
  p.editar({ A1: '3' });
  assert.equal(p.podeRefazer, false);
  assert.deepEqual(p.refazer(), []);
});

test('editar sem mudar nada não cria passo', () => {
  const p = nova({ A1: '1' });
  assert.deepEqual(p.editar({ A1: '1' }), []);
  p.desfazer();
  assert.equal(p.podeDesfazer, false);
});

// O teste que mais pega erro de recálculo: faz edições sorteadas, com ciclos e intervalos, e a
// cada uma compara com uma planilha nova, calculada inteira de uma vez.
test('300 edições sorteadas: recalcular aos poucos dá o mesmo que calcular tudo', () => {
  const sorteio = criarSorteio(42);
  const inteiro = (n) => Math.floor(sorteio() * n);
  const celula = () => `${'ABCDE'[inteiro(5)]}${1 + inteiro(5)}`;
  const conteudos = [
    () => String(inteiro(100)), () => '', () => 'x', () => `=${celula()}`, () => `=${celula()}+${celula()}`, () => `=${celula()}*2-1`,
    () => `=SOMA(${celula()}:${celula()})`, () => `=SE(${celula()}>50;${celula()};${celula()})`, () => `=SEERRO(${celula()};0)`, () => `=10/${celula()}`,
  ];
  const p = new Planilha();
  let comCiclo = 0;
  const conferir = () => {
    const tudo = nova(p.textos());
    for (const nome of Object.keys(p.textos())) {
      assert.deepEqual(ver(p, nome), ver(tudo, nome), `${nome} com ${JSON.stringify(p.textos())}`);
      if (ver(p, nome) === '#CICLO!') comCiclo++;
    }
  };
  for (let i = 0; i < 300; i++) {
    const acao = sorteio();
    if (acao < 0.15) p.desfazer();
    else if (acao < 0.22) p.refazer();
    else p.editar(Object.fromEntries(Array.from({ length: 1 + inteiro(3) }, () => [celula(), conteudos[inteiro(conteudos.length)]()])));
    conferir();
  }
  assert.ok(comCiclo > 50, 'o sorteio deveria ter passado por ciclos');
});

test('uma cadeia longa não estoura a pilha', () => {
  const celulas = { A1: '1' };
  let anterior = 'A1';
  for (const coluna of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
    for (let linha = 1; linha <= 60; linha++) {
      const nome = `${coluna}${linha}`;
      if (nome === 'A1') continue;
      celulas[nome] = `=${anterior}+1`;
      anterior = nome;
    }
  }
  const p = nova(celulas);
  assert.equal(ver(p, 'Z60'), 26 * 60);
  p.editar({ A1: '101' });
  assert.equal(ver(p, 'Z60'), 26 * 60 + 100);
});

function criarSorteio(semente) {
  return () => {
    semente = (semente + 0x6d2b79f5) | 0;
    let t = Math.imul(semente ^ (semente >>> 15), 1 | semente);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

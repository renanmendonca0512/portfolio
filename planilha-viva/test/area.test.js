import assert from 'node:assert/strict';
import { test } from 'node:test';
import { colar, copiar, lerColado, mover } from '../src/area.js';
import { exemplo } from '../src/exemplo.js';
import { Planilha } from '../src/planilha.js';
import { lerReferencia as em } from '../src/referencias.js';
import { ehErro } from '../src/valores.js';

const nova = (celulas) => {
  const p = new Planilha();
  p.editar(celulas);
  return p;
};

test('copiar leva os valores para fora e as fórmulas para dentro', () => {
  const p = nova({ A1: '1,5', B1: '=A1*1000', A2: 'duas\nlinhas', B2: '=1/0' });
  const copia = copiar(p, em('B2'), em('A1'));
  assert.equal(copia.texto, '1,5\t1500\r\n"duas\nlinhas"\t#DIV/0!');
  assert.deepEqual(colar(copia, em('C5')), { C5: '1,5', D5: '=C5*1000', C6: 'duas\nlinhas', D6: '=1/0' });
});

test('uma célula colada numa seleção maior preenche todas, cada uma com sua referência', () => {
  const p = nova({ B1: '=A1*$A$1' });
  assert.deepEqual(colar(copiar(p, em('B1'), em('B1')), em('B4'), em('B2')), { B2: '=A2*$A$1', B3: '=A3*$A$1', B4: '=A4*$A$1' });
});

test('recortar leva junto quem aponta para as células movidas', () => {
  const p = nova({ A1: '5', B1: '=A1*$A$1', C1: '=SOMA(A1:B1)', D1: '=SOMA(A1:C1)&"A1"', E1: '=A2' });
  const antes = ['C1', 'D1'].map(p.valor);
  p.editar(mover(p, copiar(p, em('A1'), em('B1')), em('A5')));
  assert.deepEqual(p.textos(), { A5: '5', B5: '=A5*$A$5', C1: '=SOMA(A5:B5)', D1: '=SOMA(A1:C1)&"A1"', E1: '=A2' });
  assert.equal(p.valor('C1'), antes[0]);
  p.desfazer();
  assert.deepEqual(['C1', 'D1'].map(p.valor), antes);
});

test('mover uma casa para o lado não apaga o que é origem e destino', () => {
  const p = nova({ A1: '5', B1: '=A1' });
  p.editar(mover(p, copiar(p, em('A1'), em('B1')), em('B1')));
  assert.deepEqual(p.textos(), { B1: '5', C1: '=B1' });
  assert.equal(mover(p, copiar(p, em('A1'), em('B1')), em('Z1')), null);
});

test('o que passa da borda é deixado de fora', () => {
  const p = nova({ A1: '1', B1: '2' });
  assert.deepEqual(colar(copiar(p, em('A1'), em('B1')), em('Z60')), { Z60: '1' });
});

test('lê o que vem do Excel', () => {
  assert.deepEqual(lerColado('a\tb\r\nc\td\r\n').formulas, [['a', 'b'], ['c', 'd']]);
  assert.deepEqual(lerColado('"x\ny"\t"diz ""oi"""\t\n1').formulas, [['x\ny', 'diz "oi"', ''], ['1', '', '']]);
  assert.deepEqual(lerColado('"abc').formulas, [['"abc']]);
  assert.deepEqual(lerColado('').formulas, [['']]);
  assert.deepEqual(colar(lerColado('1\t=A1'), em('B2')), { B2: '1', C2: '=A1' });
});

test('o exemplo da tela não tem erro e fecha a conta', () => {
  const p = nova(exemplo());
  for (const n of Object.keys(p.textos())) assert.ok(!ehErro(p.valor(n)), n);
  assert.equal(p.valor('D12'), 840_000 + 720_000 + 990_000 + 750_000 + 900_000 + 750_000);
  assert.equal(p.valor('B15'), 3);
  assert.ok(Math.abs(p.valor('C16') - 990_000 * 0.012) < 1e-6);
});

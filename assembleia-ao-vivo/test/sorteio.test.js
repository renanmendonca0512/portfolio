import assert from 'node:assert/strict';
import { test } from 'node:test';
import { conferir } from '../public/conferir.js';
import { apurar, sha256 } from '../public/sorteio.js';

const cotas = (n) => Array.from({ length: n }, (_, i) => i + 1);

test('a conta é sempre a mesma, em qualquer ordem de lances', async () => {
  const lances = [{ numero: 4, percentual: 30 }, { numero: 2, percentual: 55.5 }, { numero: 9, percentual: 12 }];
  const a = await apurar({ semente: 'abc', cotas: cotas(10), lances });
  const b = await apurar({ semente: 'abc', cotas: cotas(10), lances: [...lances].reverse() });
  assert.deepEqual(a, b);
});

test('mudar um lance muda o sorteio', async () => {
  const resultados = new Set();
  for (let i = 0; i < 40; i++) {
    const lances = [{ numero: 1, percentual: 10 + i / 100 }];
    resultados.add((await apurar({ semente: 'fixa', cotas: cotas(100), lances })).sorteada);
  }
  assert.ok(resultados.size > 20);
});

// Qui-quadrado com 6 graus de liberdade: um sorteio honesto só passa de 22,5 em 1 de
// cada 1.000 tentativas. As sementes são fixas, então o resultado do teste não varia.
test('nenhuma cota é favorecida', async () => {
  const total = 7_000;
  const vezes = Array(7).fill(0);
  for (let i = 0; i < total; i++) {
    vezes[(await apurar({ semente: `s${i}`, cotas: cotas(7), lances: [] })).sorteada - 1]++;
  }
  const esperado = total / 7;
  const quiQuadrado = vezes.reduce((soma, v) => soma + (v - esperado) ** 2 / esperado, 0);
  assert.ok(quiQuadrado < 22.5, `qui-quadrado ${quiQuadrado}`);
});

test('empate fica com a cota mais próxima da sorteada e, se persistir, com a menor', async () => {
  const lances = [{ numero: 2, percentual: 40 }, { numero: 6, percentual: 40 }, { numero: 5, percentual: 39 }];
  const vistas = new Set();
  for (let i = 0; i < 80; i++) {
    const { sorteada, vencedora } = await apurar({ semente: `e${i}`, cotas: cotas(9), lances });
    vistas.add(sorteada);
    const esperada = { 1: 2, 2: 6, 3: 2, 4: 2, 5: 6, 6: 2, 7: 6, 8: 6, 9: 6 }[sorteada];
    assert.equal(vencedora, esperada, `sorteada ${sorteada}`);
  }
  assert.equal(vistas.size, 9);
});

test('sem lance, ou só com o da sorteada, ninguém vence por lance', async () => {
  assert.equal((await apurar({ semente: 'x', cotas: cotas(5), lances: [] })).vencedora, null);
  const unica = await apurar({ semente: 'x', cotas: [1], lances: [{ numero: 1, percentual: 50 }] });
  assert.deepEqual(unica, { sorteada: 1, vencedora: null });
});

test('a conferência pega servidor que mente', async () => {
  const lances = [{ numero: 1, percentual: 30 }, { numero: 3, percentual: 45 }];
  const honesto = {
    semente: 'segredo', compromisso: await sha256('segredo'), lances, total: 8, cota: 3,
    ...await apurar({ semente: 'segredo', cotas: cotas(8), lances }),
  };
  const guardado = { compromisso: honesto.compromisso, lance: 45 };
  const falhas = async (mudanca) => (await conferir({ ...honesto, ...mudanca }, guardado)).filter((p) => !p.ok).length;

  assert.equal(await falhas({}), 0);
  // Troca a semente e o compromisso juntos, para parecer certo.
  assert.ok(await falhas({ semente: 'outra', compromisso: await sha256('outra') }) > 0);
  assert.ok(await falhas({ sorteada: honesto.sorteada % 8 + 1 }) > 0);
  assert.ok(await falhas({ vencedora: honesto.vencedora === 1 ? 3 : 1 }) > 0);
  assert.ok(await falhas({ lances: [lances[0], { numero: 3, percentual: 5 }] }) > 0);
  assert.ok(await falhas({ lances: [lances[0]] }) > 0);
});

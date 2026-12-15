import assert from 'node:assert/strict';
import { test } from 'node:test';
import { conferir } from '../public/conferir.js';
import { apurar, horaDaRodada, registrar, rodadaAPartirDe } from '../public/sorteio.js';
import { lerRodada } from '../src/fonte.js';

const cotas = (n) => Array.from({ length: n }, (_, i) => i + 1);

test('a conta é sempre a mesma, em qualquer ordem de lances', async () => {
  const lances = [{ numero: 4, percentual: 30 }, { numero: 2, percentual: 55.5 }, { numero: 9, percentual: 12 }];
  const a = await apurar({ publico: 'abc', cotas: cotas(10), lances });
  const b = await apurar({ publico: 'abc', cotas: cotas(10), lances: [...lances].reverse() });
  assert.deepEqual(a, b);
});

test('mudar um lance muda o sorteio', async () => {
  const resultados = new Set();
  for (let i = 0; i < 40; i++) {
    const lances = [{ numero: 1, percentual: 10 + i / 100 }];
    resultados.add((await apurar({ publico: 'fixa', cotas: cotas(100), lances })).sorteada);
  }
  assert.ok(resultados.size > 20);
});

// Qui-quadrado com 6 graus de liberdade: um sorteio honesto só passa de 22,5 em 1 de
// cada 1.000 tentativas. As sementes são fixas, então o resultado do teste não varia.
test('nenhuma cota é favorecida', async () => {
  const total = 7_000;
  const vezes = Array(7).fill(0);
  for (let i = 0; i < total; i++) {
    vezes[(await apurar({ publico: `s${i}`, cotas: cotas(7), lances: [] })).sorteada - 1]++;
  }
  const esperado = total / 7;
  const quiQuadrado = vezes.reduce((soma, v) => soma + (v - esperado) ** 2 / esperado, 0);
  assert.ok(quiQuadrado < 22.5, `qui-quadrado ${quiQuadrado}`);
});

test('empate fica com a cota mais próxima da sorteada e, se persistir, com a menor', async () => {
  const lances = [{ numero: 2, percentual: 40 }, { numero: 6, percentual: 40 }, { numero: 5, percentual: 39 }];
  const vistas = new Set();
  for (let i = 0; i < 80; i++) {
    const { sorteada, vencedora } = await apurar({ publico: `e${i}`, cotas: cotas(9), lances });
    vistas.add(sorteada);
    const esperada = { 1: 2, 2: 6, 3: 2, 4: 2, 5: 6, 6: 2, 7: 6, 8: 6, 9: 6 }[sorteada];
    assert.equal(vencedora, esperada, `sorteada ${sorteada}`);
  }
  assert.equal(vistas.size, 9);
});

test('sem lance, ou só com o da sorteada, ninguém vence por lance', async () => {
  assert.equal((await apurar({ publico: 'x', cotas: cotas(5), lances: [] })).vencedora, null);
  const unica = await apurar({ publico: 'x', cotas: [1], lances: [{ numero: 1, percentual: 50 }] });
  assert.deepEqual(unica, { sorteada: 1, vencedora: null });
});

test('rodadas do drand: conta de ida e volta', () => {
  assert.equal(horaDaRodada(1), 1_692_803_367);
  assert.equal(rodadaAPartirDe(1_692_803_367), 1);
  assert.equal(rodadaAPartirDe(1_692_803_367.1), 2);
  for (const hora of [1_800_000_000, 1_800_000_000.5, 1_800_000_002]) {
    const rodada = rodadaAPartirDe(hora);
    assert.ok(horaDaRodada(rodada) >= hora && horaDaRodada(rodada - 1) < hora);
  }
});

// Rodada 1000 de verdade, guardada aqui para o teste não depender da internet.
test('resposta do drand: aceita a certa e recusa a de outra rodada ou adulterada', () => {
  const certa = {
    round: 1000,
    randomness: 'fe290beca10872ef2fb164d2aa4442de4566183ec51c56ff3cd603d930e54fdd',
    signature: 'b44679b9a59af2ec876b1a6b1ad52ea9b1615fc3982b19576350f93447cb1125e342b73a8dd2bacbe47e4b6b63ed5e39',
  };
  assert.equal(lerRodada(certa, 1000), certa.randomness);
  assert.throws(() => lerRodada(certa, 1001));
  assert.throws(() => lerRodada({ ...certa, randomness: certa.randomness.replace('f', 'e') }, 1000));
  assert.throws(() => lerRodada({ round: 1000 }, 1000));
  assert.throws(() => lerRodada(undefined, 1000));
});

const lances = [{ numero: 1, percentual: 30 }, { numero: 3, percentual: 45 }];
const honesto = async () => ({
  rodada: 1000, numero_publico: 'certo', lances, total: 8, cota: 3,
  ...await apurar({ publico: 'certo', cotas: cotas(8), lances }),
});
const guardado = { rodada: 1000, registro: registrar(lances), lance: 45 };
const noDrand = async (rodada) => (rodada === 1000 ? 'certo' : 'outro');
const quantos = (passos, ok) => passos.filter((p) => p.ok === ok).length;

test('a conferência pega servidor que mente', async () => {
  const base = await honesto();
  const falhas = async (mudanca) => quantos(await conferir({ ...base, ...mudanca }, guardado, noDrand), false);
  const refeito = async (mudanca) => {
    const novo = { ...base, ...mudanca };
    return { ...novo, ...await apurar({ publico: novo.numero_publico, cotas: cotas(8), lances: novo.lances }) };
  };
  assert.equal(await falhas({}), 0);
  assert.ok(await falhas({ sorteada: base.sorteada % 8 + 1 }) > 0);
  assert.ok(await falhas({ vencedora: base.vencedora === 1 ? 3 : 1 }) > 0);
  // Nestes, o servidor refaz a conta depois da mentira, para parecer certo.
  assert.ok(await falhas(await refeito({ numero_publico: 'inventado' })) > 0);
  assert.ok(await falhas(await refeito({ rodada: 1001, numero_publico: 'outro' })) > 0);
  assert.ok(await falhas(await refeito({ lances: [lances[0], { numero: 3, percentual: 5 }] })) > 0);
  assert.ok(await falhas(await refeito({ lances: [...lances, { numero: 5, percentual: 99 }] })) > 0);
});

test('o que não dá para conferir aparece como dúvida, e não como certo', async () => {
  const base = await honesto();
  const semInternet = () => Promise.reject(new TypeError('sem internet'));
  assert.equal(quantos(await conferir(base, guardado, semInternet), null), 1);
  assert.equal(quantos(await conferir({ ...base, cota: null }, {}, noDrand), null), 2);
});

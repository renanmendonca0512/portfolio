import assert from 'node:assert/strict';
import { test } from 'node:test';
import { alcance, auc, calibracao, margemDaVantagem } from '../src/avaliacao.js';
import { GABARITO, gerarCarteira, separar } from '../src/carteira.js';
import { estudar } from '../src/estudo.js';
import { explicar, prever, treinar } from '../src/regressao.js';
import { VARIAVEIS, emLinha } from '../src/variaveis.js';

const perto = (a, b, folga = 1e-6) => assert.ok(Math.abs(a - b) < folga, `${a} deveria ser ${b}`);
const repetir = (n, valor) => Array(n).fill(valor);

// Com uma variável de sim ou não, a resposta tem fórmula fechada. Dá para conferir na mão.
test('variável de sim ou não: bate com a conta direta', () => {
  // Sem a marca: 10 de 100 cancelam. Com a marca: 30 de 100.
  const linhas = [...repetir(100, [0]), ...repetir(100, [1])];
  const alvos = [...repetir(10, 1), ...repetir(90, 0), ...repetir(30, 1), ...repetir(70, 0)];
  const modelo = treinar(linhas, alvos);
  perto(modelo.intercepto, Math.log(10 / 90));
  perto(modelo.pesos[0], Math.log((30 / 70) / (10 / 90)));
  perto(modelo.erros[0], Math.sqrt(1 / 10 + 1 / 90 + 1 / 30 + 1 / 70));
  perto(prever(modelo, [0]), 0.1);
  perto(prever(modelo, [1]), 0.3);
});

test('no ponto ótimo, o previsto soma o mesmo que o observado em cada variável', () => {
  const cotas = gerarCarteira(3).slice(0, 2_000);
  const linhas = cotas.map(emLinha);
  const modelo = treinar(linhas, cotas.map((c) => Number(c.cancelou)));
  const sobras = cotas.map((c, i) => Number(c.cancelou) - prever(modelo, linhas[i]));
  perto(sobras.reduce((a, b) => a + b), 0);
  VARIAVEIS.forEach((_, j) => perto(sobras.reduce((s, r, i) => s + r * linhas[i][j], 0), 0, 1e-5));
});

// A margem de 95% deve conter o peso verdadeiro em 95% das vezes. São 10 carteiras com
// 9 pesos cada. Cobrir 100% também seria suspeito, por isso a margem é conferida dos dois lados.
test('o treino descobre os pesos que geraram a carteira', () => {
  let dentro = 0, total = 0;
  for (let semente = 100; semente < 110; semente++) {
    const { treino } = separar(gerarCarteira(semente));
    const modelo = treinar(treino.map(emLinha), treino.map((c) => Number(c.cancelou)));
    VARIAVEIS.forEach(({ chave }, j) => {
      const distancia = Math.abs(modelo.pesos[j] - GABARITO[chave]) / modelo.erros[j];
      assert.ok(distancia < 4.5, `${chave} ficou a ${distancia} erros padrão`);
      total++;
      if (distancia < 1.96) dentro++;
    });
  }
  assert.ok(dentro / total > 0.88 && dentro / total < 1, `cobertura de ${dentro} em ${total}`);
});

test('dados que não permitem treinar dão erro claro', () => {
  assert.throws(() => treinar([[0], [0], [1], [1]], [0, 0, 1, 1]), /separa os grupos/);
  assert.throws(() => treinar([[5], [5], [5]], [0, 1, 0]), /mesmo valor/);
  assert.throws(() => treinar([[0, 0], [1, 2], [0, 0], [1, 2]], [0, 1, 1, 0]), /repetidas/);
  assert.throws(() => treinar([[1]], []), /alvo/);
});

test('a explicação soma exatamente a previsão', () => {
  const { modelo, lista } = estudar();
  for (const cota of lista.slice(0, 50)) {
    const { base, partes } = explicar(modelo, emLinha(cota));
    perto(1 / (1 + Math.exp(-(base + partes.reduce((a, b) => a + b)))), cota.chance, 1e-12);
  }
});

test('AUC: casos conhecidos e empates', () => {
  assert.equal(auc([0.9, 0.8, 0.2, 0.1], [1, 1, 0, 0]), 1);
  assert.equal(auc([0.1, 0.2, 0.8, 0.9], [1, 1, 0, 0]), 0);
  assert.equal(auc([5, 5, 5, 5], [1, 0, 1, 0]), 0.5);
  assert.equal(auc([3, 2, 2, 1], [1, 1, 0, 0]), 3.5 / 4);
  assert.throws(() => auc([1, 2], [1, 1]));
});

test('AUC é igual à comparação de todos os pares', () => {
  const { lista } = estudar();
  const parte = lista.filter((_, i) => i % 6 === 0);
  let favoraveis = 0, pares = 0;
  for (const a of parte.filter((c) => c.cancelou)) {
    for (const b of parte.filter((c) => !c.cancelou)) {
      pares++;
      favoraveis += a.parcelas_atrasadas > b.parcelas_atrasadas ? 1 : a.parcelas_atrasadas === b.parcelas_atrasadas ? 0.5 : 0;
    }
  }
  perto(auc(parte.map((c) => c.parcelas_atrasadas), parte.map((c) => Number(c.cancelou))), favoraveis / pares, 1e-12);
});

test('o alcance não depende da ordem em que as cotas empatadas vieram', () => {
  assert.deepEqual(alcance([2, 1, 1], [1, 1, 0]), [0, 1, 1.5, 2]);
  assert.deepEqual(alcance([2, 1, 1], [1, 0, 1]), [0, 1, 1.5, 2]);
});

test('margem da vantagem: nota igual dá zero, e ordem perfeita vence sempre', () => {
  const alvos = [...repetir(20, 1), ...repetir(80, 0)];
  const certa = alvos.map((a) => a);
  const inversa = alvos.map((a) => 1 - a);
  const iguais = margemDaVantagem(certa, certa, alvos, [10, 100]);
  assert.deepEqual(iguais, [{ de: 0, ate: 0, vence: 0 }, { de: 0, ate: 0, vence: 0 }]);
  const [dez, todos] = margemDaVantagem(certa, inversa, alvos, [10, 100]);
  assert.ok(dez.de >= 8 && dez.ate === 10 && dez.vence === 1, JSON.stringify(dez));
  assert.deepEqual(todos, { de: 0, ate: 0, vence: 0 }); // contatando todas, a ordem não importa
});

// Se a margem de 95% é honesta, ela quase sempre contém a vantagem média de verdade, que aqui
// dá para estimar: a carteira é inventada, então é só gerar outras 24.
test('a margem da vantagem cobre a vantagem média de outras carteiras', () => {
  const casos = Array.from({ length: 24 }, (_, i) => {
    const r = estudar(gerarCarteira(500 + i));
    return { ganho: r.alcance.modelo[300] - r.alcance.regra[300], ...r.vantagem[5] };
  });
  const media = casos.reduce((s, c) => s + c.ganho, 0) / casos.length;
  const dentro = casos.filter((c) => c.de <= media && media <= c.ate).length;
  assert.ok(media > 0, `média de ${media}`);
  assert.ok(dentro >= 20, `${dentro} de 24 margens contêm a média de ${media}`);
});

test('calibração divide em faixas e não perde ninguém', () => {
  const faixas = calibracao([0.1, 0.2, 0.3, 0.4, 0.5], [0, 0, 1, 0, 1], 2);
  assert.equal(faixas.reduce((s, f) => s + f.total, 0), 5);
  perto(faixas.at(-1).previsto, 0.45);
  perto(faixas.at(-1).observado, 0.5);
});

test('nenhuma cota do treino tinha desfecho desconhecido na primeira previsão', () => {
  const { treino, espera, teste } = separar(gerarCarteira());
  const somar = (data, meses) => new Date(Date.UTC(+data.slice(0, 4), +data.slice(5, 7) - 1 + meses, +data.slice(8))).toISOString().slice(0, 10);
  const ultima = (lista) => lista.reduce((m, c) => (c.venda > m ? c.venda : m), '');
  const primeira = teste.reduce((m, c) => (c.venda < m ? c.venda : m), '9');
  assert.ok(somar(ultima(treino), 9) <= somar(primeira, 3));
  assert.ok(somar(ultima(espera), 9) > somar(primeira, 3));
});

test('no teste, o modelo supera a regra simples e é bem calibrado', () => {
  const r = estudar();
  assert.ok(r.auc.modelo > r.auc.regra + 0.03, JSON.stringify(r.auc));
  assert.ok(r.alcance.modelo[300] > r.alcance.regra[300]);
  for (const { total, previsto, observado } of r.calibracao) {
    const margem = 3.3 * Math.sqrt((previsto * (1 - previsto)) / total);
    assert.ok(Math.abs(previsto - observado) < margem, `previsto ${previsto}, observado ${observado}`);
  }
});

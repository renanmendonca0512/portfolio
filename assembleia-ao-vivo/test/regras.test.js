import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import {
  ErroDeRegra, abrirLances, criarAssembleia, darLance, encerrar, fecharLances, identificar, lerSituacao, simularLances, visaoDe,
} from '../src/assembleia.js';
import { abrirBanco } from '../src/banco.js';
import { horaDaRodada } from '../public/sorteio.js';

let banco;
before(async () => { banco = await abrirBanco(); }, { timeout: 180_000 });
after(() => banco.fechar());

async function nova(cotas = 5, { aberta = true } = {}) {
  const criada = await criarAssembleia(banco, { nome: 'Teste', cotas });
  const { assembleia: id } = await identificar(banco, criada.chave);
  if (aberta) await abrirLances(banco, id, 60);
  return { id, ...criada };
}
const mudarFim = (id, intervalo) =>
  banco.consultar('update assembleias set encerra_em = clock_timestamp() + $2::text::interval where id = $1', [id, intervalo]);
const PUBLICO = 'a'.repeat(64);
const terminar = async (id) => {
  await mudarFim(id, '-1 second');
  assert.equal(await fecharLances(banco, id), true);
  assert.equal(await encerrar(banco, id, PUBLICO), true);
};
const estado = async (id, cota = null) => visaoDe(await lerSituacao(banco, id), cota);

test('a credencial diz quem entra, e no banco só há hash', async () => {
  const { id, chave, codigos } = await nova(3, { aberta: false });
  assert.deepEqual(await identificar(banco, chave), { assembleia: id, cota: null });
  assert.deepEqual(await identificar(banco, ` ${codigos[1].codigo.toLowerCase()} `), { assembleia: id, cota: 2 });
  for (const errada of ['', 'AAAAAAAAAA', null, 7, {}, "' or 1=1 --", 'x'.repeat(65)]) {
    assert.equal(await identificar(banco, errada), null);
  }
  const tudo = JSON.stringify([
    await banco.consultar('select * from assembleias where id = $1', [id]),
    await banco.consultar('select * from cotas where assembleia_id = $1', [id]),
  ]);
  for (const segredo of [chave, ...codigos.map((c) => c.codigo)]) assert.ok(!tudo.includes(segredo));
});

test('a criação confere nome e quantidade', async () => {
  const errados = [
    { nome: '', cotas: 5 }, { nome: 'x'.repeat(61), cotas: 5 }, { nome: ['a'], cotas: 5 },
    { nome: 'a', cotas: 1 }, { nome: 'a', cotas: 201 }, { nome: 'a', cotas: 2.5 }, { nome: 'a', cotas: '5' },
  ];
  for (const dados of errados) await assert.rejects(criarAssembleia(banco, dados), ErroDeRegra);
});

test('lance só vale com a disputa aberta, e o último de cada cota substitui', async () => {
  const { id } = await nova(3, { aberta: false });
  await assert.rejects(darLance(banco, id, 1, 30), /não estão abertos/);
  await abrirLances(banco, id, 60);
  await assert.rejects(abrirLances(banco, id, 60), /já foram abertos/);
  await darLance(banco, id, 1, 30);
  await darLance(banco, id, 1, 12.34);
  const visto = await estado(id, 1);
  assert.equal(visto.meu_lance, 12.34);
  assert.equal(visto.lances_recebidos, 1);
});

test('valor estranho é recusado', async () => {
  const { id } = await nova();
  for (const valor of [0, 0.99, 99.01, -5, 10.005, NaN, Infinity, '30', null, [30]]) {
    await assert.rejects(darLance(banco, id, 1, valor), ErroDeRegra, String(valor));
  }
});

test('lance depois do prazo não entra, mesmo antes de alguém apurar', async () => {
  const { id } = await nova();
  await darLance(banco, id, 1, 20);
  await mudarFim(id, '-1 millisecond');
  await assert.rejects(darLance(banco, id, 2, 90), /não estão abertos/);
  const visto = await estado(id);
  assert.equal(visto.fase, 'lances');
  assert.equal(visto.lances_recebidos, 1);
});

test('a rodada é marcada na abertura e nasce de 10 a 13 segundos depois do fim dos lances', async () => {
  const { id } = await nova(3, { aberta: false });
  assert.equal((await estado(id)).rodada, null);
  await abrirLances(banco, id, 60);
  const { rodada } = await estado(id, 1);
  const [{ fim }] = await banco.consultar('select extract(epoch from encerra_em)::float8 as fim from assembleias where id = $1', [id]);
  const espera = horaDaRodada(rodada) - fim;
  assert.ok(espera >= 9.999 && espera < 13.001, `espera de ${espera}`);
  await terminar(id);
  assert.equal((await estado(id)).rodada, rodada);
});

test('não dá para encerrar antes da hora, e só uma apuração vale', async () => {
  const { id } = await nova();
  await Promise.all([1, 2, 3, 4, 5].map((cota) => darLance(banco, id, cota, cota * 10)));
  assert.equal(await fecharLances(banco, id), false);
  await mudarFim(id, '-1 second');
  assert.equal(await encerrar(banco, id, PUBLICO), false); // os lances ainda não foram fechados
  for (const fazer of [() => fecharLances(banco, id), () => encerrar(banco, id, PUBLICO)]) {
    assert.deepEqual((await Promise.all([fazer(), fazer(), fazer()])).filter(Boolean), [true]);
  }
  const { sorteada, vencedora } = await estado(id);
  assert.equal(vencedora, sorteada === 5 ? 4 : 5);
});

test('valores ficam escondidos até fechar, e então aparecem antes do sorteio', async () => {
  const { id } = await nova();
  await darLance(banco, id, 1, 41.37);
  for (const cota of [null, 2]) {
    const visto = await estado(id, cota);
    assert.equal(visto.lances, null);
    assert.equal(visto.meu_lance, null);
    assert.ok(!JSON.stringify(visto).includes('41.37'));
  }
  await mudarFim(id, '-1 second');
  await fecharLances(banco, id);
  const fechada = await estado(id, 2);
  assert.equal(fechada.lances[0].percentual, 41.37);
  assert.deepEqual([fechada.fase, fechada.sorteada, fechada.numero_publico], ['apurando', null, null]);
  await assert.rejects(darLance(banco, id, 2, 90), /não estão abertos/);
  await encerrar(banco, id, PUBLICO);
  assert.equal((await estado(id, 2)).numero_publico, PUBLICO);
});

test('a simulação só usa cota livre, é identificada e cede para o lance de verdade', async () => {
  const { id } = await nova(6);
  await darLance(banco, id, 1, 50);
  assert.equal(await simularLances(banco, id, [2]), 4);
  await assert.rejects(simularLances(banco, id, [2]), ErroDeRegra);
  await darLance(banco, id, 3, 22);
  await mudarFim(id, '-1 second');
  await assert.rejects(simularLances(banco, id, []), ErroDeRegra);
  await terminar(id);
  const { lances } = await estado(id);
  assert.deepEqual(lances.filter((l) => !l.simulado).map((l) => [l.numero, l.percentual]), [[1, 50], [3, 22]]);
  assert.deepEqual(lances.filter((l) => l.simulado).map((l) => l.numero), [4, 5, 6]);
});

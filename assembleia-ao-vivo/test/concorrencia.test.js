import assert from 'node:assert/strict';
import { test } from 'node:test';
import { abrirLances, criarAssembleia, darLance, encerrar, fecharLances, identificar, lerSituacao } from '../src/assembleia.js';
import { abrirBanco } from '../src/banco.js';
import { esvaziar, soComServidor, url } from './apoio.js';

// Dois servidores, cada um com as próprias conexões, no mesmo banco.
async function doisServidores() {
  await esvaziar();
  const bancos = await Promise.all([abrirBanco({ url }), abrirBanco({ url })]);
  const { chave } = await criarAssembleia(bancos[0], { nome: 'Disputa', cotas: 200 });
  const { assembleia: id } = await identificar(bancos[1], chave);
  await abrirLances(bancos[0], id, 60);
  return { bancos, id, fechar: () => Promise.all(bancos.map((b) => b.fechar())) };
}

test('lances no instante do fechamento: ou valem para todos, ou são recusados', soComServidor, async () => {
  const { bancos, id, fechar } = await doisServidores();
  await bancos[0].consultar("update assembleias set encerra_em = clock_timestamp() + interval '150 milliseconds' where id = $1", [id]);

  const aceitos = [];
  let fechamentos = 0, noFechamento = null;
  const lancar = Array.from({ length: 200 }, async (_, i) => {
    await new Promise((r) => setTimeout(r, i * 1.5));
    await darLance(bancos[i % 2], id, i + 1, 20 + i / 10).then(() => aceitos.push(i + 1), (erro) => assert.match(erro.message, /não estão abertos/));
  });
  const vigiar = bancos.map(async (banco) => {
    for (;;) {
      if (await fecharLances(banco, id)) {
        fechamentos++;
        noFechamento = (await lerSituacao(banco, id)).lances.map((l) => l.numero);
      }
      if ((await lerSituacao(banco, id)).fase === 'apurando') return;
    }
  });
  await Promise.all([...lancar, ...vigiar]);

  assert.equal(fechamentos, 1);
  assert.ok(aceitos.length > 0 && aceitos.length < 200, `${aceitos.length} aceitos: o fechamento precisa cair no meio`);
  const finais = (await lerSituacao(bancos[0], id)).lances.map((l) => l.numero);
  assert.deepEqual(finais, aceitos.sort((a, b) => a - b)); // quem ouviu "recebido" está na lista, e mais ninguém
  assert.deepEqual(noFechamento, finais); // nada entrou depois de a lista ser mostrada

  const encerramentos = await Promise.all(Array.from({ length: 10 }, (_, i) => encerrar(bancos[i % 2], id, 'a'.repeat(64))));
  assert.equal(encerramentos.filter(Boolean).length, 1);
  await fechar();
});

test('lance recebido por um servidor avisa quem está no outro', soComServidor, async () => {
  const { bancos, id, fechar } = await doisServidores();
  const avisado = new Promise((pronto) => { bancos[1].ouvir(pronto); });
  await new Promise((r) => setTimeout(r, 500)); // o outro servidor precisa estar ouvindo
  await darLance(bancos[0], id, 7, 33);
  assert.equal(await avisado, id);
  await fechar();
});

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { WebSocket } from 'ws';
import { criarApp } from '../src/app.js';
import { identificar } from '../src/assembleia.js';
import { abrirBanco } from '../src/banco.js';
import { abrirSalas } from '../src/salas.js';

// No lugar do drand: falha na primeira vez, como se a internet tivesse caído.
const PUBLICO = 'b'.repeat(64);
let buscas = 0;
const buscar = async () => {
  if (++buscas === 1) throw new Error('sem internet, de propósito');
  return PUBLICO;
};
const adiantar = (id) => banco.consultar(
  "update assembleias set encerra_em = clock_timestamp() + interval '200 milliseconds', rodada = 1 where id = $1", [id]);

let banco, servidor, salas, endereco;
before(async () => {
  banco = await abrirBanco();
  servidor = criarApp(banco, { criacoesPorHora: 12 }).listen(0);
  await new Promise((pronto) => servidor.once('listening', pronto));
  endereco = `localhost:${servidor.address().port}`;
  salas = await abrirSalas(servidor, banco, { proxies: 1, prazoParaEntrar: 1_000, buscar });
}, { timeout: 180_000 });
after(async () => {
  salas.fechar();
  servidor.closeAllConnections();
  servidor.close();
  await banco.fechar();
});

const criar = (corpo, origem = `http://${endereco}`) => fetch(`http://${endereco}/api/assembleias`, {
  method: 'POST',
  headers: { Origin: origem, 'Content-Type': 'application/json' },
  body: JSON.stringify(corpo),
});
const novoGrupo = async () => (await criar({ nome: 'Teste', cotas: 4 })).json();

// O primeiro endereço do cabeçalho é falso, como faria quem quer escapar do bloqueio.
function abrir(credencial, { ip = '10.0.0.1', origem = `http://${endereco}`, rota = '/tempo-real' } = {}) {
  const ws = new WebSocket(`ws://${endereco}${rota}`, {
    origin: origem,
    headers: { 'X-Forwarded-For': `${Math.random()}, ${ip}` },
  });
  const recebidas = [];
  const esperas = new Set();
  ws.on('message', (dados) => {
    recebidas.push(JSON.parse(dados));
    for (const tentar of esperas) tentar();
  });
  if (credencial !== undefined) ws.on('open', () => ws.send(JSON.stringify({ tipo: 'entrar', credencial })));
  ws.on('error', () => {});
  return {
    ws,
    recebidas,
    enviar: (mensagem) => ws.send(typeof mensagem === 'string' ? mensagem : JSON.stringify(mensagem)),
    fechou: new Promise((r) => ws.on('close', r)),
    recusada: new Promise((r) => ws.on('unexpected-response', (_, res) => r(res.statusCode))),
    esperar: (condicao) => new Promise((pronto, falhou) => {
      const limite = setTimeout(() => falhou(new Error(`não chegou: ${condicao}`)), 20_000);
      const tentar = () => {
        const achada = recebidas.find(condicao);
        if (!achada) return;
        clearTimeout(limite);
        esperas.delete(tentar);
        pronto(achada);
      };
      esperas.add(tentar);
      tentar();
    }),
  };
}

test('uma assembleia inteira, do primeiro código ao resultado', async () => {
  const { chave, codigos } = await novoGrupo();
  const condutor = abrir(chave);
  const ana = abrir(codigos[0].codigo);
  const bia = abrir(codigos[1].codigo);
  const chegada = await condutor.esperar((m) => m.presentes === 2);
  assert.deepEqual([...chegada.cotas_presentes].sort(), [1, 2]);

  condutor.enviar({ tipo: 'abrir', segundos: 60 });
  await ana.esperar((m) => m.fase === 'lances');
  ana.enviar({ tipo: 'lance', percentual: 33.33 });
  ana.enviar({ tipo: 'lance', percentual: 44.44 });
  await ana.esperar((m) => m.meu_lance === 44.44);
  condutor.enviar({ tipo: 'simular' });
  const antes = await bia.esperar((m) => m.lances_recebidos === 3);
  assert.equal(antes.meu_lance, null);
  assert.equal(antes.cotas_presentes, null);

  // Adianta o fim no banco. A nova aba faz o servidor reler o tempo que falta.
  await adiantar((await identificar(banco, chave)).assembleia);
  const outraAba = abrir(codigos[1].codigo);
  const fechada = await bia.esperar((m) => m.fase === 'apurando');
  assert.equal(fechada.lances.length, 3);
  assert.equal(fechada.numero_publico, null);
  const fim = await ana.esperar((m) => m.fase === 'encerrada');
  assert.equal(fim.lances.length, 3);
  assert.equal(fim.lances.find((l) => l.numero === 1).percentual, 44.44);

  assert.equal(fim.numero_publico, PUBLICO);
  assert.ok(buscas >= 2); // a primeira falhou, e a assembleia esperou

  // Ninguém recebeu valor alheio com os lances abertos.
  for (const { recebidas } of [condutor, bia]) {
    const cedo = JSON.stringify(recebidas.filter((m) => ['espera', 'lances'].includes(m.fase)));
    assert.ok(!cedo.includes('33.33') && !cedo.includes('44.44'));
  }
  for (const { ws } of [condutor, ana, bia, outraAba]) ws.close();
});

test('assembleia aberta antes de uma queda é retomada e encerrada', async () => {
  const { chave } = await novoGrupo();
  const { assembleia: id } = await identificar(banco, chave);
  await banco.consultar("update assembleias set fase = 'lances', encerra_em = clock_timestamp() - interval '1 minute', rodada = 1 where id = $1", [id]);
  const outro = criarApp(banco).listen(0);
  const outrasSalas = await abrirSalas(outro, banco, { buscar });
  let fase;
  for (let i = 0; i < 100 && fase !== 'encerrada'; i++) {
    await new Promise((r) => setTimeout(r, 100));
    [{ fase }] = await banco.consultar('select fase from assembleias where id = $1', [id]);
  }
  outrasSalas.fechar();
  outro.close();
  assert.equal(fase, 'encerrada');
});

test('cada papel só faz o que é seu', async () => {
  const { chave, codigos } = await novoGrupo();
  const condutor = abrir(chave);
  const ana = abrir(codigos[0].codigo);
  await ana.esperar((m) => m.tipo === 'estado');
  await condutor.esperar((m) => m.tipo === 'estado');
  ana.enviar({ tipo: 'abrir', segundos: 60 });
  assert.match((await ana.esperar((m) => m.tipo === 'erro')).mensagem, /não permitido/);
  condutor.enviar({ tipo: 'lance', percentual: 50 });
  assert.match((await condutor.esperar((m) => m.tipo === 'erro')).mensagem, /não permitido/);
  ana.ws.close();
  condutor.ws.close();
});

test('mensagem estranha não derruba o servidor', async () => {
  const { codigos } = await novoGrupo();
  const ana = abrir(codigos[0].codigo);
  await ana.esperar((m) => m.tipo === 'estado');
  const lixo = ['{', 'null', '[]', '7', '{"tipo":"__proto__"}', '{"tipo":"lance","percentual":{"a":1}}'];
  for (const mensagem of lixo) ana.enviar(mensagem);
  await ana.esperar(() => ana.recebidas.filter((m) => m.tipo === 'erro').length === lixo.length);
  ana.enviar('x'.repeat(2_000));
  assert.equal(await ana.fechou, 1009);
});

test('outro site, rota errada e código errado ficam de fora', async () => {
  const ip = '10.0.0.2';
  assert.equal(await abrir('x', { ip, origem: 'https://outro.test' }).recusada, 403);
  assert.equal(await abrir('x', { ip, rota: '/outra' }).recusada, 404);
  assert.equal(await abrir('ERRADO', { ip }).fechou, 4001);
  assert.equal((await criar({ nome: 'a', cotas: 5 }, 'https://outro.test')).status, 403);
});

test('quem tenta muitos códigos é bloqueado, e só esse endereço', async () => {
  for (let i = 0; i < 20; i++) await abrir(`ERRADO${i}`, { ip: '10.0.0.3' }).fechou;
  // Na virada do minuto a contagem recomeça; por isso vale ser barrado em qualquer uma destas.
  const depois = [];
  for (let i = 0; i < 21; i++) {
    const conexao = abrir('ERRADO', { ip: '10.0.0.3' });
    depois.push(await Promise.race([conexao.recusada, conexao.fechou]));
    if (depois.at(-1) === 429) break;
  }
  assert.equal(depois.at(-1), 429);
  assert.equal(await abrir('ERRADO', { ip: '10.0.0.4' }).fechou, 4001);
});

test('quem não se identifica é desconectado, sem contar como código errado', async () => {
  assert.equal(await abrir(undefined, { ip: '10.0.0.5' }).fechou, 4003);
});

test('quem manda mensagens demais é desconectado', async () => {
  const { codigos } = await novoGrupo();
  const ana = abrir(codigos[0].codigo);
  await ana.esperar((m) => m.tipo === 'estado');
  for (let i = 0; i < 30; i++) ana.enviar({ tipo: 'lance', percentual: 10 });
  assert.equal(await ana.fechou, 4002);
});

// Por último, porque esgota as criações.
test('criar assembleias tem limite', async () => {
  assert.equal((await criar({ nome: '', cotas: 5 })).status, 400);
  let ultimo;
  for (let i = 0; i < 12; i++) ultimo = (await criar({ nome: 'a', cotas: 2 })).status;
  assert.equal(ultimo, 429);
});

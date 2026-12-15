import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { criarApp } from '../src/app.js';
import { abrirBanco } from '../src/banco.js';
import { popular } from '../src/popular.js';

let db, servidor, url;
const SENHA = 'senha-de-teste';
const cookies = {};

before(async () => {
  db = abrirBanco();
  await popular(db, { senha: SENHA });
  servidor = criarApp(db, { tentativasDeLogin: 4 }).listen(0);
  await new Promise((pronto) => servidor.once('listening', pronto));
  url = `http://localhost:${servidor.address().port}`;
  for (const perfil of ['consultor', 'gestor', 'admin']) {
    const res = await pedir('POST', '/api/entrar', null, { email: `${perfil}@exemplo.test`, senha: SENHA });
    assert.match(res.headers.get('set-cookie'), /HttpOnly.*SameSite=Strict/);
    cookies[perfil] = res.headers.get('set-cookie').split(';')[0];
  }
});
after(() => {
  servidor.closeAllConnections();
  servidor.close();
  db.fechar();
});

function pedir(metodo, rota, perfil, corpo, origem = url) {
  return fetch(url + rota, {
    method: metodo,
    headers: { Origin: origem, ...(perfil && { Cookie: cookies[perfil] }), ...(corpo !== undefined && { 'Content-Type': 'application/json' }) },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
}

// Quem pode o quê, rota por rota.
const acessos = [
  ['GET', '/api/trilhas', ['consultor']],
  ['GET', '/api/trilhas/1', ['consultor']],
  ['POST', '/api/aulas/1/lida', ['consultor']],
  ['GET', '/api/equipe', ['gestor', 'admin']],
  ['GET', '/api/admin/trilhas', ['admin']],
  ['GET', '/api/admin/trilhas/1', ['admin']],
  ['GET', '/api/admin/resultado/1', ['admin']],
  ['GET', '/api/admin/resultado.sql', ['admin']],
];
for (const [metodo, rota, liberados] of acessos) {
  test(`${metodo} ${rota}: ${liberados.join(' e ')}`, async () => {
    assert.equal((await pedir(metodo, rota)).status, 401);
    for (const perfil of ['consultor', 'gestor', 'admin']) {
      assert.equal((await pedir(metodo, rota, perfil)).status, liberados.includes(perfil) ? 200 : 403, perfil);
    }
  });
}

test('consultor e gestor não escrevem em trilha', async () => {
  for (const perfil of ['consultor', 'gestor']) {
    assert.equal((await pedir('POST', '/api/admin/trilhas', perfil, {})).status, 403);
    assert.equal((await pedir('PUT', '/api/admin/trilhas/4', perfil, {})).status, 403);
    assert.equal((await pedir('POST', '/api/admin/trilhas/4/publicar', perfil)).status, 403);
    assert.equal((await pedir('DELETE', '/api/admin/trilhas/4', perfil)).status, 403);
  }
});

test('gestor só recebe pessoas da própria unidade', async () => {
  const { pessoas } = await (await pedir('GET', '/api/equipe?unidade=2', 'gestor')).json();
  assert.ok(pessoas.length > 5);
  assert.ok(pessoas.every((p) => p.unidade === 'Norte'));
});

test('consultor responde pelo site, e o resultado fica no nome dele', async () => {
  const trilha = await (await pedir('GET', '/api/trilhas/2', 'consultor')).json();
  assert.equal(trilha.quiz, null);
  for (const { id } of trilha.aulas) await pedir('POST', `/api/aulas/${id}/lida`, 'consultor');
  const { quiz } = await (await pedir('GET', '/api/trilhas/2', 'consultor')).json();
  const respostas = quiz.map((q) => ({ questao: q.id, alternativa: q.alternativas[0].id }));
  const res = await pedir('POST', '/api/trilhas/2/respostas', 'consultor', { respostas });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).total, quiz.length);
  const { tentativas } = await (await pedir('GET', '/api/trilhas/2', 'consultor')).json();
  assert.equal(tentativas.length, 1);
});

test('entrada estranha dá erro comum', async () => {
  for (const respostas of [undefined, 'x', [null], [1], [{ questao: {}, alternativa: [] }]]) {
    assert.equal((await pedir('POST', '/api/trilhas/2/respostas', 'consultor', { respostas })).status, 400);
  }
  for (const id of ['0', '-1', '1.5', 'abc', '1%20or%201=1', '99999999999']) {
    assert.equal((await pedir('GET', `/api/trilhas/${id}`, 'consultor')).status, 404, id);
  }
  assert.equal((await pedir('POST', '/api/admin/trilhas', 'admin')).status, 400);
});

test('pedido vindo de outro site é barrado', async () => {
  assert.equal((await pedir('POST', '/api/aulas/1/lida', 'consultor', undefined, 'https://outro.test')).status, 403);
});

test('sair encerra a sessão no servidor', async () => {
  const res = await pedir('POST', '/api/entrar', null, { email: 'gestor@exemplo.test', senha: SENHA });
  cookies.extra = res.headers.get('set-cookie').split(';')[0];
  assert.equal((await pedir('GET', '/api/eu', 'extra')).status, 200);
  await pedir('POST', '/api/sair', 'extra');
  assert.equal((await pedir('GET', '/api/eu', 'extra')).status, 401);
});

// Por último, porque esgota as tentativas deste endereço.
test('depois de várias senhas erradas, o login é bloqueado', async () => {
  const codigos = [];
  for (let i = 0; i < 6; i++) {
    codigos.push((await pedir('POST', '/api/entrar', null, { email: 'gestor@exemplo.test', senha: 'errada' })).status);
  }
  assert.equal(codigos[0], 401);
  assert.equal(codigos.at(-1), 429);
});

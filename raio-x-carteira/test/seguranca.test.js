import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { criarApp } from '../src/app.js';
import { paraCsv } from '../src/csv.js';
import { popular } from '../src/popular.js';
import { bancoDeTeste } from './apoio.js';

let banco, servidor, url;
const SENHA = 'senha-de-teste';

before(async () => {
  banco = await bancoDeTeste();
  await popular(banco, { senha: SENHA });
  servidor = criarApp(banco, { tentativasDeLogin: 4 }).listen(0);
  await new Promise((pronto) => servidor.once('listening', pronto));
  url = `http://localhost:${servidor.address().port}`;
});
after(async () => {
  servidor.closeAllConnections();
  servidor.close();
  await banco.fechar();
});

const postar = (rota, corpo, headers = {}) =>
  fetch(url + rota, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: url, ...headers },
    body: JSON.stringify(corpo),
  });

async function cookieDe(email) {
  const res = await postar('/api/entrar', { email, senha: SENHA });
  assert.equal(res.status, 200);
  return res.headers.get('set-cookie').split(';')[0];
}
const pegar = (rota, cookie) => fetch(url + rota, { headers: cookie ? { Cookie: cookie } : {} });

test('sem sessão, nenhum dado sai', async () => {
  for (const rota of ['/api/eu', '/api/indicadores/resumo', '/api/cancelamentos', '/api/cancelamentos.csv', '/api/sql/curva']) {
    assert.equal((await pegar(rota)).status, 401, rota);
  }
});

test('o cookie não é legível por script nem enviado por outros sites', async () => {
  const res = await postar('/api/entrar', { email: 'diretoria@exemplo.test', senha: SENHA });
  const cookie = res.headers.get('set-cookie');
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Strict/);
});

test('o banco não guarda a senha nem o token', async () => {
  const cookie = await cookieDe('diretoria@exemplo.test');
  const [usuario] = await banco.consultar('select senha_hash from usuarios limit 1');
  const sessoes = await banco.consultar('select token_hash from sessoes');
  assert.ok(!usuario.senha_hash.includes(SENHA));
  assert.ok(sessoes.every((s) => !cookie.includes(s.token_hash)));
});

test('gestor só vê a própria unidade, mesmo mexendo na URL', async () => {
  const cookie = await cookieDe('norte@exemplo.test');
  const eu = await (await pegar('/api/eu', cookie)).json();
  assert.deepEqual(eu.unidades.map((u) => u.nome), ['Norte']);

  const { linhas } = await (await pegar('/api/cancelamentos', cookie)).json();
  assert.ok(linhas.length > 0);
  assert.ok(linhas.every((l) => l.unidade === 'Norte'));

  const [sul] = await banco.consultar("select id from unidades where nome = 'Sul'");
  for (const rota of ['indicadores/resumo', 'cancelamentos', 'cancelamentos.csv']) {
    assert.equal((await pegar(`/api/${rota}?unidade=${sul.id}`, cookie)).status, 403);
  }

  const [ruan] = await banco.consultar("select id from consultores where nome = 'Ruan Barros'");
  const alheio = await (await pegar(`/api/cancelamentos?consultor=${ruan.id}`, cookie)).json();
  assert.equal(alheio.total, 0);
});

test('filtros fora do formato são recusados', async () => {
  const cookie = await cookieDe('diretoria@exemplo.test');
  const ruins = [
    "unidade=1%20or%201=1", 'unidade=-1', 'unidade=1&unidade=2', 'segmento=x', 'desde=2026-13', "desde=2026-01';--",
  ];
  for (const q of ruins) {
    assert.equal((await pegar(`/api/indicadores/resumo?${q}`, cookie)).status, 400, q);
  }
  assert.equal((await pegar('/api/sql/..%2F..%2F.env', cookie)).status, 404);
});

test('pedido vindo de outro site é barrado', async () => {
  const corpo = { email: 'diretoria@exemplo.test', senha: SENHA };
  assert.equal((await postar('/api/entrar', corpo, { Origin: 'https://outro.test' })).status, 403);
  assert.equal((await postar('/api/sair', {}, { Origin: 'null' })).status, 403);
});

test('sair invalida a sessão no servidor, não só no navegador', async () => {
  const cookie = await cookieDe('sul@exemplo.test');
  assert.equal((await postar('/api/sair', {}, { Cookie: cookie })).status, 200);
  assert.equal((await pegar('/api/eu', cookie)).status, 401);
});

test('sessão vencida não vale', async () => {
  const cookie = await cookieDe('sul@exemplo.test');
  await banco.consultar("update sessoes set expira_em = now() - interval '1 second'");
  assert.equal((await pegar('/api/eu', cookie)).status, 401);
});

test('corpo quebrado devolve 400 sem detalhes internos', async () => {
  const res = await fetch(`${url}/api/entrar`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: url },
    body: '{"email":',
  });
  assert.equal(res.status, 400);
  assert.deepEqual(await res.json(), { erro: 'Pedido inválido.' });
});

test('fórmula em texto não chega viva ao Excel', () => {
  const csv = paraCsv([{ nome: '=HYPERLINK("http://x")', valor: 1.5 }], ['nome', 'valor']);
  assert.ok(csv.includes(`"'=HYPERLINK(""http://x"")";1,5`));
});

test('só a diretoria importa, e com uma linha errada nada muda', async () => {
  const titulos = 'contrato;consultor;unidade;segmento;credito;vendida_em;cancelada_em';
  const boa = { texto: `${titulos}\nX-1;Ana;Norte;Auto;80.000,00;10/01/2026;\nX-2;Ana;Nova;auto;90000;11/01/2026;01/03/2026`, data_base: '2026-06-30' };
  const gestor = await cookieDe('norte@exemplo.test');
  const diretoria = await cookieDe('diretoria@exemplo.test');
  const resumo = async (cookie) => (await (await pegar('/api/indicadores/resumo', cookie)).json())[0];
  const antes = await resumo(diretoria);

  assert.equal((await postar('/api/carteira', boa)).status, 401);
  assert.equal((await postar('/api/carteira', boa, { Cookie: gestor })).status, 403);
  const ruim = await postar('/api/carteira', { ...boa, texto: `${boa.texto}\nX-1;Ana;Norte;barco;0;31/02/2026;` }, { Cookie: diretoria });
  assert.equal(ruim.status, 400);
  assert.match((await ruim.json()).erro, /Linha 4: .*X-1 aparece mais de uma vez.*barco/);
  assert.deepEqual(await resumo(diretoria), antes);

  assert.deepEqual(await (await postar('/api/carteira', boa, { Cookie: diretoria })).json(), { cotas: 2, parcelas: 0 });
  assert.equal((await resumo(diretoria)).vendidas, 2);
  // O gestor do Norte continua preso à unidade dele, que manteve o mesmo número.
  assert.equal((await resumo(gestor)).vendidas, 1);
  const eu = await (await pegar('/api/eu', gestor)).json();
  assert.deepEqual([eu.data_base, eu.ficticia, eu.unidades.map((u) => u.nome)], ['2026-06-30', false, ['Norte']]);
});

// Por último, porque esgota as tentativas deste endereço.
test('depois de várias senhas erradas, o login é bloqueado', async () => {
  const codigos = [];
  for (let i = 0; i < 6; i++) {
    codigos.push((await postar('/api/entrar', { email: 'sul@exemplo.test', senha: 'errada' })).status);
  }
  assert.equal(codigos[0], 401);
  assert.equal(codigos.at(-1), 429);
});

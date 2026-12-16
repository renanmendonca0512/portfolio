import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, before, test } from 'node:test';
import { criarApp } from '../src/app.js';
import { abrirBanco, lerSql } from '../src/banco.js';
import { configuracao, senhaDemo } from '../src/configuracao.js';
import { criarFila } from '../src/fila.js';
import { popular } from '../src/popular.js';
import { assinar } from '../src/webhook.js';

const SENHA = 'senha-de-teste';
const SEGREDO = 'segredo-de-teste';
let db, servidor, url;
const cookies = {};

before(async () => {
  db = abrirBanco();
  await popular(db, SENHA);
  servidor = criarApp(db, criarFila(db), { segredo: SEGREDO, tentativasDeLogin: 4 }).listen(0);
  await new Promise((pronto) => servidor.once('listening', pronto));
  url = `http://localhost:${servidor.address().port}`;
  for (const perfil of ['gestor', 'consultor', 'bento']) {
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

const pedir = (metodo, rota, perfil, corpo, origem = url) => fetch(url + rota, {
  method: metodo,
  headers: { Origin: origem, ...(perfil && { Cookie: cookies[perfil] }), ...(corpo !== undefined && { 'Content-Type': 'application/json' }) },
  body: corpo === undefined ? undefined : JSON.stringify(corpo),
});
const agora = () => Math.floor(Date.now() / 1_000);
const enviar = (corpo, { horario = agora(), segredo = SEGREDO, assinatura } = {}) => fetch(`${url}/webhook/leads`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'X-Assinatura': assinatura ?? `t=${horario},v1=${assinar(segredo, horario, corpo)}` },
  body: corpo,
});
const umLead = (mudancas = {}) => JSON.stringify({
  codigo: crypto.randomUUID(), nome: 'Maria Teste', telefone: '+55 (11) 90000-0123', segmento: 'servicos', origem: 'Site', ...mudancas,
});

test('lead assinado entra uma vez só', async () => {
  const corpo = umLead();
  const primeira = await enviar(corpo);
  assert.equal(primeira.status, 201);
  const segunda = await enviar(corpo);
  assert.equal(segunda.status, 200);
  assert.deepEqual(await segunda.json(), { id: (await primeira.json()).id, repetido: true });
});

test('envios simultâneos do mesmo lead não duplicam', async () => {
  const corpo = umLead();
  const respostas = await Promise.all(Array.from({ length: 8 }, () => enviar(corpo)));
  assert.deepEqual(respostas.map((r) => r.status).sort(), [200, 200, 200, 200, 200, 200, 200, 201]);
});

test('sem assinatura válida, nada entra', async () => {
  const antes = db.um('select count(*) as n from leads').n;
  const corpo = umLead();
  const horario = agora();
  const boa = assinar(SEGREDO, horario, corpo);
  const casos = [
    { segredo: 'outro' },
    { horario: agora() - 301 },
    { horario: agora() + 330 },
    { assinatura: '' },
    { assinatura: `t=${horario},v1=${'0'.repeat(64)}` },
    { assinatura: `t=${horario},v1=abc` },
    { assinatura: `t=${horario + 1},v1=${boa}` },
  ];
  for (const caso of casos) assert.equal((await enviar(corpo, caso)).status, 401, JSON.stringify(caso));
  // Assinatura verdadeira, corpo trocado no caminho.
  assert.equal((await enviar(corpo.replace('Maria', 'Mario'), { assinatura: `t=${horario},v1=${boa}` })).status, 401);
  assert.equal(db.um('select count(*) as n from leads').n, antes);
});

test('lead assinado mas malformado é recusado com explicação', async () => {
  const ruins = ['', 'x', 'null', '[]', '7', umLead({ telefone: '123' }), umLead({ telefone: '(10) 90000-0000' }),
    umLead({ segmento: 'barco' }), umLead({ nome: ' ' }), umLead({ nome: { a: 1 } }), umLead({ origem: 'x'.repeat(41) }), umLead({ codigo: 5 })];
  for (const corpo of ruins) {
    const res = await enviar(corpo);
    assert.equal(res.status, 400, corpo);
    assert.ok((await res.json()).erro);
  }
  assert.equal((await enviar(umLead({ nome: 'x'.repeat(30_000) }))).status, 413);
});

test('cada perfil só acessa o que é seu', async () => {
  const rotas = [
    ['GET', '/api/painel', 'gestor'], ['GET', '/api/leads/1', 'gestor'], ['GET', '/api/meus-leads', 'consultor'],
    ['POST', '/api/leads/1/atribuir', 'gestor', {}], ['PUT', '/api/consultores/2', 'gestor', {}],
    ['POST', '/api/consultores', 'gestor', {}], ['POST', '/api/consultores/999/senha', 'gestor'], ['POST', '/api/leads/999/apagar', 'gestor'],
    ['POST', '/api/leads/999/aceitar', 'consultor'], ['POST', '/api/leads/999/passar', 'consultor'], ['POST', '/api/leads/999/encerrar', 'consultor'],
  ];
  for (const [metodo, rota, dono, corpo] of rotas) {
    const outro = dono === 'gestor' ? 'consultor' : 'gestor';
    assert.equal((await pedir(metodo, rota, null, corpo)).status, 401, rota);
    assert.equal((await pedir(metodo, rota, outro, corpo)).status, 403, rota);
    assert.ok(![401, 403, 500].includes((await pedir(metodo, rota, dono, corpo)).status), rota);
  }
});

test('nome e telefone só aparecem para quem aceitou', async () => {
  db.gravar("update consultores set ativo = 0 where email = 'davi@exemplo.test'"); // em horário comercial, o lead poderia ir para ele
  const { id } = await (await enviar(umLead({ nome: 'Segredo Silva', telefone: '11900000999' }))).json();
  const dele = async (perfil) => (await (await pedir('GET', '/api/meus-leads', perfil)).json()).find((l) => l.id === id);
  const antes = await dele('bento'); // agora o único ativo que atende serviços
  assert.equal(antes.situacao, 'oferecido');
  assert.equal(antes.nome, null);
  assert.equal(antes.telefone, null);
  assert.equal((await pedir('POST', `/api/leads/${id}/aceitar`, 'bento')).status, 200);
  assert.equal((await dele('bento')).telefone, '11900000999');
  assert.equal(await dele('consultor'), undefined);
  assert.equal((await pedir('POST', `/api/leads/${id}/encerrar`, 'consultor')).status, 409);
});

test('pedido vindo de outro site é barrado', async () => {
  assert.equal((await pedir('PUT', '/api/consultores/2', 'gestor', { ativo: false, limite: 1 }, 'https://outro.test')).status, 403);
});

test('pessoa cadastrada precisa criar a própria senha antes de ver qualquer coisa', async () => {
  const nova = { nome: 'Gina Prado', email: 'Gina@exemplo.test', limite: 5, segmentos: ['auto'], dias: [5, 1], entra: '08:00', sai: '17:00' };
  const criada = await pedir('POST', '/api/consultores', 'gestor', nova);
  assert.equal(criada.status, 201);
  const { id, senha } = await criada.json();
  assert.equal((await pedir('POST', '/api/consultores', 'gestor', nova)).status, 409);
  assert.equal((await pedir('POST', '/api/consultores', 'gestor', { ...nova, email: 'sem-arroba' })).status, 400);

  const entrar = async (tentativa) => {
    const res = await pedir('POST', '/api/entrar', null, { email: 'gina@exemplo.test', senha: tentativa });
    if (res.ok) cookies.gina = res.headers.get('set-cookie').split(';')[0];
    return res.status;
  };
  assert.equal(await entrar(senha), 200);
  assert.equal((await (await pedir('GET', '/api/eu', 'gina')).json()).provisoria, true);
  assert.equal((await pedir('GET', '/api/meus-leads', 'gina')).status, 403);

  const trocar = async (atual, nova) => (await pedir('POST', '/api/senha', 'gina', { atual, nova })).status;
  assert.equal(await trocar('errada', 'uma-senha-bem-nova'), 403);
  assert.equal(await trocar(senha, 'curta'), 400);
  assert.equal(await trocar(senha, senha), 400);
  assert.equal(await trocar(senha, 'uma-senha-bem-nova'), 200);
  assert.equal((await pedir('GET', '/api/eu', 'gina')).status, 401); // a sessão antiga caiu
  assert.equal(await entrar('uma-senha-bem-nova'), 200);
  assert.equal((await pedir('GET', '/api/meus-leads', 'gina')).status, 200);

  // O gestor gera outra: quem estava dentro sai na hora.
  assert.equal((await pedir('POST', `/api/consultores/${id}/senha`, 'gestor')).status, 200);
  assert.equal((await pedir('GET', '/api/meus-leads', 'gina')).status, 401);
  const gestor = db.um("select id from consultores where perfil = 'gestor'").id;
  assert.equal((await pedir('POST', `/api/consultores/${gestor}/senha`, 'gestor')).status, 404);
});

test('banco criado pela versão anterior ganha as colunas novas sem perder nada', () => {
  const pasta = mkdtempSync(join(tmpdir(), 'fila-'));
  const arquivo = join(pasta, 'fila.db');
  try {
    const antigo = new DatabaseSync(arquivo);
    antigo.exec(lerSql('tabelas').split('\n')
      .filter((linha) => !/^\s+(senha_provisoria|encerrado_em|apagado_em) /.test(linha)).join('\n'));
    antigo.exec(`insert into consultores (id, nome, email, senha_hash, perfil) values (1, 'Ana', 'a@exemplo.test', '-', 'consultor');
      insert into leads (codigo, conteudo_hash, nome, telefone, segmento, origem, recebido_em, situacao, consultor_id)
      values ('x', 'h', 'Maria', '11900000000', 'auto', 'Site', '2026-01-01T00:00:00.000Z', 'encerrado', 1)`);
    antigo.close();
    const aberto = abrirBanco(arquivo);
    assert.deepEqual({ ...aberto.um('select nome, encerrado_em from leads') }, { nome: 'Maria', encerrado_em: '2026-01-01T00:00:00.000Z' });
    assert.equal(criarFila(aberto).apagarAntigos(180), 1);
    aberto.fechar();
  } finally {
    rmSync(pasta, { recursive: true, force: true });
  }
});

test('em produção, não abre com segredo fraco ou de demonstração', () => {
  const env = { NODE_ENV: 'production' };
  assert.throws(() => configuracao(env), /SEGREDO_DO_WEBHOOK/);
  assert.throws(() => configuracao({ ...env, SEGREDO_DO_WEBHOOK: 'curto' }), /32/);
  assert.equal(configuracao({ ...env, SEGREDO_DO_WEBHOOK: 'x'.repeat(32) }).producao, true);
  assert.throws(() => senhaDemo(env), /SENHA_DEMO/);
});

// Por último, porque esgota as tentativas deste endereço.
test('depois de várias senhas erradas, o login é bloqueado', async () => {
  const codigos = [];
  for (let i = 0; i < 6; i++) codigos.push((await pedir('POST', '/api/entrar', null, { email: 'gestor@exemplo.test', senha: 'errada' })).status);
  assert.equal(codigos[0], 401);
  assert.equal(codigos.at(-1), 429);
});

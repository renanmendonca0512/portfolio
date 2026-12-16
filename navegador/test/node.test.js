// Cada peça contra a original do Node.
import assert from 'node:assert/strict';
import * as original from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { DatabaseSync as Original } from 'node:sqlite';
import { before, test } from 'node:test';
import * as nosso from '../node.js';
import { t as iniciar } from '../terceiros/sqlite/sqlite3-bundler-friendly-CKJF5XEn.mjs';

test('hash e assinatura iguais aos do Node', () => {
  for (const texto of ['', 'a', 'ação 🙂', 'x'.repeat(1_000)]) {
    assert.equal(nosso.createHash('sha256').update(texto).digest('hex'), original.createHash('sha256').update(texto).digest('hex'));
    const assinar = (c, B) => c.createHmac('sha256', 'segredo').update('1.').update(B.from(texto)).digest('hex');
    assert.equal(assinar(nosso, nosso.Buffer), assinar(original, Buffer));
  }
});

test('bytes viram texto do mesmo jeito', () => {
  const dados = [0, 1, 15, 16, 250, 251, 252, 253, 254, 255];
  for (const formato of ['hex', 'base64url']) assert.equal(nosso.Buffer.from(dados).toString(formato), Buffer.from(dados).toString(formato));
  assert.deepEqual([...nosso.Buffer.from('00ff10', 'hex')], [0, 255, 16]);
  assert.equal(nosso.Buffer.from('ação').toString(), 'ação');
});

test('comparação em tempo constante e sorteio dentro da faixa', () => {
  const b = (...n) => nosso.Buffer.from(n);
  assert.equal(nosso.timingSafeEqual(b(1, 2), b(1, 2)), true);
  assert.equal(nosso.timingSafeEqual(b(1, 2), b(1, 3)), false);
  for (let i = 0; i < 500; i++) assert.ok([0, 1, 2].includes(nosso.randomInt(3)));
});

const wasm = await readFile(new URL('../terceiros/sqlite/sqlite3.wasm', import.meta.url));
// A biblioteca baixa o .wasm com fetch, que no Node não lê arquivos.
globalThis.fetch = async () => new Response(wasm, { headers: { 'Content-Type': 'application/wasm' } });
const abrir = (bytes) => nosso.prepararSqlite(iniciar, bytes);
before(() => abrir(null));

test('o banco responde como o node:sqlite', () => {
  const usar = (Banco) => {
    const db = new Banco(':memory:');
    db.exec('pragma foreign_keys = on; create table t (id integer primary key, nome text unique, n real) strict;');
    const por = db.prepare('insert into t (nome, n) values (?, ?)');
    const ids = [['a', 1.5], ['b', null], ['ç', 3]].map((v) => Number(por.run(...v).lastInsertRowid));
    let repetiu = false;
    try { por.run('a', 1); } catch { repetiu = true; }
    const busca = db.prepare('select * from t where id >= :de order by id');
    return JSON.stringify([ids, repetiu, busca.all({ de: 2 }), busca.all({ de: 1 }), busca.get({ de: 99 }) ?? null,
      db.prepare('select count(*) as n from t where nome <> ?').get('a'), Number(por.run('d', 0).lastInsertRowid)]);
  };
  assert.equal(usar(nosso.DatabaseSync), usar(Original));
});

test('a cópia guardada na aba volta inteira e aceita gravação', async () => {
  const db = new nosso.DatabaseSync();
  db.exec("create table t (x text); insert into t values ('fica')");
  await abrir(nosso.copiarBanco());
  const outro = new nosso.DatabaseSync();
  outro.prepare('insert into t values (?)').run('y'.repeat(50_000));
  assert.deepEqual(outro.prepare('select length(x) as n from t').all().map((l) => l.n), [4, 50_000]);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { abrirBanco } from '../src/banco.js';
import { gerarCarteira } from '../src/carteira-ficticia.js';
import { criarConsultas } from '../src/consultas.js';
import { gravarCarteira } from '../src/gravar.js';
import { SQL } from '../src/sql.js';
import { esvaziar, soComServidor, url } from './apoio.js';

test('trocar a carteira não mostra pela metade nem para quem está consultando', soComServidor, async () => {
  await esvaziar();
  // Três processos abrindo o banco novo ao mesmo tempo.
  const bancos = await Promise.all([1, 2, 3].map(() => abrirBanco({ url })));
  const consultas = criarConsultas(bancos[2], SQL);
  const trocar = (banco, semente) => {
    const carteira = gerarCarteira(semente);
    return { cotas: carteira.cotas.length, rodar: () => banco.transacao((c) => gravarCarteira(c, { carteira, dataBase: '2026-11-30' })) };
  };
  const [a, b, c] = [trocar(bancos[0], 1), trocar(bancos[0], 2), trocar(bancos[1], 3)];
  await a.rodar();

  const vistas = new Set();
  let trocando = true;
  const leitores = Array.from({ length: 4 }, async () => {
    while (trocando) {
      const [{ vendidas }] = await consultas.indicador('resumo', { unidade: null, segmento: null, desde: null });
      vistas.add(vendidas);
    }
  });
  await Promise.all([b.rodar(), c.rodar()]);
  trocando = false;
  await Promise.all(leitores);

  const inteiras = [a, b, c].map((t) => t.cotas);
  assert.ok([...vistas].every((v) => inteiras.includes(v)), `vistas: ${[...vistas]}; inteiras: ${inteiras}`);
  const [{ n }] = await bancos[0].consultar('select count(*)::int as n from cotas');
  assert.ok([b.cotas, c.cotas].includes(n));
  await Promise.all(bancos.map((banco) => banco.fechar()));
});

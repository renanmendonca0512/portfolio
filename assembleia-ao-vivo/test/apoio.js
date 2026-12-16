import { abrirBanco } from '../src/banco.js';

// Sem nada, testa no PostgreSQL embutido. Com BANCO_DE_TESTE, num servidor de verdade, e APAGA
// tudo o que houver nele. Os arquivos de teste rodam um por vez, porque dividem o mesmo banco.
export const url = process.env.BANCO_DE_TESTE;
export const soComServidor = { skip: !url && 'precisa de um servidor PostgreSQL em BANCO_DE_TESTE', timeout: 240_000 };

export async function esvaziar() {
  const { default: pg } = await import('pg');
  const conexao = new pg.Client({ connectionString: url });
  await conexao.connect();
  await conexao.query('drop schema public cascade; create schema public;');
  await conexao.end();
}

export async function bancoDeTeste() {
  if (url) await esvaziar();
  return abrirBanco({ url });
}

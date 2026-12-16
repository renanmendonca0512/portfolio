import { mkdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const PASTA_SQL = new URL('../sql/', import.meta.url);

// Dois processos abrindo juntos num banco novo tentariam criar as mesmas tabelas, e um deles
// cairia. A trava vale até o fim do script e faz o segundo esperar o primeiro.
const UM_POR_VEZ = 'select pg_advisory_xact_lock(7301);';

// Com `url`, conecta num servidor PostgreSQL. Sem ela, usa o PGlite (o mesmo
// PostgreSQL rodando dentro do Node), em `pasta` ou só na memória.
export async function abrirBanco({ url, pasta } = {}) {
  const banco = url ? await conectarServidor(url) : await abrirEmbutido(pasta);
  for (const arquivo of ['01-tabelas.sql', '02-visoes.sql']) {
    await banco.executar(`${UM_POR_VEZ}\n${await readFile(new URL(arquivo, PASTA_SQL), 'utf8')}`);
  }
  return banco;
}

async function conectarServidor(url) {
  const { default: pg } = await import('pg');
  const pool = new pg.Pool({ connectionString: url, max: 10 });
  // Uma conexão ociosa que cai não pode derrubar o processo.
  pool.on('error', (erro) => console.error('Conexão com o banco perdida:', erro.message));

  return {
    consultar: async (sql, valores = []) => (await pool.query(sql, valores)).rows,
    executar: (script) => pool.query(script),
    async transacao(fazer) {
      const conexao = await pool.connect();
      try {
        await conexao.query('begin');
        const resultado = await fazer(async (sql, valores = []) => (await conexao.query(sql, valores)).rows);
        await conexao.query('commit');
        return resultado;
      } catch (erro) {
        await conexao.query('rollback');
        throw erro;
      } finally {
        conexao.release();
      }
    },
    fechar: () => pool.end(),
  };
}

async function abrirEmbutido(pasta) {
  const { PGlite } = await import('@electric-sql/pglite');
  if (pasta) await mkdir(pasta, { recursive: true });
  const pglite = await PGlite.create(pasta);

  return {
    consultar: async (sql, valores = []) => (await pglite.query(sql, valores)).rows,
    executar: (script) => pglite.exec(script),
    transacao: (fazer) =>
      pglite.transaction((tx) => fazer(async (sql, valores = []) => (await tx.query(sql, valores)).rows)),
    fechar: () => pglite.close(),
  };
}

export function configuracaoDoBanco(env = process.env) {
  return {
    url: env.DATABASE_URL || undefined,
    pasta: fileURLToPath(new URL('../dados/banco', import.meta.url)),
  };
}

import { mkdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const CANAL = 'assembleia_mudou';

// Dois processos abrindo juntos num banco novo tentariam criar as mesmas tabelas, e um deles
// cairia. A trava vale até o fim do script e faz o segundo esperar o primeiro.
const UM_POR_VEZ = 'select pg_advisory_xact_lock(7301);';

// Com `url`, conecta num servidor PostgreSQL. Sem ela, usa o PGlite (o mesmo
// PostgreSQL rodando dentro do Node), em `pasta` ou só na memória.
//
// `ouvir` usa LISTEN/NOTIFY: com vários servidores no mesmo banco, o lance recebido
// por um deles avisa os participantes conectados nos outros.
export async function abrirBanco({ url, pasta } = {}) {
  const banco = url ? await conectarServidor(url) : await abrirEmbutido(pasta);
  await banco.executar(`${UM_POR_VEZ}\n${await readFile(new URL('../sql/tabelas.sql', import.meta.url), 'utf8')}`);
  return banco;
}

async function conectarServidor(url) {
  const { default: pg } = await import('pg');
  const pool = new pg.Pool({ connectionString: url, max: 10 });
  pool.on('error', (erro) => console.error('Conexão com o banco perdida:', erro.message));
  const ouvintes = [];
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
    async ouvir(aoMudar) {
      const ouvinte = new pg.Client({ connectionString: url });
      ouvintes.push(ouvinte);
      // Sem este canal os participantes deixam de receber novidades. Melhor cair e
      // ser reiniciado do que continuar de pé parecendo que está tudo bem.
      ouvinte.on('error', (erro) => { throw erro; });
      await ouvinte.connect();
      ouvinte.on('notification', ({ payload }) => aoMudar(Number(payload)));
      await ouvinte.query(`listen ${CANAL}`);
    },
    async fechar() {
      await Promise.all(ouvintes.map((ouvinte) => ouvinte.end()));
      await pool.end();
    },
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
    ouvir: (aoMudar) => pglite.listen(CANAL, (conteudo) => aoMudar(Number(conteudo))),
    fechar: () => pglite.close(),
  };
}

// O aviso só sai se a transação for confirmada. Ninguém vê um lance que não valeu.
export const avisar = (consultar, id) => consultar('select pg_notify($1, $2)', [CANAL, String(id)]);

export function configuracaoDoBanco(env = process.env) {
  return { url: env.DATABASE_URL || undefined, pasta: fileURLToPath(new URL('../dados/banco', import.meta.url)) };
}
